// « Acheter », joué contre un vrai serveur : la page demande, le Mac prend et répond, les achats se cochent, se refusent, se paient.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { creerServeur, hacherMotDePasse } from '../server.mjs';

const MDP = 'correct horse battery staple';
const JETON = 'j'.repeat(40);
const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'admin-upgrade-'));
let instant = new Date('2026-12-27T12:00:00Z');
const passer = (s) => { instant = new Date(instant.getTime() + s * 1000); };
let serveur;
let base;
let cookie;

const build = (id, plus) => ({ id, nom: id, perso: null, classe: 'c', niveau: '1', etat: 'joue', resume: 'r', forces: [], limites: [], chiffres: [{ nom: 'Boss', valeur: 'CHIFFRE DU GUIDE' }], variantes: [], guide: false, patch: '1', maj: '2026-12-27', ...plus });
const ESPACE = { maj: '2026-12-27', patch: '1', persos: [{ id: 'p', nom: 'persodessai', classe: 'c', ligue: 'l', niveau: 59 }], nouveautes: [], builds: [build('warp', { upgrade: true, perso: 'p' }), build('autre')], monnaies: { 'Divine Orb': 'data:image/webp;base64,AAAA' }, gemmes: { warp: { nom: 'Le sort', icone: null } } };
const BILAN = { boss: 100, carte: 200, vitesse: 3, bouclier: 5000, mana_rendue: 10, mana_depensee: 9, resistances: [75, 75, 75] };
const resultat = (plus) => ({
  etat: 'ok', lu_le: instant.toISOString(), prix_le: instant.toISOString(), perso: { nom: 'persodessai', niveau: 60, points_libres: 1 },
  budget: { exaltes: 640, texte: '2 divines' }, avant: BILAN, apres: { ...BILAN, boss: 150 },
  talents: [{ id: '1', nom: 'Vite', effet: '3% Cast Speed', quand: 'maintenant' }], gain_talents: ['+4 %'],
  etapes: [{ id: 'gemme', rang: 1, genre: 'gemme', titre: 'Gemme <i>16</i>', detail: 'd', icone: '"><script>x</script>', prix: { exaltes: 1, texte: '1 exalté' }, gain: ['+34 %'], lien: null },
    { id: 'baton-1', rang: 2, genre: 'objet', titre: 'Le bâton', detail: 'd', prix: { exaltes: 9, texte: '9 exaltés' }, gain: [], lien: 'https://www.pathofexile.com/trade2/x' }],
  total: { exaltes: 10, texte: '10 exaltés', or: 0 }, reste: { exaltes: 0, texte: '0' }, runes: null, rappels: [], alertes: [], ...plus,
});

async function appel(chemin, { corps, session = true, jeton, origine, vue, methode = corps === undefined ? 'GET' : 'POST' } = {}) {
  const headers = {};
  if (session) headers.cookie = cookie;
  if (jeton) headers.authorization = `Bearer ${JETON}`;
  if (origine) headers.origin = origine;
  if (vue !== undefined) headers['x-vue'] = vue;
  if (corps !== undefined) headers['content-type'] = 'application/x-www-form-urlencoded';
  const r = await fetch(base + chemin, { method: methode, headers, body: corps, redirect: 'manual' });
  return { statut: r.status, texte: await r.text(), entetes: r.headers };
}
const PAGE = '/admin/poe/b/warp/upgrade';
const mac = async (geste, corps = {}) => {
  const r = await appel(`/admin/api/poe/upgrade/${geste}`, { session: false, jeton: true, corps: JSON.stringify(corps) });
  return { statut: r.statut, ...JSON.parse(r.texte) };
};
const clair = (html) => html.replace(/[\u00a0\u202f]/g, ' ');
const lire = async (r) => { const v = JSON.parse(r.texte); return { ...v, html: clair(v.html) }; };
const etat = async (params = '') => lire(await appel(PAGE + params, { vue: '' }));
const geste = async (corps, params = '') => lire(await appel(`${PAGE}/geste?ici=${encodeURIComponent(params.startsWith('/') ? params : PAGE + params)}`, { corps: new URLSearchParams({ resultat: (await etat()).resultat, ...corps }).toString() }));
const calculer = async (corps, r = resultat()) => {
  await appel(PAGE, { corps });
  const { demande } = await mac('prendre');
  assert.equal((await mac('resultat', { id: demande.id, resultat: r })).statut, 200);
  return demande;
};
const rate = (code, texte = 't') => ({ etat: 'erreur', erreur: { code, texte } });
const bourse = (html) => ['divine', 'chaos', 'exalte', 'or'].map((k) => new RegExp(`name="${k}"[^>]*?value="([^"]*)"`).exec(html)[1]);
const lancer = () => {
  serveur = creerServeur({ utilisateur: 'nicolas', empreinteMdp: hacherMotDePasse(MDP), secretSession: 's'.repeat(40), jetonSync: JETON, dossier, maintenant: () => instant });
  return new Promise((ok) => serveur.listen(0, '127.0.0.1', () => { base = `http://127.0.0.1:${serveur.address().port}`; ok(); }));
};

before(async () => {
  await lancer();
  const ok = await appel('/admin/connexion', { session: false, corps: new URLSearchParams({ identifiant: 'nicolas', mot_de_passe: MDP }).toString() });
  cookie = ok.entetes.get('set-cookie').split(';')[0];
  assert.equal((await appel('/admin/api/poe/espace', { methode: 'PUT', session: false, jeton: true, corps: JSON.stringify(ESPACE) })).statut, 200);
});
after(() => serveur.close());

test('rien ne s’ouvre sans connexion, et la connexion ramène à l’écran', async () => {
  for (const chemin of [PAGE, `${PAGE}/geste`, '/admin/poe/builds', '/admin/poe/image/000000000000000000000000']) {
    const r = await appel(chemin, { session: false });
    assert.deepEqual([r.statut, r.texte], [303, ''], chemin);
  }
  assert.equal((await appel(PAGE, { session: false })).entetes.get('location'), `/admin/connexion?vers=${PAGE}`);
  for (const chemin of [PAGE, `${PAGE}/geste`]) assert.equal((await appel(chemin, { session: false, corps: 'divine=2' })).statut, 401);
  assert.equal((await appel(PAGE, { corps: 'divine=2', origine: 'https://pirate.example' })).statut, 403);
  for (const x of ['upgrade/prendre', 'upgrade/avancement', 'upgrade/resultat', 'refus']) assert.equal((await appel(`/admin/api/poe/${x}`, { corps: '{}' })).statut, 401, x);
});

test('l’espace s’ouvre sur « Acheter » du build joué ; un build qui ne sait pas se calculer n’a pas cet écran', async () => {
  assert.equal((await appel('/admin/poe')).entetes.get('location'), PAGE);
  assert.match((await appel('/admin/poe/b/warp')).texte, /href="\/admin\/poe\/b\/warp\/upgrade"/);
  assert.doesNotMatch((await appel('/admin/poe/b/autre')).texte, /Quoi acheter/);
  assert.notEqual((await appel('/admin/poe/b/autre/upgrade')).statut, 200);
  assert.notEqual((await appel('/admin/poe/b/autre/upgrade', { corps: 'divine=2' })).statut, 303);
  const page = await appel(PAGE);
  assert.match(page.entetes.get('content-security-policy'), /connect-src 'self'; img-src 'self' data:/);
  assert.match(page.texte, /Combien as-tu/);
  assert.equal((await appel(`${PAGE}/etat?cle=x`)).statut, 401, 'une page d’avant, restée ouverte, se recharge');
});

test('une demande : prise une fois, suivie ligne à ligne, un second appui ne lance rien', async () => {
  assert.equal((await mac('prendre')).demande, null);
  assert.equal((await appel(PAGE, { corps: 'divine=2%2C5&chaos=&exalte=abc&or=' })).entetes.get('location'), PAGE);
  await appel(PAGE, { corps: 'divine=2%2C5' });
  const { demande } = await mac('prendre');
  assert.deepEqual([demande.build, demande.budget, demande.ecartes], ['warp', { divine: 2.5, chaos: 0, exalte: 0 }, []], 'or vide : aucune limite n’est envoyée');
  assert.equal((await mac('prendre')).demande, null, 'une demande prise ne se reprend pas');
  assert.equal((await mac('avancement', { id: demande.id, texte: 'Je lis ton perso' })).statut, 200);
  const vue = await etat();
  assert.equal(vue.attend, 3000);
  assert.match(vue.html, /Avec 2,5 divines[\s\S]*Je lis ton perso/);
  assert.equal((await appel(PAGE, { vue: vue.cle })).statut, 204, 'rien de neuf : rien à renvoyer');
  assert.equal((await mac('resultat', { id: 'u-autre', resultat: resultat() })).statut, 409);
  for (const casse of [{ etat: 'ok', etapes: null }, resultat({ pieces: { corps: { nom: 'x', runes: 3 } } })]) assert.equal((await mac('resultat', { id: demande.id, resultat: casse })).statut, 400, 'un résultat impossible à afficher est refusé');
  assert.equal((await mac('resultat', { id: demande.id, resultat: resultat() })).statut, 200);
  const page = await appel(PAGE);
  assert.match(page.texte, /<title>Prêt : 3 choses à faire<\/title>/);
  assert.match(page.texte, /Gemme &lt;i&gt;16/);
  assert.doesNotMatch(page.texte, /<script>x/);
});

test('un résultat d’avant, sans pièces ni places, s’affiche en entier', async () => {
  const { html } = await etat();
  assert.match(html, /Passif[\s\S]*1 point à placer[\s\S]*Vite[\s\S]*C’est placé[\s\S]*Gemme[\s\S]*or à confirmer[\s\S]*2 achats, 10 exaltés en tout/);
  assert.match(html, /Ton équipement s’affichera ici/);
  assert.match((await etat('?achat=baton-1')).html, /Le bâton[\s\S]*Chercher en vente[\s\S]*C’est ton achat 2 sur 2/);
  assert.match((await etat('?piece=corps')).html, /Gemme/, 'une pièce inconnue ramène à la liste');
  assert.match((await etat('?vue=talents')).html, /Tu as 1 point libre[\s\S]*3% Cast Speed[\s\S]*C’est placé/);
});

test('un achat coché est gardé par le serveur ; une vieille page ne coche rien', async () => {
  assert.match((await geste({ geste: 'fait', pas: 'talents', fait: '1' })).titre, /2 choses/);
  await geste({ geste: 'fait', pas: 'talents', fait: '1' });
  await geste({ geste: 'fait', pas: 'gemme', fait: '1', resultat: 'u-vieux' });
  await geste({ geste: 'fait', pas: 'inconnu', fait: '1' });
  await geste({ geste: 'constructor', pas: 'gemme' });
  assert.match((await etat()).titre, /2 choses/);
  serveur.close();
  await lancer(); // le serveur redémarre, un autre appareil lit la même chose
  assert.match((await etat()).titre, /2 choses/);
  assert.match((await geste({ geste: 'fait', pas: 'talents', fait: '0' })).titre, /3 choses/);
});

test('un calcul raté garde la dernière liste dessous ; la relance reprend la même bourse', async () => {
  await calculer('divine=3', rate('prix', 'Le site est <muet>.'));
  assert.match((await etat()).html, /Le site est &lt;muet&gt;[\s\S]*Ta liste de \d\dh[\s\S]*Le bâton/);
  const { budget } = await calculer('', rate('acces'));
  assert.equal(budget.divine, 3);
  const vue = await etat();
  assert.match(vue.html, /Ton perso n’est plus relié[\s\S]*onglet Import de Path of Building, puis reviens ici[\s\S]*C’est fait[\s\S]*Le bâton/);
  assert.equal(vue.titre, 'Ton perso n’est plus relié');
  assert.match((await etat('?achat=baton-1')).html, /Ton perso n’est plus relié\. Ce que tu vois date/);
  await calculer('');
  assert.match((await etat()).titre, /3 choses/);
});

test('Mac éteint : la page le dit à 30 s, la demande reste ; Mac coupé en route : elle est reprise', async () => {
  await appel(PAGE, { corps: 'divine=0' });
  passer(31);
  assert.match((await etat()).html, /Le Mac ne répond pas/);
  const { demande } = await mac('prendre');
  assert.match((await etat()).html, /Je refais ta liste/);
  assert.equal((await mac('prendre', { reprise: true })).demande.id, demande.id, 'le relais redémarre');
  passer(4 * 60 + 1);
  assert.match((await etat()).html, /Le Mac ne répond pas/);
  assert.equal((await mac('prendre')).demande.id, demande.id);
  await mac('resultat', { id: demande.id, resultat: resultat() });
  passer(7 * 3600);
  assert.match((await etat()).html, /Ta liste a vieilli[\s\S]*Relire maintenant[\s\S]*Le bâton/);
});

test('la bourse baisse à l’achat, l’annulation la rend au centime, l’or compris', async () => {
  const r = resultat({ cours: { divine: 320, chaos: 10 } });
  r.etapes[1] = { ...r.etapes[1], prix: { exaltes: 170, texte: '170 exaltés' }, or: 47002 };
  await calculer('divine=2&chaos=1&exalte=&or=60 000', r);
  const vu = async (p) => bourse((await geste(p)).html);
  assert.deepEqual(await vu({ geste: 'fait', pas: 'talents', fait: '1' }), ['2', '1', '', '60 000'], 'des talents placés ne coûtent rien');
  assert.deepEqual(await vu({ geste: 'fait', pas: 'baton-1', fait: '1' }), ['1,5', '', '', '12 998']);
  assert.deepEqual(await vu({ geste: 'fait', pas: 'baton-1', fait: '1' }), ['1,5', '', '', '12 998'], 'un second appui ne paie pas deux fois');
  assert.deepEqual(await vu({ geste: 'fait', pas: 'baton-1', fait: '0' }), ['2', '1', '', '60 000']);
  await geste({ geste: 'fait', pas: 'baton-1', fait: '1' });
  assert.deepEqual((await calculer('', rate('prix'))).budget, { divine: 1.5, chaos: 0, exalte: 0, or: 12998 });
  assert.deepEqual((await calculer('', r)).budget.divine, 1.5, 'un calcul raté ne fait pas payer deux fois');
});

test('écrire sa monnaie ne lance rien : la liste propose de se refaire ; le même montant retapé, non', async () => {
  await calculer('divine=2');
  let vue = await geste({ geste: 'bourse', divine: '1', chaos: '', exalte: '', or: '' });
  assert.equal(vue.attend, 0);
  assert.match(vue.html, /Ton budget a changé[\s\S]*Refaire la liste/);
  vue = await geste({ geste: 'bourse', divine: '2', chaos: '', exalte: '', or: '' });
  assert.doesNotMatch(vue.html, /Ton budget a changé/);
  const cher = resultat({ cours: { divine: 320, chaos: 10 } });
  cher.etapes[1] = { ...cher.etapes[1], or: 5000 };
  await calculer('divine=2', cher);
  assert.match((await geste({ geste: 'bourse', divine: '', chaos: '', exalte: '4', or: '' })).html, /Ta monnaie s’arrête ici : il manque 6 exaltés/);
  assert.match((await geste({ geste: 'bourse', divine: '2', chaos: '', exalte: '', or: '3000' })).html, /Ton or s’arrête ici : il manque 2 000 d’or/);
  assert.equal((await calculer('divine=1&or=0')).budget.or, 1, 'zéro d’or n’est pas « sans limite »');
});

test('son budget changé pendant un calcul : gardé, annoncé, et la liste rendue propose de se refaire', async () => {
  const ecrire = (divine, or = '') => geste({ geste: 'bourse', divine, chaos: '', exalte: '', or });
  await calculer('divine=2');
  await appel(PAGE, { corps: 'divine=2' });
  // Pas encore prise par le Mac : elle part avec le nouveau montant, rien à refaire.
  assert.match((await ecrire('3')).html, /Avec 3 divines/);
  const { demande } = await mac('prendre');
  assert.equal(demande.budget.divine, 3);
  assert.doesNotMatch((await etat()).html, /nouveau budget est gardé/);
  // Prise : le calcul finit avec l'ancien, l'écran le dit.
  let vue = await ecrire('12', '');
  assert.deepEqual(bourse(vue.html), ['12', '', '', '']);
  assert.match(vue.html, /Avec 3 divines[\s\S]*Ton nouveau budget est gardé : 12 divines/);
  assert.doesNotMatch(vue.html, /<input[^>]*disabled/);
  assert.doesNotMatch((await ecrire('3')).html, /nouveau budget est gardé/, 'revenu au montant du calcul');
  // Un appui sur « Relire » d'une page en retard : le montant compte, aucun second calcul.
  await appel(PAGE, { corps: 'divine=12' });
  assert.equal((await mac('prendre')).demande, null);
  await mac('resultat', { id: demande.id, resultat: resultat() });
  vue = await etat();
  assert.deepEqual(bourse(vue.html), ['12', '', '', '']);
  assert.match(vue.html, /Ton budget a changé[\s\S]*Refaire la liste/);
  assert.doesNotMatch((await ecrire('3')).html, /Ton budget a changé/);
  await ecrire('12');
  assert.equal((await calculer('divine=12')).budget.divine, 12);
  assert.doesNotMatch((await etat()).html, /Ton budget a changé/);
});

test('rien à acheter, ou tout acheté : son budget se change dans l’écran, avec le bouton qui refait la liste', async () => {
  const champs = (html) => html.slice(html.indexOf('<main')).match(/data-bourse[\s\S]*?<\/form>/)?.[0] || '';
  await calculer('divine=0,28', resultat({ etapes: [], budget: { exaltes: 94, texte: '0,28 divine' } }));
  let vue = await etat();
  assert.match(vue.html, /Mon budget/);
  assert.match(vue.html, /Garde ta monnaie[\s\S]*Avec 0,28 divine/);
  assert.deepEqual(bourse(champs(vue.html)), ['0,28', '', '', '']);
  assert.match(champs(vue.html), /type="submit"[^>]*>Refaire la liste/);
  vue = await geste({ geste: 'bourse', divine: '12', chaos: '', exalte: '', or: '' });
  assert.match(vue.html, /<h2>Ton budget a changé<\/h2><p>Avec 0,28 divine/, 'l’ancien résultat ne se dit jamais du nouveau montant');
  assert.doesNotMatch(vue.html, /La liste date d’avant/, 'dit une seule fois');
  await calculer('divine=12');
  for (const pas of ['talents', 'gemme', 'baton-1']) await geste({ geste: 'fait', pas, fait: '1' });
  vue = await etat();
  assert.match(vue.html, /Tes achats sont faits/);
  assert.match(champs(vue.html), /Relire mon perso/);
  assert.doesNotMatch((await geste({ geste: 'bourse', divine: '20' })).html, /La liste date d’avant/);
});

test('une rune à poser : l’achat n’est fini qu’une fois la rune posée', async () => {
  const r = resultat({ talents: [] });
  r.etapes = [{ ...r.etapes[1], ouvre: 2, rune: { nom: 'Rune de fer', nombre: 2, prix: '7 exaltés', compris: true } }];
  await calculer('divine=2', r);
  assert.match((await geste({ geste: 'fait', pas: 'baton-1', fait: '1' })).html, /Ouvre 2 emplacements[\s\S]*Pose 2 Rune de fer[\s\S]*déjà dans le prix/);
  assert.match((await geste({ geste: 'pose', pas: 'baton-1' })).html, /Tes achats sont faits/);
});

test('« Pas d’accord » : l’achat sort de la liste, part avec chaque demande, revient avec « Remettre »', async () => {
  const complet = resultat({ ecartes: [{ id: 'onction', titre: 'L’onction', raison: 'pas débloquée', par: 'atlas' }] });
  await calculer('divine=2', complet);
  let vue = await geste({ geste: 'refus', pas: 'baton-1', raison: 'cher' });
  assert.match(vue.html, /1 achat, 1 exalté en tout[\s\S]*Le bâton<\/b> : trop cher pour toi[\s\S]*Remettre[\s\S]*L’onction<\/b> : pas débloquée\. C’est Atlas/);
  assert.equal(vue.html.match(/>Remettre</g).length, 1, 'un refus d’Atlas ne se remet pas');
  await geste({ geste: 'refus', pas: 'gemme', raison: 'inventee' });
  const { ecartes } = await calculer('', complet);
  assert.deepEqual(ecartes, [{ id: 'baton-1', raison: 'cher', prix: 9, le: instant.toISOString().slice(0, 10) }]);
  assert.match((await etat()).html, /1 achat, /, 'le refus tient d’un calcul à l’autre');
  const brade = resultat();
  brade.etapes[1] = { ...brade.etapes[1], id: 'baton-2', prix: { exaltes: 6, texte: '6 exaltés' } };
  await calculer('', brade);
  assert.match((await etat()).html, /2 achats, /, 'à moins des trois quarts du prix refusé, il revient');
  await geste({ geste: 'refus', pas: 'baton-2', raison: 'garde' });
  await calculer('', resultat({ etapes: [resultat().etapes[0]] }));
  vue = await geste({ geste: 'remettre', pas: 'baton' });
  assert.match(vue.html, /Tu as remis un achat[\s\S]*Refaire la liste/);
  assert.deepEqual((await calculer('')).ecartes, []);
});

test('les refus de la fenêtre et du site se rejoignent : le geste le plus récent gagne', async () => {
  const joindre = async (refus) => JSON.parse((await appel('/admin/api/poe/refus', { session: false, jeton: true, corps: JSON.stringify({ refus }) })).texte);
  const le = (s) => new Date(instant.getTime() + s * 1000).toISOString();
  const robe = { id: 'robe-1', raison: 'garde', titre: 'La robe', prix: 3, le: le(10) };
  assert.equal((await joindre({ warp: { robe, faux: robe, os: { ...robe, id: 'os', raison: 'x' }, ss: null }, inconnu: { robe } })).changes, 1);
  assert.match((await etat()).html, /La robe<\/b> : tu gardes/);
  assert.equal((await joindre({ warp: { robe: { ...robe, le: le(5), remis: true } } })).changes, 0, 'un geste plus ancien ne compte pas');
  const { refus } = await joindre({ warp: { robe: { ...robe, le: le(20), remis: true } } });
  assert.equal(refus.warp.robe.remis, true);
  assert.doesNotMatch((await etat()).html, /La robe<\/b> : tu gardes/);
});

const PIECE = { nom: 'Vieille robe', base: 'Vile Robe', rarete: 'Rare', icone: 'data:image/png;base64,QUJD', bouclier: 624, qualite: 20, implicites: [], lignes: ['+92 to maximum <Life>'], enchantements: [], corrompu: true, emplacements: 2, runes: [{ nom: 'Rune de fer', effet: '18% increased', liee: true }] };
test('l’équipement : chaque pièce portée se voit, se touche, et se compare à ce qu’il lui faut', async () => {
  const r = resultat({ pieces: { corps: PIECE, casque: { ...PIECE, nom: 'Casque', rarete: 'Unique' } } });
  Object.assign(r.etapes[0], { place: 'warp', or: null, pourquoi: 'Parce que.' });
  Object.assign(r.etapes[1], { place: 'corps', base: 'Vile Robe', detail: 'Vile Robe. Pose la rune.', exemple: 'Robe visée', cible: ['721 de bouclier'], remplace: 'Vieille robe', or: 58884, pourquoi: 'Sur 16 robes, c’est elle.' });
  await calculer('divine=2', r);
  let { html } = await etat();
  assert.match(html, /aria-label="Robe, achat 2, 9 exaltés"/);
  assert.match(html, /aria-label="Tiare, rien à acheter"/);
  assert.match(html, /<b>Le sort<\/b><small>1 exalté/);
  const image = /aria-label="Robe[^>]*><img src="(\/admin\/poe\/image\/[a-f0-9]{24})"/.exec(html)[1];
  assert.doesNotMatch(html, /base64,QUJD/, 'les images sortent de l’écran');
  const servie = await appel(image);
  assert.deepEqual([servie.statut, servie.texte, servie.entetes.get('content-type')], [200, 'ABC', 'image/png']);
  ({ html } = await etat('?piece=corps'));
  assert.match(html, /Ce que tu portes[\s\S]*Vieille robe[\s\S]*624 de bouclier[\s\S]*&lt;Life&gt;[\s\S]*Corrupted[\s\S]*prise pour toujours[\s\S]*1 emplacement vide[\s\S]*Ce qu’il te faut[\s\S]*Robe visée[\s\S]*721 de bouclier/);
  assert.match(html, /Sur 16 robes, c’est elle\./);
  assert.match((await etat('?piece=casque')).html, /Rien ne vaut l’achat ici[\s\S]*Garde la tiare/);
  html = (await geste({ geste: 'fait', pas: 'baton-1', fait: '1' }, '?piece=corps')).html;
  assert.match(html, /C’est fait[\s\S]*Vends ton ancienne pièce, Vieille robe[\s\S]*Ensuite : Gemme[\s\S]*Ce que tu portes[\s\S]*Robe visée/);
  await calculer('', { ...r, etapes: [], partiel: 'Le site n’a pas répondu pour la tiare.' });
  assert.match((await etat()).html, /pas répondu pour la tiare[\s\S]*Garde ta monnaie/);
  assert.doesNotMatch((await etat('?piece=casque')).html, /Rien ne vaut l’achat ici/, 'trade muet : on ne sait pas');
});

test('sa monnaie changée depuis Mes builds laisse sur Mes builds ; une adresse étrangère ramène à la liste', async () => {
  await calculer('divine=2');
  const avec = await geste({ geste: 'bourse', divine: '3' }, '/admin/poe/builds?voir=nouveautes');
  assert.match(avec.html, /<h2>Nouveautés<\/h2>/);
  assert.equal(avec.titre, 'Nouveautés');
  assert.match((await etat()).html, /name="divine"[^>]*value="3"/);
  assert.match((await geste({ geste: 'bourse', divine: '2' }, '//pirate.example/x')).html, /Ta liste|Refaire la liste|C’est fait/);
});

test('une question sans écran ouvre la demande à Atlas, déjà écrite ; la réponse revient au même endroit', async () => {
  for (const q of ['crafter', 'creer', 'rune&piece=corps', 'craft&piece=corps']) assert.match((await etat(`?question=${q}`)).html, /pas encore prêt[\s\S]*<textarea[^>]*>[^<]{10}/, q);
  assert.doesNotMatch((await etat('?question=constructor')).html, /pas encore prêt/);
  const envoyer = (corps) => appel('/admin/poe/b/warp/demande', { corps: new URLSearchParams(corps).toString() });
  assert.equal((await envoyer({ ecran: 'crafter', texte: 'Quoi ?' })).statut, 303);
  await envoyer({ ecran: '../x', texte: 'Ailleurs' });
  const { demandes } = JSON.parse((await appel('/admin/api/poe', { session: false, jeton: true })).texte);
  assert.deepEqual(demandes.map((d) => [d.ecran, d.sujet]), [['crafter', 'le craft'], [undefined, undefined]]);
  await appel('/admin/api/poe/ack', { session: false, jeton: true, corps: JSON.stringify({ faites: [{ id: demandes[0].id, reponse: 'Ton mana' }] }) });
  assert.match((await etat('?question=crafter')).html, /Quoi \?[\s\S]*Fait le .* : Ton mana/);
  assert.doesNotMatch((await etat()).html, /Ton mana/);
  await envoyer({ ecran: 'acheter', texte: 'Et ma robe ?' });
  assert.match((await etat()).html, /tu as demandé : « Et ma robe \? »/);
});

const but = (nom, plus) => ({ but: nom, titre: `Activité ${nom}`, palier: 'T15', court: 'En court', pourquoi: 'Parce que.', entree: 'Un ticket', gain: 'À confirmer', geste: 'Le bon', porte: null, piege: 'Le <mauvais>', apres: null, ...plus });
const cause = (choix, plus) => ({ choix, faible: `Faible : ${choix}`, dit: `Dit : ${choix}.`, attention: null, gratuit: null, reparer: null, pourquoi: null, attend: [], ...plus });
const complet = (plus) => resultat({
  farm: { divines: but('des divines', { apres: { titre: 'Le Roi', palier: 'T14', quand: 'Ensuite', court: 'Mieux', detail: 'Un détail.', piege: null } }), or: but('de l’or', { apres: { titre: 'Plus tard', palier: null, quand: 'Un jour', court: 'c', detail: 'd', piege: null } }), niveaux: but('des niveaux') },
  paliers: [{ palier: 'T1', vie: 1, avant: 1, apres: 1 }, { palier: 'T15', vie: 9, avant: 5, apres: 2 }],
  defense: [{ nom: 'Bouclier', a: 4000, apres: 6000, demande: 5000 }, { nom: 'Coup', a: null, apres: null, demande: 10 }],
  meurs: { boss: cause('Boss', { reparer: 'baton-1', pourquoi: 'Le plus rentable.', attend: ['gemme', 'inconnu'] }), coup: cause('Coup'), carte: cause('Carte', { gratuit: { titre: 'Descends', texte: 'Reste bas.', but: 'niveaux' }, reparer: 'gemme' }), mana: cause('Mana', { gratuit: { titre: 'Points', texte: 'Prends-les.', but: 'ascendance' } }) },
  ...plus,
});
test('Farmer : la réponse de chaque but, un but absent ne se propose pas, un vieux résultat invite à refaire la liste', async () => {
  await calculer('divine=2');
  for (const v of ['farmer', 'meurs']) assert.match((await etat(`?vue=${v}`)).html, /<h2>Refais ta liste<[\s\S]*data-relire/, v);
  await calculer('divine=2', complet());
  let { html } = await etat('?vue=farmer');
  assert.match(html, /<small>Activité des divines<\/small>[\s\S]*class="actif"[^>]*>des divines<[\s\S]*T15[\s\S]*En court\.[\s\S]*Un ticket[\s\S]*Le &lt;mauvais&gt;[\s\S]*class="vise">T15<[\s\S]*k3">5<[\s\S]*Ensuite : Le Roi, T14/);
  assert.doesNotMatch(html, /La quête d’abord|ascendance/);
  assert.match((await etat('?vue=farmer&but=or')).html, /<h2>Activité de l’or<[\s\S]*Un jour : Plus tard</);
  assert.match((await etat('?vue=farmer&but=ascendance')).html, /<h2>Activité des divines</);
  assert.doesNotMatch((await etat('?vue=farmer&but=niveaux')).html, /class="apres"/);
  assert.match((await etat('?question=farmer')).html, /<h2>Activité des divines</, 'l’adresse d’avant mène au même écran');
  await calculer('divine=2', complet({ perso: { nom: 'x', niveau: 60, ascendance_libre: 2 }, rappels: ['Deux points.'], farm: { ascendance: but('l’ascendance') } }));
  assert.match((await etat('?vue=talents')).html, /but=ascendance[\s\S]*Deux points\.[\s\S]*Où prendre ces points/);
});

test('Guide farming : sans page, aucun onglet ; arrivée, elle a le sien dans la seconde rangée, dans un cadre ; retirée, elle disparaît', async () => {
  const api = async (chemin, corps) => (await appel(`/admin/api/poe${chemin}`, { methode: 'PUT', session: false, jeton: true, corps })).statut;
  const avec = JSON.stringify({ ...ESPACE, farming: { titre: 'Guide farming', resume: 'Toutes <les> mécaniques', maj: '2027-01-01' } });
  const page = '<!doctype html><html><body><h2 id="ritual">SECRET</h2></body></html>';
  await calculer('divine=2', complet({ farm: { divines: but('des divines', { guide: 'ritual' }), or: but('de l’or') } }));
  assert.doesNotMatch((await etat('?vue=farmer')).html, /farming/, 'pas encore de page : ni onglet, ni lien');
  assert.equal((await appel('/admin/poe/farming')).statut, 404);
  assert.equal(await api('/espace', avec), 409, 'l’onglet n’arrive pas avant sa page');
  assert.equal(await api('/guide/guide-farming', page), 200);
  assert.equal(await api('/espace', avec), 200);

  const { html } = await etat('?vue=farmer');
  assert.deepEqual([...html.matchAll(/aria-label="([^"]+)"><svg/g)].map((x) => x[1]), ['À faire', 'Points', 'Farmer', 'Mes builds', 'Objet trouvé', 'Je meurs', 'Guide farming', 'Crafter', 'Créer un build']);
  assert.match(html, /href="\/admin\/poe\/farming#ritual"[^>]*>Comprendre cette mécanique</);
  assert.doesNotMatch((await etat('?vue=farmer&but=or')).html, /Comprendre cette mécanique/, 'sans ancre connue, pas de lien');
  const r = await appel('/admin/poe/farming');
  assert.match(r.texte, /<title>Guide farming<\/title>/);
  assert.match(r.texte, /href="\/admin\/poe\/farming" data-vue class="actif" aria-current="page"/);
  assert.match(r.texte, /<iframe src="\/admin\/poe\/g\/guide-farming"/);
  const g = await appel('/admin/poe/g/guide-farming');
  assert.equal(g.texte, page);
  assert.match(g.entetes.get('content-security-policy'), /connect-src 'none'; form-action 'none'; frame-ancestors 'self'/);
  assert.equal((await appel('/admin/poe/farming', { session: false })).entetes.get('location'), '/admin/connexion?vers=/admin/poe/farming');

  assert.equal(await api('/espace', JSON.stringify(ESPACE)), 200);
  assert.deepEqual(JSON.parse((await appel('/admin/api/poe', { session: false, jeton: true })).texte).guides, {});
  assert.doesNotMatch((await etat('?vue=farmer')).html, /farming/);
});

test('Je meurs : la réparation est l’achat de la liste ; fait ou refusé, on n’y renvoie plus ; sans réparation, pas de bouton', async () => {
  await calculer('divine=2', complet());
  let { html } = await etat('?vue=meurs');
  assert.match(html, /Faible : Boss[\s\S]*La réparation la moins chère[\s\S]*Le bâton[\s\S]*Chercher en vente[\s\S]*Le plus rentable\.[\s\S]*<h3>Ensuite<\/h3>[\s\S]*Gemme/);
  html = (await etat('?vue=meurs&cause=coup')).html;
  assert.match(html, /Dit : Coup\.[\s\S]*Bouclier[\s\S]*4 000[\s\S]*jauge bas[\s\S]*T15 demande 5 000, tu auras 6 000[\s\S]*à confirmer[\s\S]*froid, foudre : 75, 75, 75/);
  assert.doesNotMatch(html, /La réparation la moins chère|class="actes"/);
  assert.match((await etat('?vue=meurs&cause=carte')).html, /Descends[\s\S]*vue=farmer&amp;but=niveaux[^>]*>Voir quoi farmer<[\s\S]*Coups pour tuer[\s\S]*<h3>Ensuite<\/h3>[\s\S]*Gemme/);
  html = (await etat('?vue=meurs&cause=mana')).html;
  assert.match(html, /Prends-les\./);
  assert.doesNotMatch(html, /class="actes"/, 'un but que Farmer ne propose pas n’a pas de bouton');
  html = (await geste({ geste: 'fait', pas: 'baton-1', fait: '1' }, '?vue=meurs&cause=boss')).html;
  assert.match(html, /Le bâton<\/h3><p>C’est fait[\s\S]*Relire mon perso/);
  assert.doesNotMatch(html, /Chercher en vente|Le plus rentable/);
  await geste({ geste: 'fait', pas: 'baton-1', fait: '0' });
  html = (await geste({ geste: 'refus', pas: 'baton-1', raison: 'garde' }, '?vue=meurs&cause=boss')).html;
  assert.match(html, /Je ne te le propose plus : tu gardes[\s\S]*Remettre dans ma liste/);
  assert.doesNotMatch(html, /Chercher en vente/);
  await geste({ geste: 'remettre', pas: 'baton' });
});

test('des pièces manquent : la page relit seule une fois, jamais deux, jamais par-dessus des achats cochés', async () => {
  const troue = () => resultat({ partiel: 'Il manque la tiare.', relire_dans: 600 });
  const seule = async () => { await appel(PAGE, { corps: `seule=1&resultat=${(await etat()).resultat}` }); return (await mac('prendre')).demande; };
  await calculer('divine=2', resultat());
  assert.deepEqual([(await etat()).relance, await seule()], ['', null], 'rien ne manque');
  await calculer('divine=2', troue());
  const vue = await etat();
  assert.equal(vue.relance, new Date(instant.getTime() + 600e3).toISOString());
  assert.match(vue.html, /Il manque la tiare\. Si cette page reste ouverte, je relis à \d\dh\d\d\./);
  await geste({ geste: 'fait', pas: 'gemme', fait: '1' });
  assert.deepEqual([(await etat()).relance, await seule()], ['', null], 'ses achats cochés seraient oubliés');
  await geste({ geste: 'fait', pas: 'gemme', fait: '0' });
  await appel(PAGE, { corps: 'seule=1&resultat=u-vieux' });
  assert.equal((await mac('prendre')).demande, null, 'une vieille page ne relance rien');
  const demande = await seule();
  assert.equal(demande.budget.divine, 2);
  await mac('resultat', { id: demande.id, resultat: troue() });
  assert.deepEqual([(await etat()).relance, await seule()], ['', null], 'une fois, pas deux');
  await calculer('divine=2', troue());
  assert.notEqual((await etat()).relance, '', 'son propre clic redonne droit à une relecture');
});

test('Talents : le prochain point en tête, le côté de l’arbre sous chaque point ; un gain à virgule reste entier', async () => {
  const t = (id, plus) => ({ id, nom: 'Flétrir', effet: '10% de plus', quand: 'maintenant', points: 1, chemin: `Près de ${id}.`, gain: '+1,2 % de dégâts', retirer: null, ...plus });
  await calculer('divine=2', resultat({ talents: [t('A'), t('B', { gain: 'Rien seul : il ouvre le chemin.' })] }));
  let { html } = await etat('?vue=talents');
  assert.match(html, /Tu as 2 points libres[\s\S]*Près de A\.[\s\S]*<b>\+1,2 %<\/b> de dégâts[\s\S]*Près de B\.[\s\S]*<small>Rien seul/, 'deux points du même nom à deux endroits ne se confondent pas');
  await calculer('divine=2', resultat({ talents: [t('A', { quand: 'niveau 79' }), t('B', { quand: 'niveau 80' })] }));
  html = (await etat('?vue=talents')).html;
  assert.match(html, /<li class="un"><em>niveau 79[\s\S]*<li class=""><em>niveau 80/);
});

test('Mes builds : le build joué montre les chiffres du dernier calcul, les autres gardent les leurs', async () => {
  await calculer('divine=2');
  const fiche = async (id, plus = '') => (await lire(await appel(`/admin/poe/b/${id}${plus}`, { vue: '' }))).html;
  assert.match(await fiche('warp'), /aujourd’hui<\/dt><dd>100<[\s\S]*après ta liste<\/dt><dd>150</);
  assert.doesNotMatch(await fiche('warp'), /CHIFFRE DU GUIDE/);
  assert.match(await fiche('autre'), /CHIFFRE DU GUIDE/);
  assert.equal((await fiche('autre', '?comparer=1')).match(/CHIFFRE DU GUIDE/g)?.length, 1);
});

test('jamais aucune somme : ouvrir ne lance rien', async () => {
  const { creerEtat, depenser } = await import('../poe/upgrade/etat.mjs');
  let garde = null;
  const e = creerEtat({ lire: () => garde, sauver: (x) => { garde = x; }, maintenant: () => instant });
  e.demander('neuf', {});
  assert.equal(e.pour('neuf').demande, null);
  e.demander('neuf', { divine: '', chaos: '', exalte: '' });
  assert.ok(e.pour('neuf').demande, 'un formulaire vide est une vraie demande : talents et gemmes se lisent sans monnaie');
  assert.deepEqual(depenser({ divine: 1, chaos: 5, exalte: 30 }, 60, { divine: 320, chaos: 10 }).reste, { divine: 1, chaos: 2, exalte: 0 });
  assert.deepEqual(depenser({ divine: 1, chaos: 0, exalte: 0 }, 900, { divine: 320, chaos: 10 }).reste, { divine: 0, chaos: 0, exalte: 0 });
});

const OBJET = '/admin/poe/b/warp/objet';
const trouve = (plus) => ({
  etat: 'ok', place: 'corps', verdict: 'mieux', titre: 'Mets-la', dessous: '+28 % de dégâts', doutes: [], lu_le: instant.toISOString(), pourquoi: 'Ton mana tient.',
  objet: { nom: 'Storm <i>Veil', base: 'Vile Robe', rarete: 'Rare', lignes: ['+71 to maximum Energy Shield'], bouclier: 412, niveau: 78, corrompu: true },
  le_tien: { nom: 'Vieille robe', base: 'Vile Robe', rarete: 'Rare', icone: null, lignes: [], runes: [], emplacements: 1 },
  mesures: [{ nom: 'Boss', avant: 120970, apres: 155136, ecart: '+28 %', sens: 'mieux' }, { nom: 'Résistances', avant: [75, 75, 70], apres: [75, 75, 75], ecart: 'au plafond', sens: 'mieux' }],
  rune: { nom: 'Greater Iron Rune', nombre: 2, titre: 'Pose 2 Greater Iron Rune', texte: 'Elles sont comptées.' },
  vente: { prix: null, texte: 'Son prix : dans le jeu.', lien: 'https://www.pathofexile.com/trade2/y', lien_texte: 'Voir les prix' }, ...plus,
});
const poser = async (r, corps = '') => {
  assert.equal((await appel(OBJET, { corps })).statut, 303);
  const { demande } = await mac('prendre');
  assert.equal((await mac('resultat', { id: demande.id, resultat: r })).statut, 200);
  return demande;
};
const disque = () => fs.readFileSync(path.join(dossier, 'poe', 'upgrade.json'), 'utf8');

test('Objet trouvé : il appuie, le Mac lit le jeu, le verdict s’affiche ; sa liste et ses coches ne bougent pas', async () => {
  await calculer('divine=2');
  await geste({ geste: 'fait', pas: 'gemme', fait: '1' });
  const avant = JSON.parse(disque()).warp;
  passer(5);
  for (const q of ['?vue=objet', '?question=objet']) assert.match((await etat(q)).html, /Lire l’objet dans le jeu/, q);
  assert.equal((await appel(OBJET, { corps: '' })).statut, 303);
  await appel(OBJET, { corps: 'texte=second' });
  const { demande } = await mac('prendre');
  assert.deepEqual({ ...demande, id: '' }, { id: '', type: 'objet', build: 'warp', objet: { texte: null, image: null } }, 'un second appui ne change rien');
  assert.equal((await mac('prendre')).demande, null);
  let vue = await etat('?vue=objet');
  assert.deepEqual([vue.attend, vue.titre], [1000, 'Retourne dans le jeu et reste une seconde sur l’objet']);
  await mac('avancement', { id: demande.id, texte: 'Retourne' });
  await mac('avancement', { id: demande.id, texte: 'Je le pose sur ton perso' });
  assert.match((await etat('?vue=objet')).html, /<h2>Je le pose sur ton perso<[\s\S]*Encore quelques secondes/);
  assert.equal((await etat()).titre, 'Prêt : 2 choses à faire', 'la liste ne se croit pas en calcul');
  for (const casse of [{ etat: 'ok' }, trouve({ mesures: null })]) assert.equal((await mac('resultat', { id: demande.id, resultat: casse })).statut, 400);
  assert.equal((await mac('resultat', { id: demande.id, resultat: trouve() })).statut, 200);
  vue = await etat('?vue=objet');
  assert.deepEqual([vue.titre, vue.attend], ['Mets-la', 0]);
  assert.match(vue.html, /<h2>Mets-la<[\s\S]*Je la mets[\s\S]*120 970[\s\S]*155 136[\s\S]*75, 75, 70[\s\S]*Pose 2 Greater[\s\S]*Si tu la vends[\s\S]*Vieille robe[\s\S]*Storm &lt;i&gt;Veil[\s\S]*412 de bouclier[\s\S]*Corrupted/);
  assert.doesNotMatch(vue.html, /Lecture incomplète|à confirmer/);
  const { objet, ...reste } = JSON.parse(disque()).warp;
  delete avant.objet;
  assert.deepEqual(reste, avant);
  assert.equal(objet.demande, null);
});

test('« Je la mets » propose de relire le perso ; une liste plus récente efface la comparaison', async () => {
  const { objet: { id } } = JSON.parse(disque()).warp;
  await geste({ geste: 'mets', pas: 'o-autre' }, '?vue=objet');
  assert.match((await etat('?vue=objet')).html, /Je la mets/);
  assert.match((await geste({ geste: 'mets', pas: id }, '?vue=objet')).html, /C’est noté, tu la mets[\s\S]*Vends Vieille robe[\s\S]*data-relire>Relire mon perso/);
  assert.match((await geste({ geste: 'mets', pas: id }, '?vue=objet')).html, /Je la mets/, 'annulé');
  passer(5);
  await calculer('divine=2');
  assert.match((await etat('?vue=objet')).html, /Lire l’objet dans le jeu/);
});

test('un texte ou une capture : lus par le Mac, jamais écrits sur le disque ; illisible, refusé', async () => {
  passer(5);
  const image = `data:image/jpeg;base64,${'QUJD'.repeat(50000)}`;
  for (const corps of [{ texte: 'Rarity: SECRET' }, { image }]) {
    await appel(OBJET, { corps: new URLSearchParams(corps).toString() });
    assert.doesNotMatch(disque(), /SECRET|QUJD/);
    const { demande } = await mac('prendre');
    assert.deepEqual(demande.objet, { texte: null, image: null, ...corps });
    await mac('resultat', { id: demande.id, resultat: trouve() });
    assert.doesNotMatch(disque(), /SECRET|QUJD/);
  }
  for (const faux of ['data:image/svg+xml;base64,AAAA', 'https://pirate.example/x.png']) assert.equal((await appel(OBJET, { corps: new URLSearchParams({ image: faux }).toString() })).statut, 400);
  assert.equal((await appel('/admin/poe/b/autre/objet', { corps: '' })).statut, 405, 'un build qui ne se calcule pas');
  assert.equal((await appel(OBJET, { session: false, corps: '' })).statut, 401);
  await appel(OBJET, { corps: 'texte=perdu' });
  serveur.close();
  await lancer();
  assert.equal((await mac('prendre', { reprise: true })).demande, null, 'son contenu est parti : on ne lit pas l’écran à la place');
});

test('les autres verdicts : pas mieux, pour plus tard, pas pour ce build, lecture incomplète', async () => {
  passer(5);
  await poser(trouve({ verdict: 'moins', titre: 'Garde la tienne', doutes: ['Ligne pas comprise : « xx <b> ».'] }));
  let { html } = await etat('?vue=objet');
  assert.match(html, /coin moins[\s\S]*Lecture incomplète[\s\S]*xx &lt;b&gt;[\s\S]*Je la mets quand même/);
  await poser(trouve({ titre: 'Garde-la pour le niveau 82' }));
  assert.doesNotMatch((await etat('?vue=objet')).html, /Je la mets/);
  await poser(trouve({ place: null, verdict: 'inutile', titre: 'Pas pour ce build', le_tien: null, mesures: [], pourquoi: null, rune: null, vente: null }));
  ({ html } = await etat('?vue=objet'));
  assert.match(html, /coin inutile/);
  assert.doesNotMatch(html, /<table|Ce que tu portes|deuxprix/);
  await poser(trouve({ vente: { prix: { exaltes: 9, texte: '9 exaltés' }, texte: 't', lien: null } }));
  assert.match((await etat('?vue=objet')).html, /<b>9<\/b> exaltés/);
});

test('un objet pas lu dit pourquoi et se relit ; l’accès perdu dit quoi faire', async () => {
  await poser(rate('objet', 'Je vois 2 objets.'));
  const vue = await etat('?vue=objet');
  assert.equal(vue.titre, 'Objet pas lu');
  assert.match(vue.html, /Je vois 2 objets\.[\s\S]*Lire l’objet dans le jeu/);
  await poser(rate('acces'));
  assert.match((await etat('?vue=objet')).html, /onglet Import de Path of Building, puis reviens ici[\s\S]*C’est fait, lis l’objet/);
  assert.doesNotMatch((await etat()).html, /class="arret"/, 'la liste n’est pas en erreur');
});

test('Mac éteint : l’écran le dit à 30 s, et rien ne se lit des heures plus tard ; une liste en cours passe d’abord', async () => {
  await appel(OBJET, { corps: '' });
  passer(31);
  assert.deepEqual([(await etat('?vue=objet')).titre, (await etat('?vue=objet')).attend], ['Le Mac ne répond pas', 0]);
  passer(3600);
  assert.equal((await mac('prendre')).demande, null);
  await appel(PAGE, { corps: 'divine=2' });
  const { demande } = await mac('prendre');
  await appel(OBJET, { corps: '' });
  passer(40);
  assert.match((await etat('?vue=objet')).html, /Ta liste se termine d’abord/);
  assert.equal((await mac('resultat', { id: demande.id, resultat: resultat() })).statut, 200);
  assert.equal((await mac('prendre')).demande.type, 'objet');
});

test('comparer depuis une pièce : le verdict d’avant ne gêne pas, et l’écran bascule sur la pièce de l’objet', async () => {
  const { objet: { demande } } = JSON.parse(disque()).warp;
  await mac('resultat', { id: demande.id, resultat: trouve() });
  passer(5);
  await calculer('divine=2', resultat({ pieces: { corps: { nom: 'R', base: 'Vile Robe', rarete: 'Rare' }, gants: { nom: 'G', base: 'Gloves', rarete: 'Rare' } } }));
  passer(5);
  await poser(trouve());
  const [, lien] = /href="([^"]*vue=objet[^"]*piece=gants[^"]*)"/.exec((await etat('?piece=gants')).html);
  const ici = lien.replace(PAGE, '').replaceAll('&amp;', '&');
  assert.match((await etat(ici)).html, /<h2>Gants<[\s\S]*Lire l’objet dans le jeu/);
  await poser(trouve());
  assert.match((await etat(ici)).html, /<h2>Robe<[\s\S]*Mets-la/);
});

test('Je meurs : un geste gratuit dans les talents y mène, puis invite à relire ; le palier en cause est marqué', async () => {
  passer(5);
  const carte = { choix: 'En carte', faible: 'f', dit: 'd', palier: 'T15', gratuit: { titre: 'Place ton point', texte: 't', but: 'talents' }, reparer: null, attend: [] };
  await calculer('divine=2', resultat({ meurs: { carte }, paliers: ['T14', 'T15'].map((palier) => ({ palier, avant: 2, apres: 1 })) }));
  const avant = (await etat('?vue=meurs&cause=carte')).html;
  assert.match(avant, /href="[^"]*vue=talents"[^>]*>Voir mes talents/);
  assert.match(avant, /class="vise">T15/);
  assert.match((await geste({ geste: 'fait', pas: 'talents', fait: '1' }, '?vue=meurs&cause=carte')).html, /C’est fait, relis ton perso\.[\s\S]*Relire mon perso/);
});

test('deux points pareils dont le gain est une liste s’écrivent une fois', async () => {
  passer(5);
  const point = (id) => ({ id, nom: 'Vite', effet: 'x', quand: 'niveau 70', gain: ['+2 % de dégâts', '+1 % de vitesse'] });
  await calculer('divine=2', resultat({ talents: [point('1'), point('2')] }));
  assert.match((await etat('?vue=talents')).html, /Vite, 2 fois[\s\S]*\+1 %/);
});

// ---------- « Chercher mieux » et son perso relu seul
const MIEUX = '/admin/poe/b/warp/mieux';
const LECTURE = '/admin/poe/b/warp/lecture';
const PORTE = { corps: { nom: 'Vieille robe', base: 'Vile Robe', rarete: 'Rare', icone: null, bouclier: 200, qualite: 0, implicites: [], lignes: ['+30 to maximum Life'], enchantements: [], emplacements: 0, runes: [] }, gants: { nom: 'Mitaines', base: 'Mitaines', rarete: 'Normal', icone: null, implicites: [], lignes: [], runes: [] }, anneau1: { nom: 'Original Sin', base: 'Amethyst Ring', rarete: 'Unique', icone: null, implicites: [], lignes: [], runes: [] } };
const avecPieces = () => resultat({ pieces: PORTE, cours: { divine: 320, chaos: 13 } });
const vendue = (plus) => ({ nom: 'Storm <i>Pelt', base: 'Flowing Raiment', ex: 65, or_: 46698, gain: 3.4, boss: 2.1, es: 412, mana: 34, res: [75, 88, 102], refus: null, rarete: -12, lignes: ['+1'], lien: 'https://www.pathofexile.com/trade2/x', fiche: null, ...plus });
const trouvees = (plus) => ({ piece: 'robe', porte: 'Vieille robe Vile Robe', budget: 640, en_vente: 30, mesures: 3, incomplet: false, moi: { boss: 1, es: 1, mana: 27, res: [75, 90, 77] }, mieux: [vendue()], reste: [vendue({ nom: 'Autre', gain: 5, refus: 'mana' }), vendue({ nom: 'Presque', gain: 0.3 })], ...plus });
const chercher = async (r, place = 'corps') => {
  assert.equal((await appel(MIEUX, { corps: `place=${place}` })).statut, 303);
  const { demande } = await mac('prendre');
  assert.equal((await mac('resultat', { id: demande.id, resultat: r })).statut, 200);
  return demande;
};
const lecture = async (r) => {
  assert.equal((await appel(LECTURE, { corps: '' })).statut, 202);
  const { demande } = await mac('prendre');
  assert.deepEqual({ ...demande, id: '' }, { id: '', type: 'perso', build: 'warp' });
  assert.equal((await mac('resultat', { id: demande.id, resultat: r })).statut, 200);
};
const relu = (plus) => ({ etat: 'ok', lu_le: instant.toISOString(), perso: { nom: 'persodessai', niveau: 60 }, pieces: PORTE, ...plus });

test('Chercher mieux : proposé sur une pièce portée, une seule recherche à la fois, avec sa bourse en exaltés', async () => {
  passer(3600);
  await mac('prendre', { reprise: true });
  await calculer('divine=2', avecPieces());
  assert.match((await etat('?piece=corps')).html, /vue=mieux&amp;piece=corps"[^>]*>Chercher mieux/);
  assert.doesNotMatch((await etat('?piece=anneau1')).html, /Chercher mieux/, 'le calcul ne remplace que l’anneau de droite');
  for (const place of ['', 'anneau1', 'bottes', '__proto__']) assert.equal((await appel(MIEUX, { corps: `place=${place}` })).statut, 400, `« ${place} »`);
  assert.equal((await appel(MIEUX, { session: false, corps: 'place=corps' })).statut, 401);
  const r = await appel(MIEUX, { corps: 'place=corps' });
  assert.deepEqual([r.statut, r.entetes.get('location')], [303, `${PAGE}?vue=mieux&piece=corps`]);
  await appel(MIEUX, { corps: 'place=gants' });
  assert.match((await etat('?vue=mieux&piece=gants')).html, /Je cherche d’abord pour la robe[\s\S]*data-mieux="gants" disabled/);
  const { demande } = await mac('prendre');
  assert.deepEqual({ ...demande, id: '' }, { id: '', type: 'mieux', build: 'warp', piece: 'robe', budget: 640 });
  assert.equal((await mac('prendre')).demande, null, 'le second appui n’a rien lancé');
  await mac('avancement', { id: demande.id, texte: 'Je pose 3 annonces sur ton perso' });
  let vue = await etat('?vue=mieux&piece=corps');
  assert.deepEqual([vue.attend, vue.titre], [2000, 'Je cherche…']);
  assert.match(vue.html, /Je cherche mieux que la tienne[\s\S]*Je pose 3 annonces[\s\S]*data-mieux="corps" disabled/);
  assert.equal((await mac('resultat', { id: demande.id, resultat: { mieux: null } })).statut, 400, 'un résultat impossible à afficher est refusé');
  assert.equal((await mac('resultat', { id: demande.id, resultat: trouvees() })).statut, 200);
  vue = await etat('?vue=mieux&piece=corps');
  assert.deepEqual([vue.attend, vue.titre], [0, '1 pièce fait mieux']);
  assert.match(vue.html, /1 robe fait mieux que la tienne[\s\S]*3 annonces essayées[\s\S]*Storm &lt;i&gt;Pelt[\s\S]*\+3,4 %[\s\S]*\+2,1 %[\s\S]*\+412[\s\S]*\+7[\s\S]*−12 %[\s\S]*75, 88, 102[\s\S]*5<\/b> chaos[\s\S]*46 698 d’or[\s\S]*trade2\/x"[^>]*>Voir en vente[\s\S]*Autre[\s\S]*ta mana ne tiendrait plus[\s\S]*Presque[\s\S]*presque pareil/);
  assert.match((await etat()).html, /2 achats/, 'la liste ne bouge pas');
});

test('rien de mieux, en grand, avec le nombre d’essais ; une recherche coupée le dit ; l’or qui manque aussi', async () => {
  await chercher(trouvees({ mieux: [], reste: [], mesures: 17, incomplet: true }));
  const vue = await etat('?vue=mieux&piece=corps');
  assert.equal(vue.titre, 'Rien de mieux à ce prix');
  assert.match(vue.html, /<h2>Rien de mieux à ce prix<\/h2>[\s\S]*17 annonces essayées[\s\S]*Garde la tienne[\s\S]*a coupé en route/);
  await geste({ geste: 'bourse', divine: '2', or: '46000' });
  await chercher(trouvees());
  assert.match((await etat('?vue=mieux&piece=corps')).html, /Il te manque 698 d’or/);
});

test('le site en pause dit combien de temps, l’accès perdu dit quoi faire ; six heures plus tard, on repart de zéro', async () => {
  await chercher(rate('prix', 'Le site de trade demande d’attendre 10 min.'));
  assert.match((await etat('?vue=mieux&piece=corps')).html, /Le site de trade fait patienter[\s\S]*attendre 10 min[\s\S]*Réessayer/);
  await chercher(rate('acces', 'phrase d’avant'));
  const { html } = await etat('?vue=mieux&piece=corps');
  assert.match(html, /n’est plus relié[\s\S]*Ouvre l’onglet Import de Path of Building, puis reviens ici/);
  assert.doesNotMatch(html, /phrase d’avant/);
  assert.match((await etat('?piece=corps')).html, /onglet Import de Path of Building/, 'l’accès perdu se voit partout');
  passer(11);
  await lecture(relu());
  assert.match((await etat('?vue=mieux&piece=corps')).html, /J’essaie sur ton perso/, 'relié : l’erreur s’efface');
  await chercher(trouvees());
  passer(6 * 3600 + 1);
  assert.match((await etat('?vue=mieux&piece=corps')).html, /J’essaie sur ton perso/);
});

test('sans monnaie, ou pendant que la liste se calcule, le bouton attend ; Mac éteint, l’écran le dit', async () => {
  await calculer('divine=0', avecPieces());
  assert.equal((await appel(MIEUX, { corps: 'place=corps' })).statut, 400);
  assert.match((await etat('?vue=mieux&piece=corps')).html, /Écris d’abord ton budget[\s\S]*data-mieux="corps" disabled/);
  await appel(PAGE, { corps: 'divine=2' });
  await appel(MIEUX, { corps: 'place=corps' });
  const { demande } = await mac('prendre');
  assert.equal(demande.type, undefined);
  assert.equal((await mac('prendre')).demande, null);
  await mac('resultat', { id: demande.id, resultat: avecPieces() });
  await appel(MIEUX, { corps: 'place=corps' });
  passer(31);
  assert.equal((await etat('?vue=mieux&piece=corps')).titre, 'Le Mac ne répond pas');
  passer(300);
  assert.equal((await mac('prendre')).demande, null, 'rien ne se cherche des heures plus tard');
});

test('son perso se relit seul, au plus une fois toutes les cinq minutes, sans refaire la liste ni les prix', async () => {
  passer(3600);
  await calculer('divine=2', avecPieces());
  await geste({ geste: 'fait', pas: 'gemme', fait: '1' });
  await chercher(trouvees());
  assert.equal((await appel(LECTURE, { corps: '' })).statut, 204, 'la liste vient de le lire');
  passer(301);
  const avant = JSON.parse(disque()).warp;
  await lecture(relu());
  assert.equal((await appel(LECTURE, { corps: '' })).statut, 204);
  let ici = JSON.parse(disque()).warp;
  assert.deepEqual([ici.resultat.prix_le, ici.faits, ici.resultat_id, ici.change], [avant.resultat.prix_le, ['gemme'], avant.resultat_id, null], 'rien n’a changé : la liste tient');
  assert.notEqual(ici.resultat.lu_le, avant.resultat.lu_le);
  assert.match((await etat('?vue=mieux&piece=corps')).html, /1 robe fait mieux/);
  passer(301);
  await lecture(relu({ perso: { nom: 'persodessai', niveau: 61 }, pieces: { ...PORTE, corps: { ...PORTE.corps, nom: 'Robe neuve' } } }));
  ici = JSON.parse(disque()).warp;
  assert.deepEqual([ici.resultat.perso.niveau, ici.resultat.pieces.corps.nom, ici.faits], [61, 'Robe neuve', ['gemme']]);
  assert.match((await etat()).html, /Ton perso a changé\. La liste date d’avant[\s\S]*Refaire la liste/);
  assert.match((await etat('?vue=mieux&piece=corps')).html, /J’essaie sur ton perso/, 'mesurée contre l’ancienne robe : la réponse s’efface');
});

test('ses points viennent de la dernière lecture, jamais d’une liste faite à un autre niveau', async () => {
  const point = (id, nom, quand = 'maintenant') => ({ id, nom, effet: '+1', quand });
  passer(3600);
  await calculer('divine=2', { ...avecPieces(), talents: [point('1', 'Ancien talent')] });
  passer(301);
  await lecture(relu({ talents: [point('2', 'Talent du jour'), point('3', 'Talent suivant', 'niveau 61')], gain_talents: ['+1,3 % de dégâts sur un boss'] }));
  let { html } = await etat('?vue=talents');
  assert.match(html, /Talent du jour[\s\S]*\+1,3 %<\/b> de dégâts sur un boss[\s\S]*Talent suivant/);
  assert.doesNotMatch(html, /Ancien talent/);
  const touche = () => JSON.parse(disque()).warp.touche_le;
  assert.equal(touche(), instant.toISOString(), 'la relecture passe devant la liste d’en face');
  const memes = { talents: [point('2', 'Talent du jour'), point('3', 'Talent suivant', 'niveau 61')] };
  await geste({ geste: 'fait', pas: 'talents', fait: '1' });
  passer(301);
  await lecture(relu(memes));
  assert.deepEqual(JSON.parse(disque()).warp.faits, ['talents'], 'le site du jeu en retard ne décoche rien');
  assert.notEqual(touche(), instant.toISOString(), 'rien de neuf : l’autre côté garde la sienne');
  passer(301);
  await lecture(relu({ perso: { nom: 'persodessai', niveau: 61 }, talents: [point('3', 'Talent suivant')] }));
  assert.deepEqual(JSON.parse(disque()).warp.faits, [], 'un nouveau point : à placer');
  assert.match((await etat('?vue=talents')).html, /Tu as 1 point libre[\s\S]*Talent suivant/);
  passer(301);
  await lecture(relu({ perso: { nom: 'persodessai', niveau: 62 } }));
  assert.doesNotMatch((await etat('?vue=talents')).html, /Talent suivant/, 'sans points lus, rien plutôt qu’un vieux conseil');
});

test('accès expiré : la lecture seule le dit, chaque retour réessaie, et tout repart sans import', async () => {
  passer(301);
  await lecture(rate('acces'));
  assert.match((await etat()).html, /n’est plus relié\. Ouvre l’onglet Import de Path of Building, puis reviens ici\./);
  assert.equal((await appel(LECTURE, { corps: '' })).statut, 204);
  passer(11);
  await lecture(relu());
  assert.doesNotMatch((await etat()).html, /n’est plus relié/);
  await calculer('divine=2', rate('acces'));
  assert.match((await etat()).html, /n’est plus relié[\s\S]*C’est fait/);
  passer(11);
  await lecture(relu());
  assert.match((await etat()).html, /de nouveau relié[\s\S]*Refaire la liste/);
  passer(301);
  await lecture(rate('perso'));
  assert.match((await etat()).html, /de nouveau relié/, 'le site du jeu muet : rien ne change à l’écran');
});

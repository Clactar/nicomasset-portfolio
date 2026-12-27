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
  await appel(PAGE, { corps: 'divine=9' });
  const { demande } = await mac('prendre');
  assert.deepEqual([demande.build, demande.budget, demande.ecartes], ['warp', { divine: 2.5, chaos: 0, exalte: 0 }, []], 'or vide : aucune limite n’est envoyée');
  assert.equal((await mac('prendre')).demande, null, 'une demande prise ne se reprend pas');
  assert.equal((await mac('avancement', { id: demande.id, texte: 'Je lis ton perso' })).statut, 200);
  const vue = await etat();
  assert.equal(vue.attend, true);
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
  assert.match(html, /Place ton point : Vite[\s\S]*Gemme[\s\S]*or à confirmer[\s\S]*2 achats, 10 exaltés en tout/);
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
  assert.match(vue.html, /Ton perso n’est plus relié[\s\S]*Path of Building[\s\S]*importe <b>persodessai<\/b>[\s\S]*C’est importé[\s\S]*Le bâton/);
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
  assert.equal(vue.attend, false);
  assert.match(vue.html, /Ta monnaie a changé[\s\S]*Refaire la liste/);
  vue = await geste({ geste: 'bourse', divine: '2', chaos: '', exalte: '', or: '' });
  assert.doesNotMatch(vue.html, /Ta monnaie a changé/);
  const cher = resultat({ cours: { divine: 320, chaos: 10 } });
  cher.etapes[1] = { ...cher.etapes[1], or: 5000 };
  await calculer('divine=2', cher);
  assert.match((await geste({ geste: 'bourse', divine: '', chaos: '', exalte: '4', or: '' })).html, /Ta monnaie s’arrête ici : il manque 6 exaltés/);
  assert.match((await geste({ geste: 'bourse', divine: '2', chaos: '', exalte: '', or: '3000' })).html, /Ton or s’arrête ici : il manque 2 000 d’or/);
  assert.equal((await calculer('divine=1&or=0')).budget.or, 1, 'zéro d’or n’est pas « sans limite »');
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
  for (const q of ['farmer', 'meurs', 'objet', 'crafter', 'creer', 'rune&piece=corps', 'craft&piece=corps', 'comparer&piece=corps']) assert.match((await etat(`?question=${q}`)).html, /pas encore prêt[\s\S]*<textarea[^>]*>[^<]{10}/, q);
  assert.doesNotMatch((await etat('?question=constructor')).html, /pas encore prêt/);
  const envoyer = (corps) => appel('/admin/poe/b/warp/demande', { corps: new URLSearchParams(corps).toString() });
  assert.equal((await envoyer({ ecran: 'meurs', texte: 'Quoi ?' })).statut, 303);
  await envoyer({ ecran: '../x', texte: 'Ailleurs' });
  const { demandes } = JSON.parse((await appel('/admin/api/poe', { session: false, jeton: true })).texte);
  assert.deepEqual(demandes.map((d) => [d.ecran, d.sujet]), [['meurs', 'ce qui te tue'], [undefined, undefined]]);
  await appel('/admin/api/poe/ack', { session: false, jeton: true, corps: JSON.stringify({ faites: [{ id: demandes[0].id, reponse: 'Ton mana' }] }) });
  assert.match((await etat('?question=meurs')).html, /Quoi \?[\s\S]*Fait le .* : Ton mana/);
  assert.doesNotMatch((await etat()).html, /Ton mana/);
  await envoyer({ ecran: 'acheter', texte: 'Et ma robe ?' });
  assert.match((await etat()).html, /tu as demandé : « Et ma robe \? »/);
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

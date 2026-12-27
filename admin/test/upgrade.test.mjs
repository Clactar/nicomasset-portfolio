// « Comment upgrade ? », joué contre un vrai serveur : la page demande, le Mac prend et répond, les pas se cochent.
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
const ESPACE = { maj: '2026-12-27', patch: '1', persos: [], nouveautes: [], builds: [build('warp', { upgrade: true }), build('autre')], monnaies: { 'Divine Orb': 'data:image/webp;base64,AAAA' } };
const BILAN = { boss: 100, carte: 200, vitesse: 3, bouclier: 5000, mana_rendue: 10, mana_depensee: 9, resistances: [75, 75, 75] };
const resultat = (plus) => ({
  etat: 'ok', lu_le: instant.toISOString(), prix_le: instant.toISOString(), perso: { nom: 'persodessai', niveau: 60, points_libres: 1 },
  budget: { exaltes: 640, texte: '2 divines' }, avant: BILAN, apres: { ...BILAN, boss: 150 },
  talents: [{ id: '1', nom: 'Vite', effet: '3% Cast Speed', quand: 'maintenant' }], gain_talents: ['+4 %'],
  etapes: [{ id: 'gemme', rang: 1, genre: 'gemme', titre: 'Gemme <i>16</i>', detail: 'd', icone: '"><script>x</script>', prix: { exaltes: 1, texte: '1 exalté' }, gain: ['+34 %'], lien: null },
    { id: 'baton-1', rang: 2, genre: 'objet', titre: 'Le bâton', detail: 'd', prix: { exaltes: 9, texte: '9 exaltés' }, gain: [], lien: 'https://www.pathofexile.com/trade2/x' }],
  total: { exaltes: 10, texte: '10 exaltés', or: 0 }, reste: { exaltes: 0, texte: '0' }, runes: null, rappels: [], alertes: [], ...plus,
});

async function appel(chemin, { corps, session = true, jeton, origine, methode = corps === undefined ? 'GET' : 'POST' } = {}) {
  const headers = {};
  if (session) headers.cookie = cookie;
  if (jeton) headers.authorization = `Bearer ${JETON}`;
  if (origine) headers.origin = origine;
  if (corps !== undefined) headers['content-type'] = 'application/x-www-form-urlencoded';
  const r = await fetch(base + chemin, { method: methode, headers, body: corps, redirect: 'manual' });
  return { statut: r.status, texte: await r.text(), entetes: r.headers };
}
const PAGE = '/admin/poe/b/warp/upgrade';
const mac = async (geste, corps = {}) => {
  const r = await appel(`/admin/api/poe/upgrade/${geste}`, { session: false, jeton: true, corps: JSON.stringify(corps) });
  return { statut: r.statut, ...JSON.parse(r.texte) };
};
const etat = async (cle = '') => JSON.parse((await appel(`${PAGE}/etat?cle=${cle}`)).texte);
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
  for (const chemin of [PAGE, `${PAGE}/etat`]) {
    const r = await appel(chemin, { session: false });
    assert.deepEqual([r.statut, r.texte], [303, ''], chemin);
  }
  assert.equal((await appel(PAGE, { session: false })).entetes.get('location'), `/admin/connexion?vers=${PAGE}`);
  for (const chemin of [PAGE, `${PAGE}/fait`]) assert.equal((await appel(chemin, { session: false, corps: 'divine=2' })).statut, 401);
  assert.equal((await appel(PAGE, { corps: 'divine=2', origine: 'https://pirate.example' })).statut, 403);
  for (const geste of ['prendre', 'avancement', 'resultat']) assert.equal((await appel(`/admin/api/poe/upgrade/${geste}`, { corps: '{}' })).statut, 401, geste);
});

test('seul un build qui sait se calculer a le bouton', async () => {
  assert.match((await appel('/admin/poe/b/warp')).texte, /action="\/admin\/poe\/b\/warp\/upgrade"/);
  assert.match((await appel('/admin/poe/b/warp')).texte, /<img src="data:image\/webp;base64,AAAA"/);
  assert.doesNotMatch((await appel('/admin/poe/b/autre')).texte, /<form class="monnaie"/);
  assert.notEqual((await appel('/admin/poe/b/autre/upgrade')).statut, 200);
  assert.notEqual((await appel('/admin/poe/b/autre/upgrade', { corps: 'divine=2' })).statut, 303);
  assert.match((await appel(PAGE)).entetes.get('content-security-policy'), /connect-src 'self'; img-src data:/);
  assert.doesNotMatch((await appel('/admin/poe/b/warp')).entetes.get('content-security-policy'), /connect-src/);
});

test('une demande : prise une fois, suivie ligne à ligne, un second appui ne lance rien', async () => {
  assert.equal((await mac('prendre')).demande, null);
  assert.equal((await appel(PAGE, { corps: 'divine=2%2C5&chaos=&exalte=abc' })).entetes.get('location'), PAGE);
  await appel(PAGE, { corps: 'divine=9' });
  const { demande } = await mac('prendre');
  assert.deepEqual([demande.build, demande.budget], ['warp', { divine: 2.5, chaos: 0, exalte: 0 }]);
  assert.equal((await mac('prendre')).demande, null, 'une demande prise ne se reprend pas');
  assert.equal((await mac('avancement', { id: demande.id, texte: 'Je lis ton perso' })).statut, 200);
  const vue = await etat();
  assert.equal(vue.attend, true);
  assert.match(vue.html, /avec 2,5 divines[\s\S]*Je lis ton perso/);
  assert.equal((await appel(`${PAGE}/etat?cle=${vue.cle}`)).statut, 204, 'rien de neuf : rien à renvoyer');
  assert.equal((await mac('resultat', { id: 'u-autre', resultat: resultat() })).statut, 409);
  assert.equal((await mac('resultat', { id: demande.id, resultat: { etat: 'ok', etapes: null } })).statut, 400, 'un résultat impossible à afficher est refusé');
  assert.equal((await mac('resultat', { id: demande.id, resultat: resultat() })).statut, 200);
  const page = await appel(PAGE);
  assert.match(page.texte, /<title>Prêt : 3 choses à faire<\/title>/);
  assert.match(page.texte, /Gemme &lt;i&gt;16/);
  assert.doesNotMatch(page.texte, /<script>x/);
  assert.doesNotMatch((await appel('/admin/poe/b/warp')).texte, /CHIFFRE DU GUIDE/);
});

test('un pas coché est gardé par le serveur ; une vieille page ne coche rien', async () => {
  const { resultat: liste } = await etat();
  const cocher = (pas, fait, r = liste) => appel(`${PAGE}/fait`, { corps: new URLSearchParams({ pas, fait, resultat: r }).toString() });
  assert.match(JSON.parse((await cocher('talents', '1')).texte).titre, /2 choses/);
  await cocher('talents', '1');
  await cocher('gemme', '1', 'u-vieux');
  await cocher('inconnu', '1');
  assert.match((await etat()).titre, /2 choses/);
  serveur.close();
  await lancer(); // le serveur redémarre, un autre appareil lit la même chose
  assert.match((await appel(PAGE)).texte, /Voir ce qui est fait \(1\)/);
  await cocher('talents', '0');
  assert.match((await etat()).titre, /3 choses/);
  await cocher('gemme', '1');
});

test('un calcul raté garde le dernier bon résultat ; « Réessayer » reprend la même somme ; un neuf repart sans rien de coché', async () => {
  await appel(PAGE, { corps: 'divine=3' });
  let { demande } = await mac('prendre');
  await mac('resultat', { id: demande.id, resultat: { etat: 'erreur', erreur: { code: 'prix', texte: 'Le site est <muet>.' } } });
  let vue = await etat();
  assert.match(vue.html, /Le site est &lt;muet&gt;[\s\S]*ton dernier calcul[\s\S]*Le bâton/);
  await appel(PAGE, { corps: '' });
  ({ demande } = await mac('prendre'));
  assert.equal(demande.budget.divine, 3);
  await mac('resultat', { id: demande.id, resultat: resultat() });
  vue = await etat();
  assert.match(vue.titre, /3 choses/);
  assert.doesNotMatch(vue.html, /Voir ce qui est fait/);
});

test('Mac éteint : la page le dit à 30 s, la demande reste ; Mac coupé en route : elle est reprise', async () => {
  await appel(PAGE, { corps: 'divine=0' });
  passer(31);
  assert.match((await etat()).html, /Le Mac ne répond pas/);
  const { demande } = await mac('prendre');
  assert.match((await etat()).html, /Calcul en cours/);
  assert.equal((await mac('prendre', { reprise: true })).demande.id, demande.id, 'le relais redémarre');
  passer(4 * 60 + 1);
  assert.match((await etat()).html, /Le Mac ne répond pas/);
  assert.equal((await mac('prendre')).demande.id, demande.id);
  await mac('resultat', { id: demande.id, resultat: resultat() });
  passer(7 * 3600);
  assert.match((await etat()).html, /Ta liste a vieilli/);
});

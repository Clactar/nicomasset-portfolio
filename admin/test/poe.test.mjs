// Ce que l'espace Path of Exile 2 garantit, joué contre un vrai serveur sur un port libre.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { creerServeur, hacherMotDePasse } from '../server.mjs';

const MDP = 'correct horse battery staple';
const JETON = 'j'.repeat(40);
const CODE = 'eNrtSECRETpob';
const GUIDE = '<!DOCTYPE html><html><head><title>g</title></head><body class="x"><p>SECRET du guide $& $1</p></body></html>';
const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'admin-poe-'));
let instant = new Date('2026-12-27T12:00:00Z');
let serveur;
let base;
let cookie;

const ESPACE = {
  maj: '2026-12-27', patch: '1.0.1',
  persos: [{ id: 'essai', nom: 'persodessai', classe: 'Sorceress', ligue: 'Conquerors', niveau: 67, lu_le: '2026-12-27' }],
  builds: [
    { id: 'warp', nom: 'Build <b>Warp</b>', perso: 'essai', classe: 'Disciple', niveau: '67 à 95', etat: 'joue', resume: 'SECRET résumé', forces: ['solide'], limites: ['mana'], chiffres: [{ nom: 'Boss', valeur: '21 364' }], variantes: [{ nom: 'Niveau 67', code: CODE }], guide: true, patch: '1.0.1', maj: '2026-12-27' },
    { id: 'tornades', nom: 'Tornades', perso: null, classe: 'Deadeye', niveau: '92', etat: 'theorique', resume: 'Vite', forces: [], limites: [], chiffres: [], variantes: [], guide: false, patch: '1.0', maj: '2026-12-26' },
  ],
  nouveautes: [
    { date: '2026-12-26', titre: 'Warp plus fort', texte: 'dix pour cent', builds: ['warp'], source: 'https://www.pathofexile.com/forum/1' },
    { date: '2026-11-01', titre: 'Vieille nouvelle', texte: 'ancien', builds: [], source: 'javascript:alert(1)' },
  ],
};

async function appel(chemin, { methode = 'GET', corps, session, jeton, origine } = {}) {
  const headers = {};
  if (session) headers.cookie = cookie;
  if (jeton) headers.authorization = `Bearer ${JETON}`;
  if (origine) headers.origin = origine;
  if (corps !== undefined) headers['content-type'] = 'application/x-www-form-urlencoded';
  const r = await fetch(base + chemin, { method: methode, headers, body: corps, redirect: 'manual' });
  return { statut: r.status, texte: await r.text(), entetes: r.headers };
}
const etatServeur = async () => JSON.parse((await appel('/admin/api/poe', { jeton: true })).texte);

before(async () => {
  serveur = creerServeur({ utilisateur: 'nicolas', empreinteMdp: hacherMotDePasse(MDP), secretSession: 's'.repeat(40), jetonSync: JETON, dossier, maintenant: () => instant });
  await new Promise((ok) => serveur.listen(0, '127.0.0.1', ok));
  base = `http://127.0.0.1:${serveur.address().port}`;
  const refus = await appel('/admin/api/poe/espace', { methode: 'PUT', jeton: true, corps: JSON.stringify(ESPACE) });
  assert.equal(refus.statut, 409, 'un build ne peut pas annoncer un guide qui n’est pas arrivé');
  assert.equal((await appel('/admin/api/poe/guide/warp', { methode: 'PUT', jeton: true, corps: GUIDE })).statut, 200);
  assert.equal((await appel('/admin/api/poe/espace', { methode: 'PUT', jeton: true, corps: JSON.stringify(ESPACE) })).statut, 200);
});
after(() => serveur.close());

test('sans connexion, rien ne sort : ni page, ni guide, ni code, ni police, ni API', async () => {
  for (const chemin of ['/admin/poe', '/admin/poe/', '/admin/poe/b/warp', '/admin/poe/g/warp', '/admin/poe/g/inconnu', '/admin/poe/police/grenze.woff2', '/admin/poe/../poe/g/warp', '/admin//poe/g/warp']) {
    const r = await appel(chemin);
    assert.equal(r.statut, 303, chemin);
    assert.match(r.entetes.get('location'), /^\/admin\/connexion/);
    assert.equal(r.texte, '', chemin);
  }
  assert.equal((await appel('/admin/poe/b/warp/demande', { methode: 'POST', corps: 'texte=x' })).statut, 401);
  for (const [chemin, methode] of [['/admin/api/poe', 'GET'], ['/admin/api/poe/espace', 'PUT'], ['/admin/api/poe/guide/warp', 'PUT'], ['/admin/api/poe/ack', 'POST'], ['/admin/api/poe/demandes', 'POST']]) {
    const r = await appel(chemin, { methode, corps: methode === 'GET' ? undefined : '{}' });
    assert.equal(r.statut, 401, chemin);
    assert.doesNotMatch(r.texte, /SECRET/);
  }
});

test('la connexion ramène au build demandé, jamais à une adresse étrangère', async () => {
  const r = await appel('/admin/poe/b/warp');
  assert.equal(r.entetes.get('location'), '/admin/connexion?vers=/admin/poe/b/warp');
  const page = await appel('/admin/connexion?vers=/admin/poe/b/warp');
  assert.match(page.texte, /action="\/admin\/connexion\?vers=\/admin\/poe\/b\/warp"/);
  const corps = new URLSearchParams({ identifiant: 'nicolas', mot_de_passe: MDP }).toString();
  const ok = await appel('/admin/connexion?vers=/admin/poe/b/warp', { methode: 'POST', corps });
  assert.equal(ok.entetes.get('location'), '/admin/poe/b/warp');
  cookie = ok.entetes.get('set-cookie').split(';')[0];
  for (const vers of ['https://pirate.example', '//pirate.example', '/admin/poe/../../x', '/admin/poe"><script>']) {
    const piege = await appel(`/admin/connexion?vers=${encodeURIComponent(vers)}`, { methode: 'POST', corps });
    assert.equal(piege.entetes.get('location'), '/admin', vers);
  }
});

test('l’accueil range les builds par perso et montre les nouveautés de la semaine', async () => {
  const r = await appel('/admin/poe', { session: true });
  assert.equal(r.statut, 200);
  assert.match(r.texte, /persodessai/);
  assert.match(r.texte, /Pour un autre perso/);
  assert.match(r.texte, /Build &lt;b&gt;Warp/);
  assert.ok(r.texte.indexOf('Warp plus fort') < r.texte.indexOf('Les semaines d’avant'));
  assert.ok(r.texte.indexOf('Vieille nouvelle') > r.texte.indexOf('Les semaines d’avant'));
  assert.doesNotMatch(r.texte, /href="javascript:/);
  assert.equal(r.entetes.get('cache-control'), 'no-store');
  const un = await appel('/admin/poe?perso=essai', { session: true });
  assert.doesNotMatch(un.texte, /Pour un autre perso/);
  assert.match((await appel('/admin', { session: true })).texte, /href="\/admin\/poe"/);
});

test('la fiche porte le code à copier, et seul son propre script peut tourner', async () => {
  const r = await appel('/admin/poe/b/warp', { session: true });
  assert.match(r.texte, new RegExp(`<textarea id="code-0"[^>]*>${CODE}</textarea>`));
  assert.match(r.texte, /href="\/admin\/poe\/g\/warp"/);
  const nonce = /script-src 'nonce-([^']+)'/.exec(r.entetes.get('content-security-policy'))[1];
  assert.ok(r.texte.includes(`<script nonce="${nonce}">`));
  assert.equal((await appel('/admin/poe/b/inconnu', { session: true })).statut, 404);
});

test('le guide sort intact, avec un retour, sans pouvoir appeler le réseau', async () => {
  const r = await appel('/admin/poe/g/warp', { session: true });
  assert.equal(r.statut, 200);
  assert.equal(r.texte.replace(/(<body[^>]*>)<a href="\/admin\/poe\/b\/warp".*?<\/a>/, '$1'), GUIDE);
  const csp = r.entetes.get('content-security-policy');
  assert.match(csp, /worker-src blob:/);
  assert.match(csp, /connect-src 'none'; form-action 'none'/);
  assert.equal((await appel('/admin/poe/g/tornades', { session: true })).statut, 404);
});

test('une demande part une seule fois, se transmet, puis revient avec sa réponse', async () => {
  assert.match((await appel('/admin/poe/b/warp/demande', { methode: 'POST', session: true, corps: 'texte=+' })).entetes.get('location'), /ok=vide/);
  assert.equal((await appel('/admin/poe/b/warp/demande', { methode: 'POST', session: true, corps: 'texte=x', origine: 'https://pirate.example' })).statut, 403);
  const envoi = () => appel('/admin/poe/b/warp/demande', { methode: 'POST', session: true, corps: 'texte=Plus+de+<mana>' });
  assert.equal((await envoi()).statut, 303);
  await envoi(); // double appui
  let { demandes } = await etatServeur();
  assert.deepEqual(demandes.map((d) => [d.build, d.texte, d.transmise_le]), [['warp', 'Plus de <mana>', null]]);
  let page = await appel('/admin/poe/b/warp?ok=demande', { session: true });
  assert.match(page.texte, /Plus de &lt;mana&gt;/);
  assert.match(page.texte, /Atlas la reçoit dans quelques minutes/);
  instant = new Date(instant.getTime() + 30 * 60 * 1000);
  page = await appel('/admin/poe/b/warp', { session: true });
  assert.match(page.texte, /Pas encore partie chez Atlas/);
  const id = demandes[0].id;
  await appel('/admin/api/poe/ack', { methode: 'POST', jeton: true, corps: JSON.stringify({ transmises: [id] }) });
  assert.match((await appel('/admin/poe/b/warp', { session: true })).texte, /Atlas y travaille depuis/);
  await appel('/admin/api/poe/ack', { methode: 'POST', jeton: true, corps: JSON.stringify({ faites: [{ id, reponse: 'Ajout de Clarity' }] }) });
  assert.match((await appel('/admin/poe/b/warp', { session: true })).texte, /Fait le .* : Ajout de Clarity/);
  await appel('/admin/poe/b/warp/demande', { methode: 'POST', session: true, corps: 'texte=essai' });
  const essai = (await etatServeur()).demandes.find((d) => d.texte === 'essai');
  await appel('/admin/api/poe/ack', { methode: 'POST', jeton: true, corps: JSON.stringify({ retirees: [essai.id] }) });
  assert.deepEqual((await etatServeur()).demandes.map((d) => d.id), [id], 'retirer une demande ne touche pas aux autres');
});

test('un contenu invalide est refusé et laisse l’ancien en place', async () => {
  const mauvais = [
    { ...ESPACE, builds: [{ ...ESPACE.builds[0], id: '../x' }] },
    { ...ESPACE, builds: [ESPACE.builds[0], ESPACE.builds[0]] },
    { ...ESPACE, builds: [{ ...ESPACE.builds[0], etat: 'constructor' }] },
    { ...ESPACE, builds: [{ ...ESPACE.builds[0], perso: 'inconnu' }] },
    { builds: [] },
  ];
  for (const e of mauvais) assert.equal((await appel('/admin/api/poe/espace', { methode: 'PUT', jeton: true, corps: JSON.stringify(e) })).statut, 400);
  assert.equal((await appel('/admin/api/poe/guide/..%2Fx', { methode: 'PUT', jeton: true, corps: GUIDE })).statut, 400);
  assert.equal((await appel('/admin/api/poe/guide/warp', { methode: 'PUT', jeton: true, corps: 'pas une page' })).statut, 400);
  assert.equal((await appel('/admin/poe/b/warp', { session: true })).statut, 200);
});

test('les empreintes prouvent ce qui est en ligne ; un guide retiré disparaît ; tout survit au redémarrage', async () => {
  const sha = (x) => crypto.createHash('sha256').update(x).digest('hex');
  let e = await etatServeur();
  assert.equal(e.espace, sha(JSON.stringify(ESPACE)));
  assert.equal(e.guides.warp, sha(GUIDE));
  const sans = { ...ESPACE, builds: ESPACE.builds.map((b) => ({ ...b, guide: false })) };
  await appel('/admin/api/poe/espace', { methode: 'PUT', jeton: true, corps: JSON.stringify(sans) });
  e = await etatServeur();
  assert.deepEqual(e.guides, {});
  const autre = creerServeur({ utilisateur: 'nicolas', empreinteMdp: hacherMotDePasse(MDP), secretSession: 's'.repeat(40), jetonSync: JETON, dossier });
  await new Promise((ok) => autre.listen(0, '127.0.0.1', ok));
  const r = await fetch(`http://127.0.0.1:${autre.address().port}/admin/poe/b/warp`, { headers: { cookie } });
  const texte = await r.text();
  autre.close();
  assert.match(texte, /Ajout de Clarity/);
});

test('la fenêtre de Jarvis : mêmes écrans, sans l’admin, et les demandes des deux côtés se rejoignent', async () => {
  const chezLui = fs.mkdtempSync(path.join(os.tmpdir(), 'admin-poe-fenetre-'));
  const autre = creerServeur({ utilisateur: 'local', empreinteMdp: 'aucun', secretSession: 's'.repeat(40), jetonSync: JETON, dossier: chezLui, maintenant: () => instant, fenetre: true });
  await new Promise((ok) => autre.listen(0, '127.0.0.1', ok));
  const adresse = `http://127.0.0.1:${autre.address().port}/admin`;
  const jarvis = async (racine, chemin, methode, objet) => (await fetch(racine + chemin, { method: methode, headers: { authorization: `Bearer ${JETON}` }, body: objet && JSON.stringify(objet) })).json();
  const page = async (chemin) => (await fetch(adresse + chemin, { headers: { cookie } })).text();
  try {
    const sans = ESPACE.builds.map((b) => ({ ...b, guide: false }));
    await jarvis(adresse, '/api/poe/espace', 'PUT', { ...ESPACE, builds: sans, avis: [{ build: 'warp', texte: 'Warp <illisible>' }] });
    for (const chemin of ['/poe', '/poe/b/warp']) {
      const vue = await page(chemin);
      assert.doesNotMatch(vue, /Pages refaites|Sortir/, chemin);
      assert.match(vue, /Warp &lt;illisible&gt;/, chemin);
    }
    assert.doesNotMatch(await page('/poe/b/tornades'), /illisible/);
    assert.match((await appel('/admin/poe', { session: true })).texte, /Pages refaites[\s\S]*Sortir/);

    await fetch(`${adresse}/poe/b/tornades/demande`, { method: 'POST', headers: { cookie }, body: 'texte=depuis+la+fen%C3%AAtre', redirect: 'manual' });
    const ici = (await jarvis(adresse, '/api/poe', 'GET')).demandes;
    const avant = (await etatServeur()).demandes;
    const uni = await jarvis(`${base}/admin`, '/api/poe/demandes', 'POST', { demandes: [...ici, { id: '../x', build: 'warp', texte: 'x', demandee_le: '2026-12-27' }] });
    assert.equal(uni.demandes.length, avant.length + 1, 'la demande invalide est ignorée');
    await jarvis(`${base}/admin`, '/api/poe/ack', 'POST', { faites: [{ id: ici[0].id, reponse: 'Voilà' }] });
    const retour = await jarvis(adresse, '/api/poe/demandes', 'POST', { demandes: (await etatServeur()).demandes });
    assert.equal(retour.demandes.length, avant.length + 1);
    assert.match(await page('/poe/b/tornades'), /Fait le .* : Voilà/);
    assert.equal((await jarvis(adresse, '/api/poe/demandes', 'POST', { demandes: ici })).changees, 0, 'un état ancien ne fait rien reculer');
  } finally { autre.close(); }
});

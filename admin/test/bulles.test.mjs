// Les infobulles : qui a une fiche, laquelle, et ce qui part au navigateur. Données inventées, serveur réel sur un port libre.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { AUCUNE, lier, lireBulles, siennes } from '../poe/bulles.mjs';
import { creerServeur, hacherMotDePasse } from '../server.mjs';

const f = (nom, t = 'gem') => ({ t, n: [nom], b: [[['m', `effet de ${nom}`]]] });
const PIECE = { t: 'rare', n: ['Vieux Clou', 'Baton'], b: [[['m', '+5 to [Spell|Spell] Skills']], [['m', '30% increased Cast Speed']]] };
const ENVOI = {
  fiches: { 'g:Presence': f('Presence'), 'g:Withering Presence': f('Withering Presence'), 'r:Iron Rune': f('Iron Rune'), "m:Artificer's Orb": f("Artificer's Orb"), 'k:Infusion': f('Infusion', 'mot') },
  def: { Infusion: ['Infusion', 'SECRET du glossaire'] }, mots: { Infusion: 'Infusion' }, cadres: '.t-gem{color:red}',
  noms: { Presence: 'g:Presence', 'Withering Presence': 'g:Withering Presence', 'Iron Rune': 'r:Iron Rune', "Artificer's Orb": "m:Artificer's Orb", Infusion: 'k:Infusion', Fantome: 'g:Fantome' },
  objets: { 'Vieux Clou|Baton': PIECE },
};
const OCTETS = Buffer.from(JSON.stringify(ENVOI));
const bulles = lireBulles(OCTETS);
const personne = { fiches: {}, noms: new Map() };
const relie = (html, perso = personne) => lier(html, bulles, perso).html;

test('un nom du jeu cité dans une phrase est relié, le plus long d’abord, sans avaler l’élision', () => {
  assert.equal(relie('<p>Monte Withering Presence, puis Presence.</p>'), '<p>Monte <x-i data-i="g:Withering Presence" tabindex="0">Withering Presence</x-i>, puis <x-i data-i="g:Presence" tabindex="0">Presence</x-i>.</p>');
  assert.equal(relie('<p>l’Infusion et 2 Artificer’s Orb</p>'), '<p>l’<x-i data-i="k:Infusion" tabindex="0">Infusion</x-i> et 2 <x-i data-i="m:Artificer&#39;s Orb" tabindex="0">Artificer’s Orb</x-i></p>');
  assert.equal(relie('<p>Presences, presence, PreInfusion</p>'), '<p>Presences, presence, PreInfusion</p>');
});

test('sans fiche, rien : ni attribut, ni balise, ni nom relié', () => {
  assert.equal(relie('<div data-i="o:arme" title="Arme">x</div><p><x-i data-i="t:Vite">Vite</x-i> Fantome</p>'), '<div title="Arme">x</div><p>Vite Fantome</p>');
  const html = '<div data-i="g:Presence">Presence</div><p>Infusion</p>';
  assert.equal(lier(html, AUCUNE, personne).html, '<div>Presence</div><p>Infusion</p>');
});

test('un bouton, un champ ou un élément déjà relié garde son texte d’un seul tenant', () => {
  for (const html of ['<button>Presence</button>', '<textarea>Presence</textarea>', '<label>Presence</label>', '<a class="bouton">Presence</a>']) assert.equal(relie(html), html);
  assert.equal(relie('<div data-i="g:Presence" title="Presence">Presence <b>Infusion</b></div>'), '<div data-i="g:Presence" tabindex="0">Presence <b>Infusion</b></div>');
  assert.equal(relie('<a class="rangee"><span>Iron Rune</span></a>'), '<a class="rangee"><span><x-i data-i="r:Iron Rune">Iron Rune</x-i></span></a>', 'dans un lien, pas de second arrêt au clavier');
});

test('la fiche d’une pièce : celle du calcul, sinon celle du guide si chaque ligne est la même', () => {
  const de = (p) => siennes({ r: { pieces: { arme: { nom: 'Vieux Clou', base: 'Baton', lignes: ['+5 to Spell Skills', '30% increased Cast Speed'], ...p } } } }, bulles).fiches['o:arme'];
  assert.deepEqual(de({}), PIECE);
  assert.equal(de({ lignes: ['+6 to Spell Skills'] }), undefined, 'la pièce a changé depuis le guide');
  assert.equal(de({ nom: 'Autre' }), undefined);
  assert.equal(de({ fiche: f('Neuve') }).n[0], 'Neuve');
  const perso = siennes({ r: { pieces: { arme: { nom: 'Vieux Clou', base: 'Baton', lignes: [] } }, etapes: [{ id: 'a1', fiche: f('Achat') }, { id: 'a2' }] }, objet: { resultat: { objet: { fiche: f('Trouve') }, le_tien: null } } }, bulles);
  assert.deepEqual(Object.keys(perso.fiches), ['o:arme', 'e:a1', 'x:trouve']);
  const r = lier('<p data-i="e:a1">x</p><p data-i="e:a2">y</p><p>Ton Vieux Clou</p>', bulles, perso);
  assert.deepEqual(Object.keys(r.fiches), ['e:a1', 'o:arme'], 'seules les fiches citées partent avec l’écran');
});

test('le dépôt public ne porte que le module : ni fiche, ni glossaire, ni cadre du jeu', () => {
  const dossier = new URL('../poe/bulles/', import.meta.url);
  assert.deepEqual(fs.readdirSync(dossier).sort(), ['bulles.css', 'bulles.js']);
  for (const x of fs.readdirSync(dossier)) {
    const t = fs.readFileSync(new URL(x, dossier), 'utf8');
    assert.ok(t.length < 15000, x);
    assert.doesNotMatch(t, /data:image|base64/, x);
  }
});

test('l’envoi : jeton exigé, contenu abîmé refusé, servi connecté seulement, gardé au redémarrage', async (t) => {
  const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'admin-bulles-'));
  const reglages = { utilisateur: 'nicolas', empreinteMdp: hacherMotDePasse('mot de passe d’essai'), secretSession: 's'.repeat(40), jetonSync: 'j'.repeat(40), dossier };
  const ouvrir = async () => { const s = creerServeur(reglages); await new Promise((ok) => s.listen(0, '127.0.0.1', ok)); return [s, `http://127.0.0.1:${s.address().port}`]; };
  let [s, base] = await ouvrir();
  t.after(() => { s.close(); fs.rmSync(dossier, { recursive: true }); });
  const jeton = { authorization: `Bearer ${reglages.jetonSync}` };
  const poser = (body, headers = jeton) => fetch(`${base}/admin/api/poe/bulles`, { method: 'PUT', headers, body });
  const annonce = async () => (await (await fetch(`${base}/admin/api/poe`, { headers: jeton })).json()).bulles;
  assert.equal(await annonce(), null, 'annoncé même vide : Jarvis sait que ce serveur les comprend');
  assert.equal((await poser(OCTETS, {})).status, 401);
  assert.equal((await poser(OCTETS)).status, 200);
  const sha = crypto.createHash('sha256').update(OCTETS).digest('hex');
  assert.equal(await annonce(), sha);
  for (const abime of ['{', '[]', 'null', '{"fiches":{}}', JSON.stringify({ ...ENVOI, cadres: 3 })]) assert.equal((await poser(abime)).status, 400, abime);
  assert.equal(await annonce(), sha, 'un envoi abîmé laisse l’ancien');
  const adresse = `/admin/poe/bulles/${sha.slice(0, 24)}.json`;
  const ferme = await fetch(base + adresse, { redirect: 'manual' });
  assert.equal(ferme.status, 303);
  assert.doesNotMatch(await ferme.text(), /SECRET/);
  const c = await fetch(`${base}/admin/connexion`, { method: 'POST', redirect: 'manual', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ identifiant: 'nicolas', mot_de_passe: 'mot de passe d’essai' }).toString() });
  const cookie = c.headers.get('set-cookie').split(';')[0];
  s.close();
  [s, base] = await ouvrir();
  const r = await fetch(base + adresse, { headers: { cookie } });
  assert.equal(r.status, 200);
  assert.match(r.headers.get('cache-control'), /private.*immutable/);
  const recu = await r.json();
  assert.deepEqual(Object.keys(recu).sort(), ['cadres', 'def', 'fiches', 'mots'], 'noms et objets restent au serveur');
  assert.equal((await fetch(`${base}/admin/poe/bulles/${'0'.repeat(24)}.json`, { headers: { cookie }, redirect: 'manual' })).status, 404);
});

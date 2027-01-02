// « Tes points » : où mettre le point de talent et le point d'Atlas, ce qu'il coche, et les deux côtés qui se rejoignent.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { creerServeur, hacherMotDePasse } from '../server.mjs';

const MDP = 'correct horse battery staple';
const JETON = 'j'.repeat(40);
const PAGE = '/admin/poe/b/warp/upgrade';
const image = (x) => `data:image/webp;base64,${Buffer.from(x).toString('base64')}`;
let instant = new Date('2027-01-02T12:00:00Z');
const passer = (s) => { instant = new Date(instant.getTime() + s * 1000); };

const noeud = (id, ordre, plus) => ({ id, nom: `Talent ${id}`, effets: [`Effet <${id}>`], x: 50, y: 50, r: 2, grand: true, ordre, pourquoi: `Raison ${id}.`, quand: null, choix: null, autres: [], carte: null, ...plus });
const arbre = (id, nom, noeuds, plus) => ({ id, nom, points: noeuds.length, dou: 'De la forteresse.', image: image(id), l: 1500, h: 3000, noeuds, ...plus });
const ATLAS = {
  maj: '2027-01-02', patch: '1', source: [{ nom: 'poe2db', url: 'https://poe2db.tw/' }], lu: null,
  arbres: [
    arbre('tronc', 'Principal', [noeud('a3', 3, { choix: { nom: 'Bonne', effets: ['LA BONNE'] }, autres: [{ nom: 'Autre', effets: ['L’AUTRE'] }] }), noeud('a1', 1, { carte: image('gros plan') }), noeud('a2', 2, { quand: 'Après une Gateway.' }), noeud('a4', 4), noeud('hors', null)]),
    arbre('breach', 'Breach', [noeud('b1', 1), noeud('b2', 2)]),
  ],
};
const build = (id, plus) => ({ id, nom: id, perso: null, classe: 'c', niveau: '1', etat: 'joue', resume: 'RESUME', forces: ['FORCE'], limites: ['LIMITE'], chiffres: [{ nom: 'Boss', valeur: 'CHIFFRE' }], variantes: [], guide: false, patch: '1', maj: '2026-12-27', ...plus });
const ESPACE = { maj: '2027-01-02', patch: '1', persos: [{ id: 'p', nom: 'persodessai', classe: 'c', ligue: 'l', niveau: 91 }], nouveautes: [], builds: [build('warp', { upgrade: true, perso: 'p' }), build('autre', { etat: 'theorique', guide: true, variantes: ['un', 'deux', 'trois'].map((nom) => ({ nom, code: `CODE-${nom}` })) })], atlas: ATLAS };
const BILAN = { boss: 100, carte: 200, vitesse: 3, bouclier: 5000, mana_rendue: 10, mana_depensee: 9, resistances: [75, 75, 75] };
const talent = (id, quand, plus) => ({ id, nom: `Nœud ${id}`, effet: '3% Cast Speed', quand, points: 1, chemin: `Cherche près de ${id}.`, gain: null, retirer: null, ...plus });
const resultat = (plus) => ({
  etat: 'ok', lu_le: instant.toISOString(), prix_le: instant.toISOString(), perso: { nom: 'persodessai', niveau: 91, points_libres: 1 }, budget: { exaltes: 640, texte: '2 divines' }, avant: BILAN, apres: BILAN,
  talents: [talent('1', 'maintenant', { carte: image('arbre passif') }), talent('2', 'niveau 92')], gain_talents: [], etapes: [], total: { exaltes: 0, texte: '0', or: 0 }, reste: { exaltes: 0, texte: '0' }, runes: null, rappels: [], alertes: [], ...plus,
});

// Deux serveurs : le site, et la fenêtre du Mac.
function cote(fenetre) {
  const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'admin-points-'));
  const moi = { cookie: '' };
  const lancer = async () => {
    moi.serveur = creerServeur({ utilisateur: 'nicolas', empreinteMdp: hacherMotDePasse(MDP), secretSession: 's'.repeat(40), jetonSync: JETON, dossier, fenetre, maintenant: () => instant });
    await new Promise((ok) => moi.serveur.listen(0, '127.0.0.1', ok));
    moi.base = `http://127.0.0.1:${moi.serveur.address().port}`;
  };
  const appel = async (chemin, { corps, vue, jeton, methode = corps === undefined ? 'GET' : 'POST' } = {}) => {
    const headers = jeton ? { authorization: `Bearer ${JETON}` } : { cookie: moi.cookie };
    if (vue !== undefined) headers['x-vue'] = vue;
    if (corps !== undefined) headers['content-type'] = 'application/x-www-form-urlencoded';
    const r = await fetch(moi.base + chemin, { method: methode, headers, body: corps, redirect: 'manual' });
    return { statut: r.status, texte: await r.text(), entetes: r.headers };
  };
  const api = async (chemin, corps, methode) => { const r = await appel(`/admin/api/poe${chemin}`, { jeton: true, corps: JSON.stringify(corps), methode }); return { statut: r.statut, ...JSON.parse(r.texte) }; };
  const lire = (r) => { const v = JSON.parse(r.texte); return { ...v, html: v.html.replace(/[\u00a0\u202f]/g, ' ') }; };
  const etat = async (params = '') => lire(await appel(PAGE + params, { vue: '' }));
  return Object.assign(moi, {
    lancer, appel, api, etat,
    geste: async (corps, params = '') => lire(await appel(`${PAGE}/geste?ici=${encodeURIComponent(PAGE + params)}`, { corps: new URLSearchParams({ resultat: (await etat()).resultat, ...corps }).toString() })),
    espace: (atlas) => api('/espace', { ...ESPACE, atlas }, 'PUT'),
    calculer: async (r) => {
      await appel(PAGE, { corps: 'divine=2' });
      const { demande } = await api('/upgrade/prendre', {});
      assert.equal((await api('/upgrade/resultat', { id: demande.id, resultat: r })).statut, 200);
    },
    ouvrir: async () => {
      await lancer();
      const ok = await appel('/admin/connexion', { corps: new URLSearchParams({ identifiant: 'nicolas', mot_de_passe: MDP }).toString() });
      moi.cookie = ok.entetes.get('set-cookie').split(';')[0];
      await appel('/admin/api/poe/guide/autre', { jeton: true, methode: 'PUT', corps: '<!doctype html><body>g' });
      assert.equal((await moi.espace(ATLAS)).statut, 200);
    },
  });
}
const site = cote(false);
const mac = cote(true);
before(async () => { await site.ouvrir(); await mac.ouvrir(); });
after(() => { site.serveur.close(); mac.serveur.close(); });
const suivant = (html) => /class="n suivant[^>]*aria-label="([^",]+),/.exec(html)?.[1];
const points = (html) => /<section class="tespoints"[\s\S]*?<\/section>/.exec(html)?.[0] || '';

test('avant tout calcul, le point d’Atlas se voit déjà, sans compte inventé', async () => {
  const { html } = await site.etat();
  assert.match(points(html), /pts seul[\s\S]*Atlas[\s\S]*Ton prochain point d’Atlas[\s\S]*<img src="\/admin\/poe\/image\/[a-f0-9]+" alt="Talent a1[\s\S]*Talent a1[\s\S]*Effet &lt;a1&gt;[\s\S]*Tu l’as déjà \?[\s\S]*C’est placé/);
  assert.doesNotMatch(points(html), /à placer/);
});

test('en ouvrant la page : les deux cartes, chacune avec son arbre en image', async () => {
  await site.calculer(resultat());
  const { html, titre } = await site.etat();
  assert.match(points(html), /<h3>Passif<\/h3><span>1 point à placer[\s\S]*alt="Nœud 1, entouré[\s\S]*3% Cast Speed[\s\S]*Cherche près de 1\.[\s\S]*<h3>Atlas<\/h3>[\s\S]*Talent a1/);
  assert.ok(html.indexOf('tespoints') < html.indexOf('Garde ta monnaie'), 'les points avant les achats');
  assert.equal(titre, 'Prêt : 1 chose à faire');
  const apres = await site.geste({ geste: 'fait', pas: 'talents', fait: '1' });
  assert.match(apres.html, /C’est placé\.[\s\S]*Annuler[\s\S]*Prochain point, niveau 92<\/span><b>Nœud 2/);
  await site.geste({ geste: 'fait', pas: 'talents', fait: '0' });
});

test('sans image, sans Atlas, en plein calcul : la page s’affiche quand même', async () => {
  await site.calculer(resultat({ talents: [talent('1', 'maintenant'), talent('2', 'maintenant')] }));
  assert.match(points((await site.etat()).html), /2 points à placer[\s\S]*Ensuite : Nœud 2[\s\S]*Les 2 sont placés/);
  assert.equal((await site.espace(undefined)).statut, 200);
  const { html } = await site.etat();
  assert.doesNotMatch(html, /<h3>Atlas|vue=atlas|class="vue-pt"/);
  assert.match(points(html), /pts seul[\s\S]*Passif/);
  assert.match((await site.etat('?vue=atlas')).html, /Place tes points/, 'un vieux lien mène aux talents');
  await site.espace(ATLAS);
  await site.appel(PAGE, { corps: 'divine=2' });
  const encours = (await site.etat()).html;
  assert.match(encours, /tespoints[\s\S]*D’après ton perso lu à [\s\S]*Je refais ta liste/);
  const { demande } = await site.api('/upgrade/prendre', {});
  await site.api('/upgrade/resultat', { id: demande.id, resultat: resultat() });
});

test('« C’est placé » avance d’un point, « Annuler » le rend', async () => {
  const apres = await site.geste({ geste: 'atlas', noeuds: 'a1', pris: '1' });
  assert.match(apres.html, /C’est placé\.[\s\S]*data-geste="geste=atlas&amp;noeuds=a1&amp;pris=0"[\s\S]*Talent a2[\s\S]*Après une Gateway/);
  assert.doesNotMatch(apres.html, /Tu l’as déjà/);
  assert.match(apres.html, /class="loupe"[\s\S]*style="left:50%;top:50%;width:4%"/, 'sans gros plan, l’arbre agrandi autour du talent');
  assert.match(points((await site.geste({ geste: 'atlas', noeuds: 'a1', pris: '0' })).html), /Talent a1/);
});

test('l’arbre : toucher un talent ouvre sa fiche, « J’en suis là » coche tout ce qui précède, et rien d’autre', async () => {
  let { html } = await site.etat('?vue=atlas');
  assert.equal(suivant(html), 'Talent a1');
  assert.match(html, /Et après[\s\S]*Talent a2[\s\S]*Raison a2[\s\S]*Talent a3[\s\S]*Talent a4/);
  html = (await site.etat('?vue=atlas&arbre=tronc&noeud=a3')).html;
  assert.match(html, /<h3 class="nom">Talent a3[\s\S]*Point 3 sur 4[\s\S]*Choisis<\/small>LA BONNE[\s\S]*Ou<\/small>L’AUTRE[\s\S]*Je l’ai[\s\S]*J’en suis là[\s\S]*les 2 talents d’avant/);
  html = (await site.geste({ geste: 'atlas', jusqu: 'a3' }, '?vue=atlas&arbre=tronc&noeud=a3')).html;
  assert.match(html, /3 talents cochés\.[\s\S]*Annuler[\s\S]*Je ne l’ai pas/);
  assert.equal(suivant(html), 'Talent a4');
  assert.equal(suivant((await site.etat('?vue=atlas&arbre=breach')).html), 'Talent b1', 'un autre arbre ne bouge pas');
  html = (await site.etat('?vue=atlas&arbre=tronc&noeud=hors')).html;
  assert.match(html, /Pas dans l’ordre conseillé/);
  assert.doesNotMatch(html, /J’en suis là<\/button>/);
  await site.geste({ geste: 'atlas', noeuds: 'inconnu constructor __proto__', pris: '1' });
  assert.deepEqual(Object.keys((await site.api('/atlas', { coches: {} })).coches).sort(), ['a1', 'a2', 'a3']);
  html = (await site.geste({ geste: 'atlas', noeuds: 'a1 a2 a3', pris: '0' }, '?vue=atlas')).html;
  assert.equal(suivant(html), 'Talent a1');
});

test('ce qu’Atlas a lu compte, un geste plus récent gagne, et le nombre de points libres suit', async () => {
  passer(60);
  const lu = { le: instant.toISOString(), pris: ['a1'], libres: { tronc: 2, breach: 1 } };
  await site.espace({ ...ATLAS, lu });
  let { html } = await site.etat();
  assert.match(points(html), /2 points à placer[\s\S]*Talent a2[\s\S]*Il t’en reste aussi dans[\s\S]*Breach/, 'les coches d’avant la lecture ne comptent plus');
  await site.geste({ geste: 'atlas', noeuds: 'a2', pris: '1' });
  html = (await site.geste({ geste: 'atlas', noeuds: 'a3', pris: '1' })).html;
  assert.match(points(html), /Atlas, arbre Breach[\s\S]*1 point à placer[\s\S]*Talent b1/, 'plus rien à placer dans le tronc');
  html = (await site.geste({ geste: 'atlas', noeuds: 'b1', pris: '1' })).html;
  assert.match(points(html), /Prochain point d’Atlas<\/span><b>Talent a4/);
  assert.doesNotMatch(points(html), /<h3>Atlas/);
  html = (await site.geste({ geste: 'atlas', noeuds: 'a4', pris: '1' })).html;
  assert.doesNotMatch((await site.etat('?vue=atlas&arbre=tronc')).html, /-\d+ point/, 'plus coché que lu : aucun compte');
  passer(60);
  await site.espace({ ...ATLAS, lu: { le: instant.toISOString(), pris: [], libres: null } });
  assert.match(points((await site.etat()).html), /Ton prochain point d’Atlas[\s\S]*Talent a1/, 'une lecture plus récente gagne');
  await site.espace(ATLAS);
  await site.geste({ geste: 'atlas', noeuds: 'a1 a2 a3 a4 b1', pris: '0' });
});

test('la fenêtre du Mac et le site se rejoignent : le geste le plus récent gagne ; tout survit au redémarrage', async () => {
  const joindre = async () => {
    const { coches } = await mac.api('/atlas', { coches: {} });
    const reunies = (await site.api('/atlas', { coches })).coches;
    await mac.api('/atlas', { coches: reunies });
  };
  passer(5);
  await mac.geste({ geste: 'atlas', jusqu: 'a2' });
  await joindre();
  assert.equal(suivant((await site.etat('?vue=atlas')).html), 'Talent a3');
  passer(5);
  await site.geste({ geste: 'atlas', noeuds: 'a2', pris: '0' });
  await joindre();
  assert.equal(suivant((await mac.etat('?vue=atlas')).html), 'Talent a2', 'décoché au téléphone, décoché sur le Mac');
  assert.equal((await site.api('/atlas', { coches: { a2: { pris: true, le: '2020-01-01T00:00:00Z' }, 'x y': { pris: true, le: instant.toISOString() }, a4: { pris: 'oui', le: 'hier' } } })).changees, 0);
  assert.equal((await site.api('/atlas', {})).statut, 400);
  assert.equal((await site.appel('/admin/api/poe/atlas', { corps: '{}' })).statut, 401);
  site.serveur.close();
  await site.lancer();
  assert.equal(suivant((await site.etat('?vue=atlas')).html), 'Talent a2');
});

test('la fenêtre et le site montrent la même liste : la plus récente, puis le dernier geste dessus', async () => {
  const joindre = async () => {
    const [ici, la] = [await mac.api('/listes', {}), await site.api('/listes', {})];
    const plus = (a, b) => `${a?.recu_le}${a?.touche_le}` > `${b?.recu_le || ''}${b?.touche_le || ''}`;
    for (const [de, vers, a, b] of [[mac, site, ici, la], [site, mac, la, ici]]) if (a.listes.warp && plus(a.listes.warp, b.listes.warp)) return (await vers.api('/listes', { build: 'warp', liste: (await de.api('/listes', { donner: 'warp' })).liste })).posee;
    return false;
  };
  passer(60);
  await mac.calculer(resultat({ talents: [talent('7', 'maintenant')] }));
  assert.equal(await joindre(), true);
  assert.match(points((await site.etat()).html), /Nœud 7/);
  assert.equal(await joindre(), false, 'rien de neuf, rien ne part');
  passer(5);
  await site.geste({ geste: 'fait', pas: 'talents', fait: '1' });
  assert.equal(await joindre(), true);
  assert.doesNotMatch(points((await mac.etat()).html), /Nœud 7/, 'placé au téléphone, placé sur le Mac');
  const vieille = (await site.api('/listes', { donner: 'warp' })).liste;
  passer(5);
  await mac.calculer(resultat({ talents: [talent('8', 'maintenant')] }));
  passer(5);
  await site.geste({ geste: 'bourse', divine: '9' });
  assert.equal(await joindre(), true);
  assert.match(points((await site.etat()).html), /Nœud 8/, 'un geste sur une vieille liste ne la fait pas gagner');
  assert.equal((await mac.api('/listes', { build: 'warp', liste: vieille })).posee, false);
  const neuve = { ...vieille, recu_le: new Date(instant.getTime() + 1000).toISOString() };
  assert.equal((await site.api('/listes', { build: 'warp', liste: { ...neuve, resultat: { etat: 'ok', etapes: null } } })).statut, 400);
  assert.equal((await site.api('/listes', { build: 'autre', liste: neuve })).posee, false);
  await site.appel(PAGE, { corps: 'divine=2' });
  assert.equal((await site.api('/listes', { build: 'warp', liste: neuve })).posee, false, 'un calcul en cours passe d’abord');
  const { demande } = await site.api('/upgrade/prendre', {});
  await site.api('/upgrade/resultat', { id: demande.id, resultat: resultat() });
});

test('un arbre abîmé est refusé à l’envoi, l’ancien reste ; un arbre fini le dit', async () => {
  for (const casse of [{ arbres: [] }, { arbres: [{ id: 'x', nom: 'X' }] }, { arbres: [arbre('x', 'X', [noeud('1', 1), noeud('1', 2)])] }, { arbres: [arbre('a b', 'X', [])] }]) assert.equal((await site.espace(casse)).statut, 400);
  assert.match((await site.etat('?vue=atlas')).html, /Ton arbre d’Atlas/);
  await site.geste({ geste: 'atlas', jusqu: 'b2' });
  assert.match((await site.etat('?vue=atlas&arbre=breach')).html, /Cet arbre est fini/);
  assert.equal((await site.espace({ arbres: [{ id: 'nu', nom: 'Nu', noeuds: [{ id: 'n1', nom: 'Seul', ordre: 1 }] }] })).statut, 200);
  for (const q of ['', '?vue=atlas', '?vue=atlas&noeud=n1']) assert.match((await site.etat(q)).html, /Seul/, `sans image ni effet, ${q}`);
  await site.espace(ATLAS);
});

test('la fiche d’un build : le guide d’abord, puis le résumé, les forces, les chiffres ; un seul code déplié', async () => {
  const html = (await site.appel('/admin/poe/b/autre')).texte;
  const ou = ['class="plein" href="/admin/poe/g/autre"', 'RESUME', 'FORCE', 'LIMITE', 'CHIFFRE', 'CODE-un', 'Les autres versions (2)', 'CODE-deux', 'CODE-trois'].map((x) => html.indexOf(x));
  assert.ok(ou.every((x, i) => x > 0 && (!i || x > ou[i - 1])), ou.join(' '));
});

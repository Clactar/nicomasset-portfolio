// Espace Path of Exile 2, servi sur /admin/poe derrière la session de l'admin.
//
// Ce dépôt est public : aucun build n'y vit. Tout le contenu est envoyé par Jarvis
// (scripts/poe2-publier.py) avec le jeton de synchro et rangé sur le volume :
//   poe/espace.json       : persos, builds, codes Path of Building, nouveautés
//   poe/guides/<id>.html  : le guide autonome d'un build, à une adresse stable (/admin/poe/g/<id>), et celui du farming (guide-farming)
//   poe/upgrade.json      : l'écran « Acheter », voir upgrade/etat.mjs
//   poe/atlas.json        : ce qu'il a coché dans son arbre d'Atlas, voir points/etat.mjs
//   poe/bulles.json       : les fiches du jeu pour les infobulles, voir bulles.mjs
//   poe/demandes.json     : ce que Nicolas demande ici ; Jarvis le relève, le confie à Atlas et l'acquitte
//
// Jarvis sert ces mêmes écrans dans sa fenêtre sur le Mac (`fenetre: true`), avec son propre volume. Les demandes et les
// refus des deux côtés se rejoignent par POST /admin/api/poe/demandes et /admin/api/poe/refus, ses points d'Atlas par
// /admin/api/poe/atlas, sa liste (le dernier calcul et ce qu'il y a coché) par /admin/api/poe/listes.
//
// /admin/poe ouvre « Acheter » pour le build joué. Ses écrans (coquille.mjs) sont des adresses ordinaires ; avec l'en-tête
// `x-vue`, la même adresse rend l'écran seul, en JSON, et 204 si rien n'a changé. Le guide, lui, est une page à part
// (/admin/poe/g/<id>) : dans la fenêtre du Mac il s'affiche dans un cadre, sur le site il prend toute la page. Le guide farming
// (/admin/poe/farming, `espace.farming`) est un onglet des deux côtés : toujours dans un cadre, sous la barre.

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { ETATS, FARMING, injecterRetour, reponses } from './builds.mjs';
import { lireBulles } from './bulles.mjs';
import { creerEtat } from './upgrade/etat.mjs';
import { creerPoints, defautAtlas } from './points/etat.mjs';
import { lireVue, page, rendre } from './coquille.mjs';
import { sujetDe, surEcran } from './demander.mjs';

const ID = /^[a-z0-9][a-z0-9-]{0,60}$/;
const ESPACE_MAX = 12 * 1024 * 1024;
const RESULTAT_MAX = 8 * 1024 * 1024;
const GUIDE_MAX = 8 * 1024 * 1024;
const OBJET_MAX = 8 * 1024 * 1024;
const DEMANDE = /^d-[a-z0-9]{1,16}-[a-f0-9]{6}$/;
const TEXTE_MAX = 5000;
const DOUBLON_MS = 60 * 1000;
const IMAGES_MAX = 600;
const POLICES = new URL('./polices/', import.meta.url);

// Un guide porte ses scripts et ses images en ligne, et calcule dans un Worker en blob.
// Il ne peut ni appeler le réseau ni poster de formulaire : il partage l'origine de l'admin.
const CSP_GUIDE =
  "default-src 'none'; script-src 'unsafe-inline' blob:; worker-src blob:; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; connect-src 'none'; form-action 'none'; frame-ancestors 'none'; base-uri 'none'";
const CSP_GUIDE_CADRE = CSP_GUIDE.replace("frame-ancestors 'none'", "frame-ancestors 'self'");
const cspPage = (nonce) =>
  `default-src 'none'; frame-src 'self'; connect-src 'self'; img-src 'self' data:; script-src 'nonce-${nonce}'; style-src 'unsafe-inline'; font-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'`;

const empreinte = (octets) => crypto.createHash('sha256').update(octets).digest('hex');

function lire(fichier) {
  try {
    return fs.readFileSync(fichier);
  } catch (e) {
    if (e.code === 'ENOENT') return null;
    throw e;
  }
}

function ecrire(fichier, octets) {
  const tmp = `${fichier}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, octets);
  fs.renameSync(tmp, fichier);
}

function defautEspace(e) {
  if (!e || !Array.isArray(e.persos) || !Array.isArray(e.builds) || !Array.isArray(e.nouveautes)) return 'persos, builds et nouveautes sont attendus';
  const persos = new Set(e.persos.map((p) => p.id));
  const vus = new Set();
  for (const b of e.builds) {
    if (!ID.test(b.id || '') || vus.has(b.id)) return `build « ${b.id} » : identifiant invalide ou en double`;
    if (b.id === FARMING) return `« ${FARMING} » est réservé au guide farming`;
    vus.add(b.id);
    if (!Object.hasOwn(ETATS, b.etat)) return `build « ${b.id} » : état inconnu`;
    if (b.perso && !persos.has(b.perso)) return `build « ${b.id} » : perso inconnu`;
  }
  if (e.farming != null && ![e.farming.titre, e.farming.resume].every((x) => x && typeof x === 'string')) return 'farming : titre et resume sont attendus';
  return e.atlas == null ? null : defautAtlas(e.atlas);
}

export function creerPoe({ dossier, maintenant, fenetre, lireCorps, formulaire, html, json, envoyer, rediriger, pageErreur }) {
  const racine = path.join(dossier, 'poe');
  const dossierGuides = path.join(racine, 'guides');
  const fichierEspace = path.join(racine, 'espace.json');
  const fichierDemandes = path.join(racine, 'demandes.json');
  const fichierBulles = path.join(racine, 'bulles.json');
  fs.mkdirSync(dossierGuides, { recursive: true });

  const vide = { maj: null, patch: null, persos: [], builds: [], nouveautes: [] };
  let espace = JSON.parse(lire(fichierEspace) || 'null') || vide;
  let demandes = JSON.parse(lire(fichierDemandes) || '[]');
  let bulles = lireBulles(lire(fichierBulles));
  const sauverDemandes = () => ecrire(fichierDemandes, JSON.stringify(demandes, null, 1));

  const fichierUpgrade = path.join(racine, 'upgrade.json');
  const upgrade = creerEtat({
    lire: () => JSON.parse(lire(fichierUpgrade) || 'null'),
    sauver: (etats) => ecrire(fichierUpgrade, JSON.stringify(etats)),
    maintenant,
  });
  const fichierAtlas = path.join(racine, 'atlas.json');
  const points = creerPoints({ lire: () => JSON.parse(lire(fichierAtlas) || 'null'), sauver: (coches) => ecrire(fichierAtlas, JSON.stringify(coches)), maintenant });
  const joue = () => espace.builds.find((b) => b.upgrade && b.etat === 'joue') || espace.builds.find((b) => b.upgrade);
  const contenu = (build, etat, vue) => ({
    ...etat, build, espace, demandes, fenetre, adresse: `/admin/poe/b/${build.id}/upgrade`,
    perso: espace.persos.find((x) => x.id === build.perso), atlas: points.pour(espace.atlas), icones: espace.monnaies, gemmes: espace.gemmes, bulles, vue,
  });
  // Les images arrivent dans le résultat, en `data:`. Servies à part et gardées par le navigateur, un écran pèse dix fois moins.
  const images = new Map();
  const sortirImages = (html) => html.replace(/src="data:(image\/(?:png|webp|jpeg|gif));base64,([A-Za-z0-9+/=]+)"/g, (_, type, donnees) => {
    const cle = empreinte(donnees).slice(0, 24);
    images.delete(cle);
    images.set(cle, { type, donnees });
    if (images.size > IMAGES_MAX) images.delete(images.keys().next().value);
    return `src="/admin/poe/image/${cle}"`;
  });
  // L'écran qu'une adresse demande, ou rien. « Mes builds » garde en haut le perso et la bourse du build joué.
  const AUCUN = { id: '', nom: '', perso: null };
  const ouVa = ({ pathname, searchParams: q }) => {
    if (/^\/admin\/poe(\/builds)?$/.test(pathname)) {
      const perso = q.get('perso');
      return { build: joue() || AUCUN, vue: () => ({ ecran: 'builds', fiche: ['nouveautes', 'demandes'].includes(q.get('voir')) ? q.get('voir') : null, perso: espace.persos.some((x) => x.id === perso) ? perso : null }) };
    }
    if (pathname === '/admin/poe/farming') return espace.farming ? { build: joue() || AUCUN, vue: () => ({ ecran: 'farming' }) } : null;
    const [, id, suite] = /^\/admin\/poe\/b\/([^/]+)(\/upgrade|\/guide)?$/.exec(pathname) || [];
    const build = espace.builds.find((b) => b.id === id);
    if (!build) return null;
    if (suite === '/upgrade') return build.upgrade ? { build, vue: (etat) => lireVue(q, { ...etat, atlas: espace.atlas }) } : null;
    if (suite === '/guide') return fenetre && build.guide ? { build: joue() || AUCUN, vue: () => ({ ecran: 'guide', fiche: id }) } : null;
    return { build: joue() || AUCUN, vue: () => ({ ecran: 'builds', fiche: id, compare: q.get('comparer') === '1' }) };
  };
  // Une réponse d'Atlas affichée est lue : la pastille de « Mes builds » s'éteint, sur le Mac comme sur le site.
  const marquerLues = (build, vue) => {
    const ecran = vue.question?.ecran || (['piece', 'mieux'].includes(vue.ecran) ? `piece-${vue.place}` : vue.ecran === 'builds' ? 'build' : vue.ecran);
    const lues = reponses(demandes, maintenant()).filter((d) => vue.fiche === 'demandes' || surEcran(d, vue.fiche || build.id, ecran));
    for (const d of lues) d.lue_le = maintenant().toISOString();
    if (lues.length) sauverDemandes();
  };
  const vueDe = ({ build, vue: lire }, plus) => {
    const etat = upgrade.pour(build.id);
    const ici = lire(etat);
    const vue = rendre({ ...contenu(build, etat, ici), ...plus });
    marquerLues(build, ici);
    vue.html = sortirImages(vue.html);
    return { ...vue, cle: empreinte(JSON.stringify(vue)).slice(0, 16) };
  };
  // Un résultat que la page ne sait pas afficher est refusé : chaque écran est rendu avant d'être gardé.
  const essayer = (etat) => {
    const build = { id: 'essai', nom: '' };
    const s = { ...etat, budget: etat.budget || {}, maintenant: maintenant(), objet: { resultat: null, ...etat.objet, demande: null }, mieux: { resultats: {}, ...etat.mieux, demande: null }, lecture: { acces: false, enCours: false } };
    const places = [...Object.keys(etat.resultat?.pieces || {}), ...(etat.resultat?.etapes || []).map((x) => x.place).filter(Boolean)];
    const reponses = [['farmer', 'but', etat.resultat?.farm], ['meurs', 'cause', etat.resultat?.meurs]].flatMap(([v, k, o]) => ['', ...Object.keys(o || {})].map((x) => `vue=${v}&${k}=${x}`));
    for (const q of ['', 'vue=talents', 'vue=objet', ...reponses, ...places.flatMap((x) => [`piece=${x}`, `vue=mieux&piece=${x}`]), ...(etat.resultat?.etapes || []).map((x) => `achat=${encodeURIComponent(x.id || `e${x.rang}`)}`)]) rendre(contenu(build, s, lireVue(new URLSearchParams(q), s)));
  };

  // L'écran d'où part une demande : sa réponse y revient, et Atlas sait de quoi il parle.
  const deEcran = (ecran) => { const sujet = sujetDe(ecran); return sujet ? { ecran, sujet } : {}; };
  const guideDe = (id) => path.join(dossierGuides, `${id}.html`);
  const guides = () => fs.readdirSync(dossierGuides).filter((f) => f.endsWith('.html')).map((f) => f.slice(0, -5));

  // Une demande faite de l'autre côté arrive ici, une demande connue avance ; rien ne recule ni ne se perd.
  function rejoindre(recues) {
    let n = 0;
    for (const r of recues) {
      if (!DEMANDE.test(r.id || '') || !ID.test(r.build || '') || !r.texte || Number.isNaN(Date.parse(r.demandee_le))) continue;
      let d = demandes.find((x) => x.id === r.id);
      if (!d) {
        d = { id: r.id, build: r.build, ...deEcran(r.ecran), texte: String(r.texte).slice(0, TEXTE_MAX), demandee_le: r.demandee_le, transmise_le: null, faite_le: null, reponse: null };
        demandes.push(d);
        n++;
      }
      for (const k of ['transmise_le', 'faite_le', 'reponse', 'lue_le']) if (!d[k] && r[k]) { d[k] = String(r[k]).slice(0, TEXTE_MAX); n++; }
    }
    if (n) {
      demandes.sort((a, b) => a.demandee_le.localeCompare(b.demandee_le));
      sauverDemandes();
    }
    return n;
  }

  // API à jeton : l'appelant a déjà vérifié le jeton.
  async function api(req, res, p) {
    const m = req.method;
    if (p === '/admin/api/poe' && m === 'GET') {
      const octets = lire(fichierEspace);
      return json(res, 200, {
        espace: octets && empreinte(octets),
        bulles: (lire(fichierBulles) || null) && empreinte(lire(fichierBulles)),
        guides: Object.fromEntries(guides().map((id) => [id, empreinte(lire(guideDe(id)))])),
        demandes,
      });
    }
    if (p === '/admin/api/poe/espace' && m === 'PUT') {
      const octets = await lireCorps(req, ESPACE_MAX);
      const recu = JSON.parse(octets.toString('utf8'));
      const defaut = defautEspace(recu);
      if (defaut) return json(res, 400, { erreur: defaut });
      const cites = new Set([...recu.builds.filter((b) => b.guide).map((b) => b.id), ...(recu.farming ? [FARMING] : [])]);
      const absent = [...cites].find((id) => !fs.existsSync(guideDe(id)));
      if (absent) return json(res, 409, { erreur: `le guide « ${absent} » n'est pas encore arrivé` });
      ecrire(fichierEspace, octets);
      espace = recu;
      for (const id of guides()) if (!cites.has(id)) fs.rmSync(guideDe(id));
      return json(res, 200, { ok: true, builds: recu.builds.length });
    }
    if (p === '/admin/api/poe/bulles' && m === 'PUT') {
      const octets = await lireCorps(req, ESPACE_MAX);
      let neuves;
      try {
        neuves = lireBulles(octets);
      } catch (e) {
        return json(res, 400, { erreur: `infobulles illisibles : ${e.message}` });
      }
      ecrire(fichierBulles, octets);
      bulles = neuves;
      return json(res, 200, { ok: true, fiches: bulles.cles.size });
    }
    const mg = /^\/admin\/api\/poe\/guide\/([^/]+)$/.exec(p);
    if (mg && m === 'PUT') {
      if (!ID.test(mg[1])) return json(res, 400, { erreur: 'identifiant invalide' });
      const octets = await lireCorps(req, GUIDE_MAX);
      if (!/^\s*<!doctype html/i.test(octets.subarray(0, 200).toString('utf8'))) return json(res, 400, { erreur: 'page HTML attendue' });
      ecrire(guideDe(mg[1]), octets);
      return json(res, 200, { ok: true });
    }
    if (p === '/admin/api/poe/demandes' && m === 'POST') {
      const { demandes: recues } = JSON.parse((await lireCorps(req)).toString('utf8'));
      if (!Array.isArray(recues)) return json(res, 400, { erreur: 'demandes attendues' });
      return json(res, 200, { changees: rejoindre(recues), demandes });
    }
    if (p === '/admin/api/poe/refus' && m === 'POST') {
      const { refus } = JSON.parse((await lireCorps(req)).toString('utf8'));
      if (!refus || typeof refus !== 'object') return json(res, 400, { erreur: 'refus attendus' });
      return json(res, 200, { changes: upgrade.rejoindreRefus(refus, (id) => espace.builds.some((b) => b.id === id)), refus: upgrade.refus() });
    }
    // `listes` : leurs dates, à chaque fois. `donner` : rend celle-là en entier ; `build` et `liste` : pose celle de l'autre côté.
    if (p === '/admin/api/poe/listes' && m === 'POST') {
      const { donner, build, liste } = JSON.parse((await lireCorps(req, RESULTAT_MAX)).toString('utf8'));
      let posee = false;
      try {
        posee = espace.builds.some((b) => b.id === build && b.upgrade) && upgrade.rejoindreListe(build, liste, essayer);
      } catch (e) {
        return json(res, 400, { erreur: `liste impossible à afficher : ${e.message}` });
      }
      return json(res, 200, { posee, listes: upgrade.listes(), liste: donner ? upgrade.liste(donner) : null });
    }
    if (p === '/admin/api/poe/atlas' && m === 'POST') {
      const { coches } = JSON.parse((await lireCorps(req)).toString('utf8'));
      if (!coches || typeof coches !== 'object') return json(res, 400, { erreur: 'coches attendues' });
      return json(res, 200, { changees: points.rejoindre(coches), coches: points.coches() });
    }
    if (p === '/admin/api/poe/ack' && m === 'POST') {
      const corps = JSON.parse((await lireCorps(req)).toString('utf8'));
      const le = maintenant().toISOString();
      const avant = demandes.length;
      demandes = demandes.filter((d) => !(corps.retirees || []).includes(d.id));
      let n = avant - demandes.length;
      for (const d of demandes) {
        if ((corps.transmises || []).includes(d.id) && !d.transmise_le) { d.transmise_le = le; n++; }
        const faite = (corps.faites || []).find((f) => f.id === d.id);
        if (faite) {
          Object.assign(d, { faite_le: le, transmise_le: d.transmise_le || le, reponse: String(faite.reponse || '').slice(0, TEXTE_MAX) });
          n++;
        }
      }
      sauverDemandes();
      return json(res, 200, { ok: true, acquittes: n });
    }
    const mu = /^\/admin\/api\/poe\/upgrade\/(prendre|avancement|resultat)$/.exec(p);
    if (mu && m === 'POST') {
      const corps = JSON.parse((await lireCorps(req, RESULTAT_MAX)).toString('utf8'));
      if (mu[1] === 'prendre') return json(res, 200, { demande: upgrade.prendre(corps) });
      if (mu[1] === 'avancement') return json(res, upgrade.avancer(corps) ? 200 : 409, {});
      let connue;
      try {
        connue = upgrade.rendre(corps, essayer);
      } catch (e) {
        return json(res, 400, { erreur: `résultat impossible à afficher : ${e.message}` });
      }
      return json(res, connue ? 200 : 409, {});
    }
    return json(res, 404, { erreur: 'route inconnue' });
  }

  // Pages : l'appelant a déjà vérifié la session.
  async function pages(req, res, p, url) {
    const m = req.method;
    if (p === '/admin/poe' && m === 'GET' && joue()) return rediriger(res, `/admin/poe/b/${joue().id}/upgrade`);
    const ecran = m === 'GET' && ouVa(url);
    if (ecran) {
      const vue = vueDe(ecran);
      if ('x-vue' in req.headers) return vue.cle === req.headers['x-vue'] ? envoyer(res, 204) : json(res, 200, vue);
      const nonce = crypto.randomBytes(16).toString('base64');
      return html(res, 200, page(vue, nonce), { 'content-security-policy': cspPage(nonce) });
    }

    const mi = /^\/admin\/poe\/image\/([a-f0-9]{24})$/.exec(p);
    if (mi && m === 'GET') {
      const image = images.get(mi[1]);
      if (!image) return envoyer(res, 404, '', 'text/plain');
      return envoyer(res, 200, Buffer.from(image.donnees, 'base64'), image.type, { 'cache-control': 'private, max-age=31536000, immutable' });
    }

    // L'adresse porte l'empreinte du contenu : le navigateur ne le demande qu'une fois par version.
    if (p === `/admin/poe/bulles/${bulles.cle}.json` && bulles.gz && m === 'GET') {
      return envoyer(res, 200, bulles.gz, 'application/json; charset=utf-8', { 'content-encoding': 'gzip', 'cache-control': 'private, max-age=31536000, immutable' });
    }

    const mf = /^\/admin\/poe\/police\/([a-z0-9-]+\.woff2)$/.exec(p);
    if (mf && m === 'GET') {
      const police = lire(new URL(mf[1], POLICES));
      if (!police) return envoyer(res, 404, '', 'text/plain');
      return envoyer(res, 200, police, 'font/woff2', { 'cache-control': 'private, max-age=31536000, immutable' });
    }

    if (p === `/admin/poe/g/${FARMING}` && espace.farming && m === 'GET') return html(res, 200, lire(guideDe(FARMING)), { 'content-security-policy': CSP_GUIDE_CADRE });

    const mb = /^\/admin\/poe\/(b|g)\/([^/]+)(\/demande|\/objet|\/mieux|\/lecture|\/upgrade(?:\/geste|\/etat|\/fait)?)?$/.exec(p);
    const build = mb && espace.builds.find((b) => b.id === mb[2]);
    if (!build) return html(res, 404, pageErreur('Ce build n’est pas dans la liste.', '/admin/poe', 'Retour aux builds'));
    const [, sorte, id, action] = mb;

    if (sorte === 'g' && !action && m === 'GET') {
      const guide = build.guide && lire(guideDe(id));
      if (!guide) return html(res, 404, pageErreur('Ce build n’a pas de guide.', `/admin/poe/b/${id}`, 'Retour au build'));
      if (fenetre) return html(res, 200, guide, { 'content-security-policy': CSP_GUIDE_CADRE });
      return html(res, 200, injecterRetour(guide.toString('utf8'), build), { 'content-security-policy': CSP_GUIDE });
    }
    if (sorte === 'b' && action === '/objet' && build.upgrade && m === 'POST') {
      if (!upgrade.demanderObjet(id, formulaire(await lireCorps(req, OBJET_MAX)))) return envoyer(res, 400, '', 'text/plain');
      return rediriger(res, `/admin/poe/b/${id}/upgrade?vue=objet`);
    }
    if (sorte === 'b' && action === '/mieux' && build.upgrade && m === 'POST') {
      const { place } = formulaire(await lireCorps(req, 4096));
      if (!upgrade.demanderMieux(id, place)) return envoyer(res, 400, '', 'text/plain');
      return rediriger(res, `/admin/poe/b/${id}/upgrade?vue=mieux&piece=${place}`);
    }
    // Son perso relu seul : 202 si une lecture part, 204 s'il est assez frais.
    if (sorte === 'b' && action === '/lecture' && build.upgrade && m === 'POST') return envoyer(res, upgrade.demanderLecture(id) ? 202 : 204);
    if (sorte === 'b' && action?.startsWith('/upgrade') && build.upgrade) {
      if (action === '/upgrade' && m === 'POST') {
        upgrade.demander(id, formulaire(await lireCorps(req, 4096)));
        return rediriger(res, `/admin/poe/b/${id}/upgrade`);
      }
      if (action === '/upgrade/geste' && m === 'POST') {
        const f = formulaire(await lireCorps(req, 64 * 1024));
        const coches = f.geste === 'atlas' ? points.geste(espace.atlas, f) : null;
        const compte = !coches && upgrade.geste(id, f);
        // Un geste fait depuis « Mes builds » (sa monnaie) laisse sur « Mes builds ».
        const ici = ouVa(new URL(url.searchParams.get('ici') || '/', 'http://x')) || ouVa(new URL(`/admin/poe/b/${id}/upgrade`, 'http://x'));
        return json(res, 200, vueDe(ici, coches ? { coches } : compte && f.geste !== 'bourse' ? { dernier: f.pas } : {}));
      }
      // La page d'avant le 27/12 au soir, restée ouverte : 401 la fait se recharger.
      return envoyer(res, 401);
    }
    if (sorte === 'b' && action === '/demande' && m === 'POST') {
      const f = formulaire(await lireCorps(req, 64 * 1024));
      const texte = String(f.texte || '').trim().slice(0, TEXTE_MAX);
      if (!texte) return rediriger(res, `/admin/poe/b/${id}`);
      const t = maintenant();
      // Un double appui ne doit pas lancer deux fois le travail chez Atlas.
      const doublon = demandes.some((d) => d.build === id && d.texte === texte && t - new Date(d.demandee_le) < DOUBLON_MS);
      if (!doublon) {
        demandes.push({
          id: `d-${t.getTime().toString(36)}-${crypto.randomBytes(3).toString('hex')}`,
          build: id, ...deEcran(f.ecran), texte, demandee_le: t.toISOString(), transmise_le: null, faite_le: null, reponse: null,
        });
        sauverDemandes();
      }
      return rediriger(res, `/admin/poe/b/${id}`);
    }
    if (m === 'GET') return html(res, 404, pageErreur('Cette page n’existe pas pour ce build.', `/admin/poe/b/${id}`, 'Retour au build'));
    return html(res, 405, pageErreur('Méthode refusée.', '/admin/poe', 'Retour aux builds'));
  }

  return { api, pages };
}

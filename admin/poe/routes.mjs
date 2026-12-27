// Espace Path of Exile 2, servi sur /admin/poe derrière la session de l'admin.
//
// Ce dépôt est public : aucun build n'y vit. Tout le contenu est envoyé par Jarvis
// (scripts/poe2-publier.py) avec le jeton de synchro et rangé sur le volume :
//   poe/espace.json       : persos, builds, codes Path of Building, nouveautés
//   poe/guides/<id>.html  : le guide autonome d'un build, à une adresse stable (/admin/poe/g/<id>)
//   poe/upgrade.json      : « Comment upgrade ? », voir upgrade/etat.mjs
//   poe/demandes.json     : ce que Nicolas demande ici ; Jarvis le relève, le confie à Atlas et l'acquitte
//
// Jarvis sert ces mêmes écrans dans sa fenêtre sur le Mac (`fenetre: true`), avec son propre volume. Les demandes
// des deux côtés se rejoignent par POST /admin/api/poe/demandes.

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { ETATS, pageAccueil, pageBuild, pageUpgrade, rendreUpgrade, injecterRetour } from './vues.mjs';
import { creerEtat } from './upgrade/etat.mjs';

const ID = /^[a-z0-9][a-z0-9-]{0,60}$/;
const ESPACE_MAX = 4 * 1024 * 1024;
const GUIDE_MAX = 8 * 1024 * 1024;
const DEMANDE = /^d-[a-z0-9]{1,16}-[a-f0-9]{6}$/;
const TEXTE_MAX = 5000;
const DOUBLON_MS = 60 * 1000;
const POLICES = new URL('./polices/', import.meta.url);

// Un guide porte ses scripts et ses images en ligne, et calcule dans un Worker en blob.
// Il ne peut ni appeler le réseau ni poster de formulaire : il partage l'origine de l'admin.
const CSP_GUIDE =
  "default-src 'none'; script-src 'unsafe-inline' blob:; worker-src blob:; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; connect-src 'none'; form-action 'none'; frame-ancestors 'none'; base-uri 'none'";
const cspPage = (nonce, plus = '') =>
  `default-src 'none'; ${plus}img-src data:; script-src 'nonce-${nonce}'; style-src 'unsafe-inline'; font-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'`;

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
    vus.add(b.id);
    if (!Object.hasOwn(ETATS, b.etat)) return `build « ${b.id} » : état inconnu`;
    if (b.perso && !persos.has(b.perso)) return `build « ${b.id} » : perso inconnu`;
  }
  return null;
}

export function creerPoe({ dossier, maintenant, fenetre, lireCorps, formulaire, html, json, envoyer, rediriger, pageErreur }) {
  const racine = path.join(dossier, 'poe');
  const dossierGuides = path.join(racine, 'guides');
  const fichierEspace = path.join(racine, 'espace.json');
  const fichierDemandes = path.join(racine, 'demandes.json');
  fs.mkdirSync(dossierGuides, { recursive: true });

  const vide = { maj: null, patch: null, persos: [], builds: [], nouveautes: [] };
  let espace = JSON.parse(lire(fichierEspace) || 'null') || vide;
  let demandes = JSON.parse(lire(fichierDemandes) || '[]');
  const sauverDemandes = () => ecrire(fichierDemandes, JSON.stringify(demandes, null, 1));

  const fichierUpgrade = path.join(racine, 'upgrade.json');
  const upgrade = creerEtat({
    lire: () => JSON.parse(lire(fichierUpgrade) || 'null'),
    sauver: (etats) => ecrire(fichierUpgrade, JSON.stringify(etats)),
    maintenant,
  });
  const etatUpgrade = (build) => upgrade.pour(build, espace.monnaies);
  const vueUpgrade = (build) => {
    const s = etatUpgrade(build);
    const vue = { ...rendreUpgrade(s), attend: Boolean(s.demande), resultat: s.resultat_id };
    return { ...vue, cle: empreinte(JSON.stringify(vue)).slice(0, 16) };
  };

  const guideDe = (id) => path.join(dossierGuides, `${id}.html`);
  const guides = () => fs.readdirSync(dossierGuides).filter((f) => f.endsWith('.html')).map((f) => f.slice(0, -5));

  // Une demande faite de l'autre côté arrive ici, une demande connue avance ; rien ne recule ni ne se perd.
  function rejoindre(recues) {
    let n = 0;
    for (const r of recues) {
      if (!DEMANDE.test(r.id || '') || !ID.test(r.build || '') || !r.texte || Number.isNaN(Date.parse(r.demandee_le))) continue;
      let d = demandes.find((x) => x.id === r.id);
      if (!d) {
        d = { id: r.id, build: r.build, texte: String(r.texte).slice(0, TEXTE_MAX), demandee_le: r.demandee_le, transmise_le: null, faite_le: null, reponse: null };
        demandes.push(d);
        n++;
      }
      for (const k of ['transmise_le', 'faite_le', 'reponse']) if (!d[k] && r[k]) { d[k] = String(r[k]).slice(0, TEXTE_MAX); n++; }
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
        guides: Object.fromEntries(guides().map((id) => [id, empreinte(lire(guideDe(id)))])),
        demandes,
      });
    }
    if (p === '/admin/api/poe/espace' && m === 'PUT') {
      const octets = await lireCorps(req, ESPACE_MAX);
      const recu = JSON.parse(octets.toString('utf8'));
      const defaut = defautEspace(recu);
      if (defaut) return json(res, 400, { erreur: defaut });
      const absent = recu.builds.find((b) => b.guide && !fs.existsSync(guideDe(b.id)));
      if (absent) return json(res, 409, { erreur: `le guide de « ${absent.id} » n'est pas encore arrivé` });
      ecrire(fichierEspace, octets);
      espace = recu;
      const cites = new Set(recu.builds.filter((b) => b.guide).map((b) => b.id));
      for (const id of guides()) if (!cites.has(id)) fs.rmSync(guideDe(id));
      return json(res, 200, { ok: true, builds: recu.builds.length });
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
      const corps = JSON.parse((await lireCorps(req)).toString('utf8'));
      if (mu[1] === 'prendre') return json(res, 200, { demande: upgrade.prendre(corps) });
      if (mu[1] === 'avancement') return json(res, upgrade.avancer(corps) ? 200 : 409, {});
      let connue;
      try {
        connue = upgrade.rendre(corps, (etat) => {
          const s = { ...etat, build: { id: 'essai', nom: '' }, icones: {}, maintenant: maintenant() };
          rendreUpgrade(s);
          pageBuild({ espace, build: { id: 'essai', etat: 'joue' }, demandes: [], maintenant: maintenant(), upgrade: s });
        });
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
    const montrer = (vue, donnees, csp = '') => {
      const nonce = crypto.randomBytes(16).toString('base64');
      return html(res, 200, vue({ espace, demandes, fenetre, maintenant: maintenant(), nonce, ...donnees }), { 'content-security-policy': cspPage(nonce, csp) });
    };
    if (p === '/admin/poe' && m === 'GET') return montrer(pageAccueil, { perso: url.searchParams.get('perso') || '' });

    const mf = /^\/admin\/poe\/police\/([a-z0-9-]+\.woff2)$/.exec(p);
    if (mf && m === 'GET') {
      const police = lire(new URL(mf[1], POLICES));
      if (!police) return envoyer(res, 404, '', 'text/plain');
      return envoyer(res, 200, police, 'font/woff2', { 'cache-control': 'private, max-age=31536000, immutable' });
    }

    const mb = /^\/admin\/poe\/(b|g)\/([^/]+)(\/demande|\/upgrade(?:\/etat|\/fait)?)?$/.exec(p);
    const build = mb && espace.builds.find((b) => b.id === mb[2]);
    if (!build) return html(res, 404, pageErreur('Ce build n’est pas dans la liste.', '/admin/poe', 'Retour aux builds'));
    const [, sorte, id, action] = mb;

    if (sorte === 'g' && !action && m === 'GET') {
      const guide = build.guide && lire(guideDe(id));
      if (!guide) return html(res, 404, pageErreur('Ce build n’a pas de guide.', `/admin/poe/b/${id}`, 'Retour au build'));
      return html(res, 200, injecterRetour(guide.toString('utf8'), build), { 'content-security-policy': CSP_GUIDE });
    }
    if (sorte === 'b' && !action && m === 'GET') return montrer(pageBuild, { build, message: url.searchParams.get('ok') || '', upgrade: build.upgrade ? etatUpgrade(build) : null });
    if (sorte === 'b' && action?.startsWith('/upgrade') && build.upgrade) {
      if (action === '/upgrade' && m === 'GET') return montrer(pageUpgrade, { build, vue: vueUpgrade(build) }, "connect-src 'self'; ");
      if (action === '/upgrade' && m === 'POST') {
        upgrade.demander(id, formulaire(await lireCorps(req, 4096)));
        return rediriger(res, `/admin/poe/b/${id}/upgrade`);
      }
      if (action === '/upgrade/etat' && m === 'GET') {
        const vue = vueUpgrade(build);
        return vue.cle === url.searchParams.get('cle') ? envoyer(res, 204) : json(res, 200, vue);
      }
      if (action === '/upgrade/fait' && m === 'POST') {
        upgrade.cocher(id, formulaire(await lireCorps(req, 4096)));
        return json(res, 200, vueUpgrade(build));
      }
    }
    if (sorte === 'b' && action === '/demande' && m === 'POST') {
      const texte = String(formulaire(await lireCorps(req, 64 * 1024)).texte || '').trim().slice(0, TEXTE_MAX);
      if (!texte) return rediriger(res, `/admin/poe/b/${id}?ok=vide#demande`);
      const t = maintenant();
      // Un double appui ne doit pas lancer deux fois le travail chez Atlas.
      const doublon = demandes.some((d) => d.build === id && d.texte === texte && t - new Date(d.demandee_le) < DOUBLON_MS);
      if (!doublon) {
        demandes.push({
          id: `d-${t.getTime().toString(36)}-${crypto.randomBytes(3).toString('hex')}`,
          build: id, texte, demandee_le: t.toISOString(), transmise_le: null, faite_le: null, reponse: null,
        });
        sauverDemandes();
      }
      return rediriger(res, `/admin/poe/b/${id}?ok=demande#demande`);
    }
    return html(res, 405, pageErreur('Méthode refusée.', '/admin/poe', 'Retour aux builds'));
  }

  return { api, pages };
}

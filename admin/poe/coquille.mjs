// La fenêtre : le perso et la bourse en haut, les questions, puis l'écran. Et le script, qui ne fabrique rien :
// il échange l'écran que le serveur a rendu, sans recharger la page.

import crypto from 'node:crypto';
import fs from 'node:fs';
import { AUCUNE, lier, siennes } from './bulles.mjs';
import { e, quand, typo, vers } from './commun.mjs';
import { farming, guide, mesBuilds, reponses, resumeBuilds, titreBuilds } from './builds.mjs';
import { LE, QUESTIONS, pageQuestion, question } from './demander.mjs';
import { PIECES } from './upgrade/etat.mjs';
import { bourse, contexte, corps, gauche, resume, titre } from './upgrade/ecran.mjs';
import { montre, objet, resumeObjet, titreObjet } from './upgrade/objet.mjs';
import { mieux, titreMieux } from './upgrade/mieux.mjs';
import { farmer, meurs, resumeFarmer } from './upgrade/farmer-meurs.mjs';

const fichiers = (...l) => l.map((f) => fs.readFileSync(new URL(f, import.meta.url), 'utf8')).join('\n');
const STYLE = fichiers('./outil.css', './bulles/bulles.css');
const SCRIPT = fichiers('./bulles/bulles.js', './coquille.client.js');
// Une page restée ouverte pendant une mise en ligne se recharge au lieu de mélanger deux versions.
export const VERSION = crypto.createHash('sha256').update(STYLE + SCRIPT).digest('hex').slice(0, 12);

const ICONES = {
  acheter: '<path d="M4 7h14l-1.5 9h-11z"/><path d="M8 7a3 3 0 0 1 6 0"/>', farmer: '<path d="M4 6l5-2 4 2 5-2v12l-5 2-4-2-5 2z"/><path d="M9 4v12M13 6v12"/>',
  meurs: '<path d="M11 3a7 7 0 0 0-4 12.700V18h8v-2.300A7 7 0 0 0 11 3z"/><path d="M8.500 10v1.200M13.500 10v1.200M11 13.500v1"/>', objet: '<path d="M11 4v14M4 11h14"/>',
  crafter: '<path d="M5 17l7-7"/><path d="M10 6l3-3 6 6-3 3z"/>', creer: '<path d="M11 3l2 5.500 5.500 2-5.500 2-2 5.500-2-5.500-5.500-2 5.500-2z"/>', builds: '<path d="M4 6h14M4 11h14M4 16h14"/>',
  farming: '<path d="M11 6c-2-1.500-4.500-2-7-2v12c2.500 0 5 .5 7 2 2-1.500 4.500-2 7-2V4c-2.500 0-5 .5-7 2z"/><path d="M11 6v12"/>',
};
const COURTS = { objet: 'Objet', creer: 'Créer', meurs: 'Meurs', farming: 'Guide' };

const REPONSES = { farmer, meurs, objet, mieux };
const chezLesBuilds = (c) => ['builds', 'guide'].includes(c.vue.ecran);

function barre(c) {
  if (!c.build.id) return '';
  const actif = c.vue.question ? c.vue.question.ecran.replace(/-.*/, '') : chezLesBuilds(c) ? 'builds' : c.vue.piece ? 'acheter' : c.vue.ecran === 'farming' || Object.hasOwn(REPONSES, c.vue.ecran) ? c.vue.ecran : 'acheter';
  const une = (cle, long, dessous, href, plus = '') => `<a href="${e(href)}" ${plus} class="${actif === cle ? 'actif' : ''}"${actif === cle ? ' aria-current="page"' : ''} aria-label="${long}"><svg viewBox="0 0 22 22" width="22" height="22" aria-hidden="true">${ICONES[cle]}</svg><b class="long">${long}</b><b class="court" aria-hidden="true">${COURTS[cle] || long.replace('Mes builds', 'Builds')}</b><small>${dessous}</small>${cle === 'builds' && reponses(c.demandes, c.maintenant).length ? '<i class="pastille"></i>' : ''}</a>`;
  const f = c.espace.farming;
  return `<nav class="qs" aria-label="Que faire">${une('acheter', 'Acheter', resume(c), c.adresse, 'data-vue')}${une('farmer', 'Farmer', resumeFarmer(c), `${c.adresse}?vue=farmer`, 'data-vue')}${f ? une('farming', e(f.titre), e(f.resume), '/admin/poe/farming', 'data-vue') : ''}${une('meurs', 'Je meurs', 'Où ça coince ?', `${c.adresse}?vue=meurs`, 'data-vue')}${une('objet', 'Objet trouvé', resumeObjet(c), `${c.adresse}?vue=objet`, 'data-vue')}${Object.entries(QUESTIONS).map(([k, q]) => une(k, q.titre, 'Demande à Atlas', `${c.adresse}?question=${k}`, 'data-vue')).join('')}${une('builds', 'Mes builds', resumeBuilds(c), '/admin/poe/builds', 'data-vue')}</nav>`;
}

function haut(c) {
  const persos = c.espace.persos.map((p) => {
    const ici = p.id === (c.vue.perso || c.build.perso);
    const joue = p.id === c.build.perso ? c.build : c.espace.builds.find((b) => b.perso === p.id && b.upgrade);
    const niveau = (p.id === c.build.perso && c.r?.perso.niveau) || p.niveau;
    const dit = `<b>${e(p.nom)}</b><small>niveau ${e(niveau)}</small>`;
    return joue ? vers(`/admin/poe/b/${joue.id}/upgrade`, dit, ici ? 'actif' : '') : vers(`/admin/poe/builds?perso=${encodeURIComponent(p.id)}`, dit, ici ? 'actif' : '');
  }).join('');
  const lu = c.r ? [quand(c.r.lu_le, c.maintenant), quand(c.r.prix_le, c.maintenant)] : null;
  const geste = c.demande ? '' : '<button type="button" class="lien" data-relire>Relire</button>';
  return `<header class="A-h"><div class="persos">${persos}</div>${lu ? `<p class="lu"><em>${c.lecture.enCours ? 'Je relis ton perso, lu' : 'Lu'} ${lu[0]}${lu[1] === lu[0] ? '' : `<span>, prix ${lu[1].replace(/^à /, 'de ')}</span>`}</em>${geste}</p>` : ''}${c.r || c.erreur ? bourse(c) : ''}</header>`;
}

// Tout ce qui change quand l'écran change. `cle` : rien de neuf, rien à renvoyer.
export function rendre(s) {
  const c = contexte(s);
  const q = c.vue.question;
  const plein = { builds: mesBuilds, guide, farming }[c.vue.ecran];
  const bulles = s.bulles || AUCUNE;
  const { html, fiches } = lier(typo(`<div class="A e-${q ? 'question' : c.vue.ecran}${c.r ? '' : ' e-jamais'}">${haut(c)}${barre(c)}${plein ? plein(c) : `<div class="A-corps">${gauche(c)}<main class="A-d" tabindex="-1">${q ? pageQuestion(c, q) : (REPONSES[c.vue.ecran] || corps)(c)}</main></div>`}</div>`), bulles, siennes(c, bulles));
  return { html, titre: q ? q.titre : plein ? titreBuilds(c) : c.vue.ecran === 'objet' ? titreObjet(c) : c.vue.ecran === 'mieux' ? titreMieux(c) : titre(c), attend: c.objet.demande && !c.objet.demande.muet ? 1000 : (c.mieux.demande && !c.mieux.demande.muet) || c.lecture.enCours ? 2000 : c.demande ? 3000 : 0, resultat: c.resultat_id, adresse: c.adresse, relance: c.relance || '', version: VERSION, bulles: bulles.cle, fiches };
}

// La clé demandée si le résultat y répond, sinon la première qui a une réponse.
const parmi = (reponses, cle) => { const l = Object.keys(reponses || {}).filter((k) => reponses[k]); return l.includes(cle) ? cle : l[0] || null; };
// L'écran que l'adresse demande : ?piece=corps, ?achat=<id>, ?vue=talents, ?vue=farmer&but=or, ?vue=meurs&cause=mana, ?vue=objet&piece=corps, ?vue=mieux&piece=corps, ?question=crafter
export function lireVue(params, { resultat, objet: trouve }) {
  const q = question(params.get('question'), params.get('piece'));
  if (q) return { ecran: 'question', question: q };
  // ?question=farmer : l'adresse d'avant, dans une page restée ouverte.
  const vue = params.get('vue') || params.get('question');
  if (vue === 'farmer') return { ecran: vue, but: parmi(resultat?.farm, params.get('but')) };
  if (vue === 'meurs') return { ecran: vue, cause: parmi(resultat?.meurs, params.get('cause')) };
  // Le verdict montre la pièce qu'il remplacerait, même si une autre était ouverte.
  if (['objet', 'comparer'].includes(vue)) {
    const piece = Object.hasOwn(LE, params.get('piece') || '') ? params.get('piece') : null;
    const vu = params.get('vu');
    return { ecran: 'objet', piece, vu, place: montre(trouve, vu) ? trouve.resultat.place : piece };
  }
  if (vue === 'mieux') {
    const place = params.get('piece') || '';
    if (Object.hasOwn(PIECES, place) && resultat?.pieces?.[place]) return { ecran: vue, piece: place, place };
  }
  const achat = params.get('achat');
  if (achat) {
    const x = resultat?.etapes.find((y) => (y.id || `e${y.rang}`) === achat);
    return x ? { ecran: 'piece', achat, place: x.place || null } : { ecran: 'acheter' };
  }
  const place = params.get('piece');
  if (place && (resultat?.pieces || resultat?.etapes.some((y) => y.place === place)) && /^[a-z0-9]{2,20}$/.test(place)) return { ecran: 'piece', place };
  return { ecran: vue === 'talents' ? 'talents' : 'acheter' };
}

export const page = (vue, nonce) => `<!doctype html><html lang="fr"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="robots" content="noindex,nofollow"><meta name="theme-color" content="#1a1c1f">
<meta name="apple-mobile-web-app-title" content="Builds PoE2">
<title>${e(vue.titre)}</title><style>${STYLE}</style></head><body><div class="ecran" id="ecran" data-adresse="${e(vue.adresse)}" data-cle="${vue.cle}" data-attend="${vue.attend}" data-resultat="${e(vue.resultat)}" data-relance="${vue.relance}" data-version="${vue.version}" data-bulles="${vue.bulles}">${vue.html}</div><script type="application/json" id="fiches">${JSON.stringify(vue.fiches).replace(/</g, '\\u003c')}</script><script nonce="${nonce}">${SCRIPT}</script></body></html>`;

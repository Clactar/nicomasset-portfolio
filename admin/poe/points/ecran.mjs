// « Tes points » en haut d'« À faire », et l'onglet « Points » : les talents du perso (le dernier calcul) et l'arbre d'Atlas
// (`espace.atlas`, joint à ce qu'il a coché par etat.mjs). Une image absente ne s'affiche pas ; un compte inconnu ne s'écrit pas.

import { e, gains, img, mot, nb, pl, quand, sur, vers } from '../commun.mjs';
import { demander } from '../demander.mjs';
import { regrouper } from '../upgrade/etat.mjs';
import { acheter, bandePiece, bouton, poste } from '../upgrade/ecran.mjs';

const SUIVANTS = 5;
const cleTalent = (t) => (t?.id ? `t:${t.id}` : '');
const somme = (l) => l.reduce((n, t) => n + t.points, 0);
const effet = (t) => String(t.effet || '').replace(/ \/ /g, ', ');
const fait = (oui) => poste('fait', 'talents', { fait: oui ? '1' : '0' });
const coche = (plus) => `data-geste="${e(new URLSearchParams({ geste: 'atlas', ...plus }).toString())}"`;
const COCHE = '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2 6.5 5 9.5 10 3" fill="none" stroke="currentColor" stroke-width="2.4"/></svg>';

const versAtlas = (c, a, n) => `${c.adresse}?vue=atlas&arbre=${encodeURIComponent(a.id)}${n ? `&noeud=${encodeURIComponent(n.id)}` : ''}`;
const versPassif = (c) => `${c.adresse}?vue=talents`;
// L'arbre à montrer d'abord : celui où il a un point libre, sinon le premier qui n'est pas fini.
export const arbreDuJour = (atlas) => atlas.arbres.find((a) => a.libres > 0 && a.suivant) || atlas.arbres.find((a) => a.suivant) || atlas.arbres[0];

// ---------- l'image autour d'un talent
const place = (n) => `left:${Number(n.x) || 0}%;top:${Number(n.y) || 0}%;width:${2 * (Number(n.r) || 1)}%`;
const ZOOM = 2.6;
const borner = (v, taille) => (taille <= 100 ? (100 - taille) / 2 : Math.min(0, Math.max(100 - taille, v)));
// Sans gros plan d'Atlas, la même chose dans l'image de l'arbre entier : agrandie, le talent entouré au milieu.
function loupe(a, n) {
  if (!a.image || !a.l || !a.h) return '';
  const [l, h] = [ZOOM * 100, ZOOM * 100 * (a.h / a.l) * (900 / 560)];
  return `<div class="loupe" role="img" aria-label="${e(n.nom)}, entouré dans l’arbre"><div style="width:${l}%;left:${borner(50 - (n.x * l) / 100, l).toFixed(2)}%;top:${borner(50 - (n.y * h) / 100, h).toFixed(2)}%">${img(a.image)}<i class="n vise" style="${place(n)}"></i></div></div>`;
}
const planche = (a, n) => { const x = n.carte ? img(n.carte, `${n.nom}, entouré dans l’arbre`) : loupe(a, n); return x && `<div class="planche">${x}</div>`; };
// L'image mène à l'arbre, comme le bouton d'à côté : au clavier, le bouton suffit.
const vueDe = (href, image) => image && vers(href, image, 'vue-pt', 'aria-hidden="true" tabindex="-1"');
export const carteTalent = (t) => (t.carte ? `<div class="planche">${img(t.carte, `${t.nom || t.titre}, entouré dans l’arbre`)}</div>` : '');

// ---------- en haut d'« À faire » : où mettre ses points, sans cliquer
function toast(c) {
  const k = c.coches;
  if (c.dernier === 'talents') return `<div class="toast" role="status"><p class="ok">C’est placé.</p>${bouton('Annuler', 'texte', fait(false))}</div>`;
  if (!k?.ids.length) return '';
  const dit = k.ids.length > 1 ? `${k.ids.length} talents ${k.pris ? 'cochés' : 'décochés'}.` : k.pris ? 'C’est placé.' : 'Décoché.';
  return `<div class="toast" role="status"><p class="ok">${dit}</p>${bouton('Annuler', 'texte', coche({ noeuds: k.ids.join(' '), pris: k.pris ? '0' : '1' }))}</div>`;
}
function passif(c) {
  if (!c.r) return null;
  if (!c.pointLibre) {
    const t = c.r.talents.find((x) => x.quand !== 'maintenant');
    return t ? { ligne: vers(versPassif(c), `<span>Prochain point, ${e(t.quand)}</span><b>${e(t.nom)}</b>${c.vieux ? `<small>perso lu ${quand(c.r.lu_le, c.maintenant)}</small>` : ''}`, 'npoint', sur(cleTalent(t))) } : null;
  }
  const [t, ...suite] = c.points;
  const n = somme(c.points);
  const age = c.demande || c.erreur || c.vieux ? `<small>D’après ton perso lu ${quand(c.r.lu_le, c.maintenant)}.</small>` : '';
  return { carte: `<article class="pt"><header><h3>Passif</h3><span>${pl(n, 'point à placer', 'points à placer')}</span></header>${vueDe(versPassif(c), carteTalent(t))}
<div class="dit"><p class="nom">${mot(cleTalent(t), e(t.nom))}${t.points > 1 ? `, ${t.points} fois` : ''}</p><p class="effet">${e(effet(t))}</p>${t.chemin ? `<p>${e(t.chemin)}</p>` : ''}${t.retirer ? `<p>À la place de ${e(t.retirer)}.</p>` : ''}${suite.length ? `<p>Ensuite : ${suite.map((x) => mot(cleTalent(x), e(x.nom))).join(', ')}.</p>` : ''}${age}</div>
<div class="actes">${bouton(n > 1 ? `Les ${n} sont placés` : 'C’est placé', 'plein', fait(true))}${vers(versPassif(c), suite.length ? 'Voir chaque point' : 'Les suivants', 'second')}</div></article>` };
}
// Ni lecture d'Atlas, ni case cochée : on part du premier point, et il l'a peut-être depuis longtemps.
const rienDit = (c, a) => !c.atlas.lu && !a.noeuds.some((n) => n.pris);
function atlas(c) {
  const a = c.atlas && arbreDuJour(c.atlas);
  const n = a?.suivant;
  if (!n) return null;
  const nom = a.id === 'tronc' ? '' : `, arbre ${e(a.nom)}`;
  if (a.libres === 0) return { ligne: vers(versAtlas(c, a), `<span>Prochain point d’Atlas${nom}</span><b>${e(n.nom)}</b>`, 'npoint') };
  const ailleurs = c.atlas.arbres.filter((x) => x !== a && x.libres > 0 && x.suivant);
  return { carte: `<article class="pt"><header><h3>Atlas${nom}</h3><span>${a.libres ? pl(a.libres, 'point à placer', 'points à placer') : 'Ton prochain point d’Atlas'}</span></header>${vueDe(versAtlas(c, a), planche(a, n))}
<div class="dit"><p class="nom">${e(n.nom)}</p>${effets(n)}${n.quand ? `<p>${e(n.quand)}</p>` : ''}${rienDit(c, a) ? '<p>Tu l’as déjà ? Ouvre l’arbre, touche ton dernier talent pris, puis « J’en suis là ».</p>' : ''}${ailleurs.length ? `<p>Il t’en reste aussi dans ${ailleurs.map((x) => vers(versAtlas(c, x), e(x.nom), 'lien')).join(', ')}.</p>` : ''}</div>
<div class="actes">${bouton('C’est placé', 'plein', coche({ noeuds: n.id, pris: '1' }))}${vers(versAtlas(c, a), 'Voir l’arbre', 'second')}</div></article>` };
}
export function tesPoints(c) {
  const l = [passif(c), atlas(c)].filter(Boolean);
  const cartes = l.map((x) => x.carte).filter(Boolean);
  const lignes = l.map((x) => x.ligne).filter(Boolean);
  return `${toast(c)}${l.length ? `<section class="tespoints" aria-label="Tes points">${cartes.length ? `<div class="pts${cartes.length > 1 ? '' : ' seul'}">${cartes.join('')}</div>` : ''}${lignes.join('')}</section>` : ''}`;
}
export const atlasAPlacer = (c) => (c.atlas?.arbres || []).reduce((n, a) => n + (a.libres > 0 && a.suivant ? a.libres : 0), 0);
export function resumePoints(c) {
  const p = c.pointLibre ? somme(c.points) : 0;
  const a = atlasAPlacer(c);
  return p && a ? `${p} passif, ${a} Atlas` : p || a ? pl(p + a, 'point à placer', 'points à placer') : c.atlas ? 'Passif et Atlas' : 'Tes talents';
}

// ---------- l'onglet « Points »
const selecteur = (c) => (c.atlas ? `<nav class="verbes" aria-label="Quel arbre">${[['talents', 'Passif', versPassif(c)], ['atlas', 'Atlas', versAtlas(c, arbreDuJour(c.atlas))]].map(([k, t, ou]) => vers(ou, t, c.vue.ecran === k ? 'actif' : '', c.vue.ecran === k ? 'aria-current="page"' : '')).join('')}</nav>` : '');
const titrePoints = (c, titre, plus = '') => `<header class="A-tete"><h2>${titre}</h2>${selecteur(c)}${plus}</header>`;

export function talents(c) {
  if (!c.r) return `${titrePoints(c, 'Tes points')}${acheter(c)}`;
  const place = c.points.length && !c.pointLibre;
  const n = somme(c.points);
  const seul = c.pointLibre && c.points.length === 1;
  const place1 = bouton('C’est placé', 'plein', fait(true));
  // Le gain d'un seul point libre se lit sous lui ; celui de plusieurs, sous la liste.
  const gain = (t) => [t.gain || (seul && t === c.points[0] && c.r.gain_talents) || []].flat().map((g) => (/^[+−-]/.test(g) ? gains([g]) : `<small>${e(g)}</small>`)).join('');
  const ligne = (t, classe, dit) => `<li class="${[classe, t.carte ? 'illustre' : ''].filter(Boolean).join(' ')}"><em>${dit}</em><div><b>${mot(cleTalent(t), e(t.nom))}${t.points > 1 ? `, ${t.points} fois` : ''}</b><span${sur(cleTalent(t))}>${e(effet(t))}</span>${t.chemin ? `<small>${e(t.chemin)}</small>` : ''}${t.retirer ? `<small>À la place de ${e(t.retirer)}</small>` : ''}${gain(t)}${t.or ? `<small>${nb(t.or)} d’or</small>` : ''}${seul && t === c.points[0] ? place1 : ''}</div>${carteTalent(t)}</li>`;
  const apres = regrouper(c.r.talents.filter((t) => t.quand !== 'maintenant'));
  const gratuits = c.r.rappels || [];
  const ascendance = c.r.perso.ascendance_libre && c.r.farm?.ascendance ? `${c.adresse}?vue=farmer&but=ascendance` : '';
  return `${titrePoints(c, c.pointLibre ? (n > 1 ? 'Place tes points' : 'Place ton point') : 'Tes prochains points')}${bandePiece(c)}
<p class="gros-p">${c.pointLibre ? `Tu as ${pl(n, 'point libre', 'points libres')}. ${n > 1 ? 'Prends-les dans cet ordre.' : ''}` : place ? 'C’est placé. Voici la suite.' : apres.length ? 'Tu n’as aucun point libre. Prends-les dans cet ordre.' : 'Tu n’as aucun point libre, et rien à prévoir pour l’instant.'}</p>
<ol class="talents">${c.points.map((t) => ligne(t, place ? 'pris' : 'un', place ? 'placé' : 'maintenant')).join('')}${apres.map((t, i) => ligne(t, i || c.points.length ? '' : 'un', e(t.quand))).join('')}</ol>
${c.pointLibre ? (seul ? '' : `${gains(c.r.gain_talents)}<div class="actes">${place1}</div>`) : place ? `<div class="actes">${bouton('Annuler', 'texte', fait(false))}</div>` : ''}
${gratuits.length ? `<section class="A-prochain sans-img"><div class="A-dire"><h2>Gratuit, et pas encore pris</h2>${gratuits.map((x) => `<p>${e(x)}</p>`).join('')}</div><div class="A-prix"><span class="prix grand">gratuit</span></div>${ascendance ? `<div class="actes">${vers(ascendance, 'Où prendre ces points', 'plein')}</div>` : ''}</section>` : ''}${demander(c, 'talents')}`;
}

// Ce que le jeu écrit sur un talent ; s'il laisse choisir, l'option conseillée d'abord.
const lignes = (l) => (l || []).map((t) => e(t)).join('<br>');
function effets(n, tout = false) {
  const option = (o, classe, dit) => `<li class="${classe}"><small>${dit}</small>${o.effets?.length ? lignes(o.effets) : e(o.nom)}</li>`;
  const choix = n.choix ? `<ul class="options">${option(n.choix, 'bonne', 'Choisis')}${tout ? (n.autres || []).map((o) => option(o, '', 'Ou')).join('') : ''}</ul>` : '';
  return `${n.effets?.length ? `<p class="effet">${lignes(n.effets)}</p>` : ''}${choix}`;
}
function toile(c, a, vise) {
  const un = (n) => {
    const etat = n.pris ? 'pris' : n === a.suivant ? 'le suivant' : n.ordre ? `point ${n.ordre}` : 'pas dans l’ordre conseillé';
    const classe = ['n', n.pris ? 'pris' : '', n === a.suivant ? 'suivant' : '', n === vise ? 'vise' : ''].filter(Boolean).join(' ');
    return `<a class="${classe}" href="${e(versAtlas(c, a, n))}" data-vue data-garde style="${place(n)}" aria-label="${e(n.nom)}, ${etat}" title="${e(n.nom)}"${n === vise ? ' aria-current="true"' : ''}>${n.pris ? COCHE : ''}</a>`;
  };
  return a.image ? `<div class="toile" data-arbre="${e(a.id)}" role="group" aria-label="Arbre ${e(a.nom)}"><div>${img(a.image).replace('<img', `<img width="${Number(a.l) || 1}" height="${Number(a.h) || 1}"`)}${a.noeuds.map(un).join('')}</div></div>` : '';
}
function fiche(c, a, n) {
  const avant = n.ordre ? a.restent.filter((x) => x.ordre < n.ordre).length : 0;
  const pris = bouton('Je ne l’ai pas', 'second', coche({ noeuds: n.id, pris: '0' }));
  const libre = `${bouton('Je l’ai', 'plein', coche({ noeuds: n.id, pris: '1' }))}${avant ? bouton('J’en suis là', 'second', `${coche({ jusqu: n.id })} aria-describedby="jusque"`) : ''}`;
  const etat = n.pris ? 'Tu l’as' : n === a.suivant ? 'Ton prochain point' : n.ordre ? `Point ${n.ordre} sur ${a.noeuds.filter((x) => x.ordre).length}` : 'Pas dans l’ordre conseillé';
  return `<section class="pt fichea" aria-label="${e(n.nom)}"><header><h3 class="nom">${e(n.nom)}</h3><span class="${n.pris ? 'ok' : ''}">${etat}</span></header>${n === a.suivant ? planche(a, n) : ''}
<div class="dit">${effets(n, true)}${n.pourquoi ? `<p>${e(n.pourquoi)}</p>` : ''}${n.quand && !n.pris ? `<p>${e(n.quand)}</p>` : ''}</div><div class="actes">${n.pris ? pris : libre}</div>${!n.pris && avant ? `<p class="aide" id="jusque">« J’en suis là » coche aussi ${avant > 1 ? `les ${avant} talents d’avant` : 'le talent d’avant'}.</p>` : ''}</section>`;
}
export function pageAtlas(c) {
  const a = c.atlas.arbres.find((x) => x.id === c.vue.arbre) || arbreDuJour(c.atlas);
  const n = a.noeuds.find((x) => x.id === c.vue.noeud) || a.suivant;
  const suite = a.restent.filter((x) => x !== a.suivant).slice(0, SUIVANTS);
  const compte = a.noeuds.filter((x) => x.ordre && x.pris).length;
  const arbres = c.atlas.arbres.length > 1 ? `<nav class="buts" aria-label="Quel arbre d’Atlas">${c.atlas.arbres.map((x) => vers(versAtlas(c, x), `${e(x.nom)}${x.libres ? `<b class="nombre">${x.libres}</b>` : ''}`, x === a ? 'actif' : '', x === a ? 'aria-current="true"' : '')).join('')}</nav>` : '';
  const source = (c.atlas.source || []).filter((s) => /^https?:\/\//.test(s?.url)).map((s) => `<a class="lien" href="${e(s.url)}" target="_blank" rel="noopener noreferrer">${e(s.nom)}</a>`).join(', ');
  return `<div class="A-corps large"><main class="A-d" tabindex="-1">${titrePoints(c, 'Ton arbre d’Atlas', arbres)}${toast(c)}
<div class="arbrepage"><div class="arbrevue"><p class="suite-p">${a.libres ? `<b>${pl(a.libres, 'point à placer', 'points à placer')}.</b> ` : ''}${compte ? `${pl(compte, 'talent coché', 'talents cochés')} sur ${a.noeuds.filter((x) => x.ordre).length}. ` : 'Rien de coché : touche le dernier talent que tu as pris, puis « J’en suis là ». '}${a.dou ? e(a.dou) : ''}</p>${toile(c, a, n)}</div>
<div class="arbredit">${n ? fiche(c, a, n) : '<section class="pt"><p class="gros-p">Cet arbre est fini.</p></section>'}
${n && a.suivant && n !== a.suivant ? vers(versAtlas(c, a), `<span>Ton prochain point</span><b>${e(a.suivant.nom)}</b>`, 'npoint', 'data-garde') : ''}
${suite.length ? `<h3>Et après</h3><ol class="apres-a">${suite.map((x) => `<li>${vers(versAtlas(c, a, x), `<b>${e(x.nom)}</b>${x.pourquoi ? `<span>${e(x.pourquoi)}</span>` : ''}${x.quand ? `<small>${e(x.quand)}</small>` : ''}`, 'ap', 'data-garde')}</li>`).join('')}</ol>` : ''}
${c.atlas.maj || source ? `<p class="suite-p">${c.atlas.patch ? `Version du jeu : ${e(c.atlas.patch)}. ` : ''}${source ? `Sources : ${source}.` : ''}</p>` : ''}</div></div>${demander(c, 'atlas')}</main></div>`;
}

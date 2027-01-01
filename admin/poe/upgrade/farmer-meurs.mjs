// « Farmer » et « Je meurs » : les réponses du dernier calcul (`farm`, `paliers`, `meurs`, `defense` dans CONTRAT.md).
// Les phrases arrivent prêtes. Un but absent ne se propose pas ; un résultat d'avant ces champs invite à refaire la liste.

import { e, nb, prix, vers } from '../commun.mjs';
import { RAISONS, famille } from './etat.mjs';
import { acheter, bandePiece, bouton, carte, ecartee, poste, rangee, relire } from './ecran.mjs';
import { demander } from '../demander.mjs';

export const versFarmer = (c, but) => `${c.adresse}?vue=farmer${but ? `&but=${but}` : ''}`;
const point = (t) => (/[.!?…]$/.test(t) ? t : `${t}.`);
const choix = (l, ici, href, classe = '') => `<nav class="buts ${classe}">${l.map(([k, t]) => vers(href(k), e(t), k === ici ? 'actif' : '', k === ici ? 'aria-current="true"' : '')).join('')}</nav>`;

// Pas encore de réponse : ce qui arrête la liste arrête aussi ces écrans ; sinon c'est un calcul d'avant.
function sansReponse(c, ecran, dit) {
  if (!c.r || c.demande || c.erreur) return acheter(c);
  return `<section class="attente"><h2>Refais ta liste</h2><p>${dit} Ton dernier calcul date d’avant cet écran.</p><div class="actes">${relire('Refaire la liste', 'plein')}</div></section>${demander(c, ecran)}`;
}

function paliers(c, vise) {
  const l = c.r.paliers || [];
  if (!l.length) return '';
  const cellules = (k) => l.map((p) => `<td class="${p[k] == null ? '' : `k${Math.min(p[k], 3)}`}">${p[k] ?? '?'}</td>`).join('');
  return `<div class="paliers"><table><caption>Coups pour tuer un monstre normal</caption><thead><tr><td></td>${l.map((p) => `<th scope="col" class="${p.palier === vise ? 'vise' : ''}">${e(p.palier)}</th>`).join('')}</tr></thead><tbody><tr><th scope="row">Aujourd’hui</th>${cellules('avant')}</tr><tr><th scope="row">Après achats</th>${cellules('apres')}</tr></tbody></table></div>`;
}

// ---------- Farmer
function apres(a) {
  if (!a) return '';
  const palier = a.palier && !a.titre.includes(a.palier) ? `, ${a.palier}` : '';
  return `<section class="apres"><h3>${e(a.quand)} : ${e(a.titre)}${e(palier)}</h3><p>${[a.court, a.detail, a.piege].filter(Boolean).map((t) => e(point(t))).join(' ')}</p></section>`;
}
export function farmer(c) {
  const f = c.r?.farm?.[c.vue.but];
  if (!f) return sansReponse(c, 'farmer', 'Je relis ton perso et je te dis quoi farmer, avec ce qu’il fait aujourd’hui.');
  const buts = Object.entries(c.r.farm).filter(([, x]) => x).map(([k, x]) => [k, x.but]);
  const lignes = [['Pour entrer', f.entree], ['Ce que ça rapporte', f.gain], ['Le geste', f.geste], ['La quête d’abord', f.porte], ['Le piège', f.piege, 'piege']].filter(([, t]) => t);
  return `${bandePiece(c)}<div class="jeveux"><span>Je veux</span>${choix(buts, c.vue.but, (k) => versFarmer(c, k))}</div>
<section class="activite"><header>${f.palier ? `<span class="palier">${e(f.palier)}</span>` : ''}<div><h2>${e(f.titre)}</h2><p>${e(point(f.court))}</p></div></header><p class="pq">${e(f.pourquoi)}</p>${f.guide && c.espace.farming ? `<p>${vers(`/admin/poe/farming#${f.guide}`, 'Comprendre cette mécanique', 'lien')}</p>` : ''}</section>
<dl class="fiche">${lignes.map(([dt, dd, classe = '']) => `<div class="${classe}"><dt>${dt}</dt><dd>${e(dd)}</dd></div>`).join('')}</dl>
${f.palier ? paliers(c, f.palier) : ''}${apres(f.apres)}${demander(c, 'farmer', 'ce farm')}`;
}
export const resumeFarmer = (c) => { const f = Object.entries(c.r?.farm || {}); return e((c.r?.farm?.[c.vue.but] || f.find(([, x]) => x)?.[1])?.titre || 'Quoi farmer ?'); };

// ---------- Je meurs
function jauge({ nom, a, apres: b, demande }) {
  const plein = 1.9 * demande;
  return `<li><span>${e(nom)}</span><b>${a == null ? 'à confirmer' : nb(a)}</b><i class="jauge ${a == null ? 'vide' : a >= demande ? 'ok' : 'bas'}"><u style="width:${Math.min(100, ((a || 0) / plein) * 100)}%"></u><s style="left:${(demande / plein) * 100}%"></s></i><em>T15 demande ${nb(demande)}${b != null && a != null && Math.round(a) !== Math.round(b) ? `, tu auras ${nb(b)}` : ''}</em></li>`;
}
function defense(c) {
  const res = c.r.avant.resistances;
  return `${c.r.defense?.length ? `<ul class="jauges">${c.r.defense.map(jauge).join('')}</ul>` : ''}${res ? `<p class="suite-p">Résistances feu, froid, foudre : ${res.map((x) => Math.round(x)).join(', ')}.</p>` : ''}`;
}
function gratuit(c, { titre, texte, but }) {
  const f = c.r.farm?.[but];
  const talents = but === 'talents';
  const places = talents && c.points.length > 0 && !c.pointLibre;
  const ou = but === 'ascendance' ? 'Où prendre ces points' : 'Voir quoi farmer';
  return `<section class="A-prochain sans-img"><div class="A-dire"><h2>${e(titre)}</h2><p>${e(texte)}</p></div><div class="A-prix">${prix('gratuit', c.icones, 'grand')}</div>${places ? `<div class="actes"><p class="ok">C’est fait, relis ton perso.</p>${relire('Relire mon perso', 'plein')}</div>` : talents ? `<div class="actes">${vers(`${c.adresse}?vue=talents`, 'Voir mes talents', 'plein')}</div>` : f ? `<div class="actes">${vers(versFarmer(c, but), ou, 'plein')}</div>` : ''}</section>`;
}
// L'achat qui répare : le même bloc que dans la liste. Déjà fait ou refusé, on le dit, sans y renvoyer.
function reparation(c, m, x) {
  const refus = Object.entries(c.refus || {}).find(([f, r]) => !r.remis && f === famille(x.id));
  if (!c.liste.includes(x)) return refus ? ecartee(refus) : '';
  if (c.fini(x)) return `<section class="calme-p"><h3>${e(x.titre)}</h3><p>C’est fait. Relis ton perso : je te dirai si ça suffit.</p><div class="actes">${relire('Relire mon perso', 'plein')}${bouton('Annuler', 'texte', poste('fait', x.id, { fait: '0' }))}</div></section>`;
  return `${carte(c, x)}${m.pourquoi ? `<p class="suite-p">${e(m.pourquoi)}</p>` : ''}`;
}
export function meurs(c) {
  const m = c.r?.meurs?.[c.vue.cause];
  if (!m) return sansReponse(c, 'meurs', 'Je relis ton perso et je te dis ce qui te tue, avec la réparation la moins chère.');
  const causes = Object.entries(c.r.meurs).filter(([, x]) => x).map(([k, x]) => [k, x.choix]);
  const x = c.etape(m.reparer);
  const premier = m.gratuit ? gratuit(c, m.gratuit) : x ? reparation(c, m, x) : '';
  const aident = [m.gratuit && m.reparer, ...(m.attend || [])];
  const suite = c.liste.filter((y) => aident.includes(y.id) && !c.fini(y));
  return `${bandePiece(c)}<div class="jeveux"><span>Où ça coince ?</span>${choix(causes, c.vue.cause, (k) => `${c.adresse}?vue=meurs&cause=${k}`, 'quatre')}</div>
<section class="faible"><h2>${e(m.faible)}</h2><p class="gros-p">${e(m.dit)}</p>${m.attention ? `<p class="pq">${e(m.attention)}</p>` : ''}</section>
${premier ? `<h3>La réparation la moins chère</h3>${premier}` : ''}${c.vue.cause === 'carte' ? paliers(c, m.palier) : c.vue.cause === 'coup' ? defense(c) : ''}
${suite.length ? `<h3>${premier ? 'Ensuite' : 'Ce qui aide, dans ta liste'}</h3><div class="liste">${suite.map((y) => rangee(c, y)).join('')}</div>` : ''}${demander(c, 'meurs')}`;
}

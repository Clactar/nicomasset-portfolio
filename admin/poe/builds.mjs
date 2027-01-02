// « Mes builds » : la liste à gauche, la fiche, les nouveautés ou les demandes à droite, et les guides montrés dans un cadre.
// Tout vient de l'espace envoyé par Jarvis (gaming/poe2/builds.json) : rien n'est calculé ici.

import { dateCourte } from '../vues.mjs';
import { e, nb, pl, tete, vers } from './commun.mjs';
import { attendue, demander, suivi, sujetDe } from './demander.mjs';

// [le groupe, un seul build, la couleur]
export const ETATS = {
  joue: ['Tu les joues', 'Tu le joues', 'plus'],
  pret: ['Prêts à jouer', 'Prêt à jouer', ''],
  theorique: ['Jamais essayés en jeu', 'Jamais essayé en jeu', 'jaune'],
  ancien: ['Mis de côté', 'Mis de côté', 'gris'],
};
const LISTE = '/admin/poe/builds';
const SEMAINE_MS = 7 * 24 * 3600 * 1000;
const jour = (d) => dateCourte(d).slice(0, 5);
const adresse = (b) => `/admin/poe/b/${b.id}`;

const recente = (c, n) => c.maintenant - new Date(n.date) < SEMAINE_MS;
const nouveautes = (c) => [...c.espace.nouveautes].sort((a, b) => String(b.date).localeCompare(String(a.date)));
export const reponses = (demandes, maintenant) => demandes.filter((d) => d.faite_le && !d.lue_le && maintenant - new Date(d.faite_le) < SEMAINE_MS);

// ---------- la liste
function ligne(c, b, choisi) {
  const perso = c.espace.persos.find((p) => p.id === b.perso);
  // Une nouveauté qui touche tous les builds se lit une fois, dans Nouveautés.
  const neuf = nouveautes(c).find((n) => recente(c, n) && n.builds?.length < 3 && n.builds.includes(b.id));
  const classe = choisi !== b ? '' : c.vue.fiche ? 'choisi' : 'defaut';
  return vers(adresse(b), `<b>${e(b.nom)}</b><small>${perso ? e(perso.nom) : 'sans perso'}, niveau ${e(b.niveau)}</small>${neuf ? `<small>Cette semaine : ${e(neuf.titre)}</small>` : ''}`, `bl ${classe}`, c.vue.fiche === b.id ? 'aria-current="page"' : '');
}
function liste(c, builds, choisi) {
  const groupes = Object.entries(ETATS).map(([k, [des, un, couleur]]) => {
    const l = builds.filter((b) => b.etat === k);
    return l.length ? `<section class="${k}"><h3 class="${couleur}">${l.length > 1 ? des : un}</h3>${l.map((b) => ligne(c, b, choisi)).join('')}</section>` : '';
  }).join('');
  const neuves = c.espace.nouveautes.filter((n) => recente(c, n)).length;
  const attente = c.demandes.filter((d) => !d.faite_le).length;
  const suite = (quoi, nom, dit) => vers(`${LISTE}?voir=${quoi}`, `<b>${nom}</b><small>${dit}</small>`, `bl ${c.vue.fiche === quoi ? 'choisi' : ''}`, c.vue.fiche === quoi ? 'aria-current="page"' : '');
  const filtre = c.vue.perso ? c.espace.persos.find((p) => p.id === c.vue.perso) : null;
  const vide = builds.length ? '' : `<p class="A-vide">${filtre ? 'Aucun build pour ce perso.' : 'Aucun build publié pour l’instant.'}</p>`;
  return `<div class="B-liste">${filtre ? `<p class="A-vide">Les builds de ${e(filtre.nom)}. ${vers(LISTE, 'Tous mes builds', 'lien')}</p>` : ''}${vide}${groupes}<section><h3>À suivre</h3>${suite('nouveautes', 'Nouveautés', `${neuves ? `${neuves} cette semaine` : 'rien cette semaine'}${c.espace.patch ? `, version ${e(c.espace.patch)}` : ''}`)}${suite('demandes', 'Mes demandes', reponses(c.demandes, c.maintenant).length ? 'Atlas a répondu' : attente ? `${attente} en cours` : 'aucune en cours')}</section>${c.fenetre ? '' : `<section class="site"><h3>Le site</h3><div class="actes"><a class="texte" href="/admin">Pages refaites</a><form method="post" action="/admin/deconnexion"><button class="texte" type="submit">Sortir</button></form></div></section>`}</div>`;
}

// ---------- une fiche
function source(s) {
  if (!s) return '';
  if (!/^https?:\/\//.test(s)) return ` Source : ${e(s)}.`;
  let hote = s;
  try { hote = new URL(s).hostname.replace(/^www\./, ''); } catch { /* adresse illisible : montrée telle quelle */ }
  return ` Source : <a class="lien" href="${e(s)}" target="_blank" rel="noopener noreferrer">${e(hote)}</a>.`;
}
function nouvelle(c, n, touche) {
  const touches = touche ? (n.builds || []).map((id) => c.espace.builds.find((b) => b.id === id)).filter(Boolean) : [];
  return `<article class="nouvelle"><h3>${e(n.titre)}</h3><p>${e(n.texte)}</p><p class="suite-p">Le ${jour(n.date)}.${touches.length ? ` Touche ${touches.map((b) => vers(adresse(b), e(b.nom), 'lien')).join(', ')}.` : ''}${source(n.source)}</p></article>`;
}
const points = (l, classe) => `<ul class="pc">${(l || []).map((t) => `<li class="${classe}">${e(t)}</li>`).join('')}</ul>`;
const etat = (b) => `<p class="${ETATS[b.etat][2]}">${ETATS[b.etat][1]}</p>`;

// Le build que son perso joue a mieux que les chiffres écrits à la main : ceux du dernier calcul.
function chiffresDe(c, b) {
  if (b.id !== c.build.id || !c.r) return b.chiffres || [];
  const { avant: a, apres: z } = c.r;
  const l = (nom, k) => (a[k] == null ? [] : [{ nom: `${nom}, aujourd’hui`, valeur: nb(a[k]) }, ...(c.r.etapes.length && z[k] != null && Math.round(z[k]) !== Math.round(a[k]) ? [{ nom: `${nom}, après ta liste`, valeur: nb(z[k]) }] : [])]);
  return [...l('Boss, dégâts par seconde', 'boss'), ...l('Bouclier', 'bouclier'), ...l('Vie effective', 'vie_effective')];
}
function comparaison(c, mien, y) {
  const col = (b) => `<div><h3>${e(b.nom)}</h3>${etat(b)}<dl class="fiche">${[['Classe', b.classe], ['Niveau', b.niveau], ...chiffresDe(c, b).map((x) => [x.nom, x.valeur, true])].map(([dt, dd, fort]) => `<div><dt>${e(dt)}</dt><dd>${fort ? `<b>${e(dd)}</b>` : e(dd)}</dd></div>`).join('')}</dl>${points(b.forces, 'plus')}${points(b.limites, 'moins')}</div>`;
  return `<div class="deuxb cote">${col(mien)}${col(y)}</div><p class="suite-p">Ce que tu gardes, ce que tu rends et le coût en or : à confirmer. Demande-le à Atlas en bas de cette page.</p>`;
}
const enBref = (y, chiffres) => `${y.forces?.length || y.limites?.length ? `<div class="deuxb">${y.forces?.length ? `<div><h3>Ce qu’il fait bien</h3>${points(y.forces, 'plus')}</div>` : ''}${y.limites?.length ? `<div><h3>Ses limites</h3>${points(y.limites, 'moins')}</div>` : ''}</div>` : ''}
${chiffres.length ? `<dl class="chiffres">${chiffres.map((x) => `<div><dt>${e(x.nom)}</dt><dd>${e(x.valeur)}</dd></div>`).join('')}</dl>` : ''}`;
// Le code reste dans la page : si le navigateur refuse la copie, il s'ouvre et se sélectionne.
const code = (v, i) => `<li><b>${e(v.nom)}</b><button class="second" type="button" data-code="code-${i}">Copier le code</button><button class="texte" type="button" id="voir-${i}" data-bascule="code-${i} voir-${i} cacher-${i}">Voir</button><button class="texte" type="button" id="cacher-${i}" data-bascule="code-${i} voir-${i} cacher-${i}" hidden>Cacher</button><textarea readonly hidden id="code-${i}" rows="4" aria-label="Code ${e(v.nom)}">${e(v.code)}</textarea></li>`;

// Le premier est celui qu'il lui faut ; les autres attendent repliés.
function codes(l) {
  const bloc = (x) => `<ul class="codes">${x}</ul>`;
  const [un, ...autres] = l.map(code);
  return un ? `<h3>Path of Building</h3>${bloc(un)}${autres.length ? `<details class="change" id="versions"><summary class="lien">Les autres versions (${autres.length})</summary>${bloc(autres.join(''))}</details>` : ''}` : '';
}

function fiche(c, y) {
  const mien = c.espace.builds.find((b) => b.etat === 'joue');
  const compare = c.vue.compare && mien && mien !== y;
  const perso = c.espace.persos.find((p) => p.id === y.perso);
  const lui = nouveautes(c).filter((n) => n.builds?.includes(y.id));
  const guide = y.guide ? (c.fenetre ? vers(`${adresse(y)}/guide`, 'Ouvrir le guide', 'plein') : `<a class="plein" href="/admin/poe/g/${y.id}">Ouvrir le guide</a>`) : '';
  return `<section class="A-prochain sans-img fb"><div class="A-dire"><h2>${e(y.nom)}</h2>${etat(y)}</div><div class="actes">${guide}${y.upgrade ? vers(`${adresse(y)}/upgrade`, 'Quoi faire maintenant', guide ? 'second' : 'plein') : ''}${mien && mien !== y ? vers(`${adresse(y)}${compare ? '' : '?comparer=1'}`, compare ? 'Fermer la comparaison' : 'Comparer au mien', 'second', `aria-expanded="${Boolean(compare)}"`) : ''}</div><p class="resume">${e(y.resume)}</p>${y.guide ? '' : '<p>Pas encore de guide. Demande-le à Atlas en bas de cette page.</p>'}</section>
${compare ? comparaison(c, mien, y) : enBref(y, chiffresDe(c, y))}
${codes(y.variantes || [])}
${lui.length ? `<h3>Ce qui a changé pour lui</h3>${lui.map((n) => nouvelle(c, n)).join('')}` : ''}
<p class="suite-p">${e(y.classe)}, niveau ${e(y.niveau)}, ${perso ? `perso ${e(perso.nom)} (${e(perso.classe)}, niveau ${e(perso.niveau)}, ligue ${e(perso.ligue)}${perso.lu_le ? `, relevé le ${jour(perso.lu_le)}` : ''})` : 'sans perso pour l’instant'}. Calculé pour la version ${e(y.patch)}, mis à jour le ${jour(y.maj)}.</p>${demander({ ...c, build: y }, 'build')}`;
}

function toutesNouveautes(c) {
  const [neuves, vieilles] = [true, false].map((v) => nouveautes(c).filter((n) => recente(c, n) === v));
  return `${tete('Nouveautés')}${neuves.map((n) => nouvelle(c, n, true)).join('') || '<p class="gros-p">Rien de noté ces sept derniers jours.</p>'}${vieilles.length ? `<h3>Les semaines d’avant</h3>${vieilles.map((n) => nouvelle(c, n, true)).join('')}` : ''}${c.espace.patch ? `<p class="suite-p">Version du jeu : ${e(c.espace.patch)}. Mis à jour le ${jour(c.espace.maj)}.</p>` : ''}`;
}
function toutesDemandes(c) {
  const sur = (d) => (d.ecran && d.ecran !== 'build' ? sujetDe(d.ecran) : c.espace.builds.find((b) => b.id === d.build)?.nom || d.build);
  return `${tete('Mes demandes')}${c.demandes.length ? `<ul class="demandes">${[...c.demandes].reverse().map((d) => `<li class="${d.faite_le ? 'repondue' : d.transmise_le ? 'travail' : attendue(d, c.maintenant) ? 'tarde' : ''}"><b>« ${e(d.texte)} »</b><small>Sur ${e(sur(d))}</small><span>${suivi(d, c.maintenant, c.fenetre)}</span></li>`).join('')}</ul>` : '<p class="gros-p">Aucune demande en cours. Pose ta question en bas de l’écran que tu regardes : Atlas saura de quoi tu parles.</p>'}`;
}

// ---------- l'écran
const choix = (c) => {
  const builds = c.vue.perso ? c.espace.builds.filter((b) => b.perso === c.vue.perso) : c.espace.builds;
  const suite = ['nouveautes', 'demandes'].includes(c.vue.fiche);
  return { builds, y: suite ? null : builds.find((b) => b.id === c.vue.fiche) || builds.find((b) => b.etat === 'joue') || builds[0] };
};
export function mesBuilds(c) {
  const { builds, y } = choix(c);
  const avis = (c.espace.avis || []).filter((a) => !a.build || !c.vue.fiche || a.build === c.vue.fiche);
  const droite = c.vue.fiche === 'nouveautes' ? toutesNouveautes(c) : c.vue.fiche === 'demandes' ? toutesDemandes(c) : y ? fiche(c, y) : '';
  return `<div class="A-corps builds${c.vue.fiche ? ' ouvert' : ''}">${avis.length ? `<div class="avis-b etat attention" role="status">${avis.map((a) => `<p>${e(a.texte)}</p>`).join('')}</div>` : ''}<aside class="A-g" aria-label="Mes builds">${liste(c, builds, y)}</aside><main class="A-d" tabindex="-1">${vers(LISTE, 'Tous mes builds', 'texte fleche retourb')}${droite}</main></div>`;
}
// Le guide est une page autonome, avec ses survols et son habillage : il s'ouvre tel quel, dans un cadre.
const cadre = (id, titre, tete = '') => `<div class="G">${tete}<iframe src="/admin/poe/g/${id}" title="${e(titre)}"></iframe></div>`;
export const guide = (c) => { const y = c.espace.builds.find((b) => b.id === c.vue.fiche); return cadre(y.id, `Guide ${y.nom}`, `<div class="G-h">${vers(adresse(y), e(y.nom), 'texte fleche')}<span>Guide complet</span></div>`); };
// Le guide farming a son onglet, et sa page l'identifiant réservé FARMING parmi les guides : aucun build ne peut le prendre.
export const FARMING = 'guide-farming';
export const farming = (c) => cadre(FARMING, c.espace.farming.titre);
export const titreBuilds = (c) => {
  if (c.vue.ecran === 'farming') return c.espace.farming.titre;
  const nom = c.espace.builds.find((b) => b.id === c.vue.fiche)?.nom;
  return nom ? `${c.vue.ecran === 'guide' ? 'Guide : ' : ''}${nom}` : { nouveautes: 'Nouveautés', demandes: 'Mes demandes' }[c.vue.fiche] || 'Mes builds';
};
export const resumeBuilds = (c) => (reponses(c.demandes, c.maintenant).length ? 'Atlas a répondu' : pl(c.espace.builds.length, 'build', 'builds'));

// Sur le site, le guide prend toute la page : on y pose de quoi revenir au build.
export function injecterRetour(page, b) {
  const lien = `<a href="${adresse(b)}" style="all:revert;display:block;padding:max(12px,env(safe-area-inset-top)) 20px 12px;background:#1a1c1f;color:#f0f1f2;font:500 17px/1.4 system-ui,sans-serif;text-decoration:none">‹ ${e(b.nom)}</a>`;
  return page.replace(/<body[^>]*>/i, (balise) => balise + lien);
}

// L'écran « Acheter » : son perso à gauche, la réponse à droite. Des fonctions qui prennent le contrat
// (gaming/poe2/upgrade/CONTRAT.md, côté Jarvis) et rendent du HTML. Aucun calcul sur le perso ou les prix, sauf la bourse.
// Un champ absent s'écrit « à confirmer » ou ne s'écrit pas : jamais zéro. Un résultat d'avant le 27/12 à 21h n'a ni
// `pieces`, ni `place`, ni `pourquoi`, ni `ecartes` : tout s'affiche sans.

import { e, nb, dec, pl, quand, prix, gains, gainCourt, bulle, img, mot, sur, tete, vers, MONNAIES, RARETES } from '../commun.mjs';
import { LE, demander } from '../demander.mjs';
import { RAISONS, achats, aPlacer, enExaltes, regrouper, refuse, famille, monnaieTexte, PIECES } from './etat.mjs';

export const VIEUX_MS = 6 * 3600 * 1000;
const CASES = { arme: 'Bâton', casque: 'Tiare', focus: 'Focus', corps: 'Robe', amulette: 'Amulette', anneau1: 'Anneau', anneau2: 'Anneau', gants: 'Gants', ceinture: 'Ceinture', bottes: 'Bottes' };
const RUNES = { feu: 'Greater Desert Rune', froid: 'Greater Glacial Rune', foudre: 'Greater Storm Rune' };
const COCHE = '<svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="M2 6.5 5 9.5 10 3" fill="none" stroke="currentColor" stroke-width="2"/></svg>';

// ---------- ce que tous les écrans d'achat ont sous la main
export function contexte(s) {
  const r = s.resultat;
  const liste = r ? achats(r).filter((x) => !refuse(s.refus, x)) : [];
  const fait = (x) => s.faits.includes(x.id);
  const runeAttend = (x) => fait(x) && Boolean(x.rune) && !s.poses.includes(x.id);
  const fini = (x) => fait(x) && !runeAttend(x);
  const restent = liste.filter((x) => !fait(x));
  const points = r ? aPlacer(r) : [];
  const etape = (id) => (id && ((r && liste.find((x) => x.id === id)) || achats(r).find((x) => x.id === id))) || null;
  // La case allumée à gauche : la pièce ouverte, ou celle qui répare ce qui le tue.
  const repare = s.vue.ecran === 'meurs' && !r?.meurs?.[s.vue.cause]?.gratuit ? etape(r?.meurs?.[s.vue.cause]?.reparer) : null;
  return {
    ...s, r, liste, fait, runeAttend, fini, restent, points, etape,
    place: repare ? liste.includes(repare) && !fini(repare) && repare.place : s.vue.place,
    pointLibre: points.length > 0 && !s.faits.includes('talents'),
    suivante: liste.find((x) => !fini(x)) || null,
    rang: (x) => liste.indexOf(x) + 1,
    vieux: Boolean(r) && s.maintenant - new Date(r.prix_le) > VIEUX_MS,
    lienDe: (x) => `${s.adresse}?achat=${encodeURIComponent(x.id)}`,
  };
}
const somme = (l, de) => l.reduce((n, x) => n + (de(x) || 0), 0);
const cher = (l) => somme(l, (x) => x.prix.exaltes);
const orDe = (l) => somme(l, (x) => x.or);
// Les gemmes brutes n'ont jamais de frais connus ; un ancien résultat les écrivait à zéro.
const orInconnu = (x) => x.or == null || (!x.or && ['gemme', 'soutien'].includes(x.genre));
export function enMonnaie(ex, cours) {
  if (cours?.divine && ex >= cours.divine) return `${dec(ex / cours.divine)} ${ex >= 2 * cours.divine ? 'divines' : 'divine'}`;
  if (cours?.chaos && ex >= 60) return `${Math.round(ex / cours.chaos)} chaos`;
  return `${Math.round(ex)} ${ex < 1.5 ? 'exalté' : 'exaltés'}`;
}
export const poste = (geste, x, plus = {}) => `data-geste="${e(new URLSearchParams({ geste, pas: x, ...plus }).toString())}"`;
export const bouton = (texte, classe, plus) => `<button type="button" class="${classe}" ${plus}>${texte}</button>`;
// Un charme conseillé n'a pas d'annonce à montrer : c'est la fiche de sa base.
const cleAchat = (x) => (x.fiche ? `e:${x.id}` : x.base ? `c:${x.base}` : '');
export const relire = (texte, classe) => bouton(texte, classe, 'data-relire');
const farmer = (c, classe) => vers(`${c.adresse}?vue=farmer`, 'Voir quoi farmer', classe);

const orTexte = (x) => `<span class="or">${orInconnu(x) ? 'or à confirmer' : x.or ? `${nb(x.or)} d’or` : 'sans or'}</span>`;
const ilReste = (c) => {
  const m = monnaieTexte(c.budget);
  return `Il te reste ${m || 'rien en monnaie'}${c.budget.or != null ? ` et ${nb(c.budget.or)} d’or` : ''}.`;
};
// « Vile Robe. Pose 2 runes… » : la base est déjà écrite à côté, dans sa couleur.
const detail = (x) => (x.base && x.detail?.startsWith(`${x.base}.`) ? x.detail.slice(x.base.length + 1).trim() : x.detail || '');

// ---------- où sa bourse s'arrête, dans ce qui reste à acheter
function coupure(c) {
  let ex = 0;
  let or = 0;
  const bourse = enExaltes(c.budget, c.r.cours);
  for (const x of c.restent) {
    ex += x.prix.exaltes;
    or += x.or || 0;
    if (c.budget.or != null && or > c.budget.or) return { id: x.id, texte: `Ton or s’arrête ici : il manque ${nb(or - c.budget.or)} d’or.` };
    if (ex > bourse + 1) return { id: x.id, texte: `Ta monnaie s’arrête ici : il manque ${enMonnaie(ex - bourse, c.r.cours)}.` };
  }
  return null;
}
const marque = (c, x) => { const k = coupure(c); return k?.id === x.id ? `<p class="coupure">${k.texte}</p>` : ''; };

// ---------- l'équipement
function portee(c, place) {
  const x = c.liste.findLast((y) => y.place === place && c.fait(y) && ['objet', 'unique'].includes(y.genre));
  if (x) return { achat: x, cle: cleAchat(x), icone: x.icone, rarete: x.genre === 'unique' ? 'unique' : 'rare' };
  const p = c.r?.pieces?.[place];
  return p ? { piece: p, cle: `o:${place}`, icone: p.icone, rarete: RARETES[p.rarete] || 'normal' } : null;
}
const desPlace = (c, place) => c.liste.filter((x) => x.place === place);
const premier = (c, place) => desPlace(c, place).find((x) => !c.fini(x)) || desPlace(c, place).at(-1);

function uneCase(c, place) {
  const p = portee(c, place);
  if (!c.r?.pieces) return `<div class="case vide"><small>${CASES[place]}</small></div>`;
  const x = premier(c, place);
  const f = x && c.fini(x);
  const classes = ['case', c.place === place ? 'choisi' : '', x ? (f ? 'fini' : 'aacheter') : 'calme', x && x === c.suivante ? 'prochain' : '', p?.rarete || 'libre'].join(' ');
  const dit = `${CASES[place]}${x ? (f ? ', fait' : `, achat ${c.rang(x)}, ${x.prix.texte}`) : ', rien à acheter'}`;
  return vers(`${c.adresse}?piece=${place}`, `${p ? img(p.icone) : `<small>${CASES[place]}</small>`}${x ? `<span class="rang">${f ? COCHE : c.rang(x)}</span>` : ''}${x && !f ? `<span class="cout">${prix(x.prix.texte, c.icones, 'mini')}</span>` : ''}`, classes, `aria-label="${e(dit)}" title="${e(dit)}"${sur(p?.cle)}`);
}
const tuile = (href, icone, titre, dessous, classes = '', rang = '', cle = '') => vers(href, `${rang ? `<span class="rang">${rang}</span>` : ''}<span class="h-i">${icone}</span><span class="h-t"><b>${titre}</b><small>${dessous}</small></span>`, `hors ${classes}`, sur(cle));
function gemme(c, [place, g]) {
  const x = premier(c, place);
  const f = x && c.fini(x);
  const classes = [c.place === place ? 'choisi' : '', x && x === c.suivante ? 'prochain' : '', f ? 'fini' : ''].join(' ');
  return tuile(`${c.adresse}?piece=${place}`, img(g.icone), e(g.nom), x ? (f ? 'Fait' : e(x.prix.texte)) : 'Rien à acheter', classes, x && !f ? c.rang(x) : '', `g:${g.nom}`);
}
const cleTalent = (t) => (t?.id ? `t:${t.id}` : '');
// Où prendre ses points d'ascendance, si le calcul le dit.
const ouAscendance = (c) => (c.r.perso.ascendance_libre && c.r.farm?.ascendance ? `${c.adresse}?vue=farmer&but=ascendance` : '');
export function gauche(c) {
  const loin = ['acheter', 'piece'].includes(c.vue.ecran) ? '' : ' loin';
  const cases = `<div class="poupee">${Object.keys(CASES).map((k) => `<div class="case-${k}">${uneCase(c, k)}</div>`).join('')}</div>`;
  if (!c.r) return `<aside class="A-g${loin}" aria-label="Mon équipement">${cases}</aside>`;
  const apres = c.r.talents.filter((t) => t.quand !== 'maintenant');
  const n = somme(c.points, (t) => t.points);
  const talents = c.pointLibre ? [n, pl(n, 'point à placer', 'points à placer').replace(/^\d+ /, '')] : apres.length ? [/\d+/.exec(apres[0].quand)?.[0] || '', e(apres[0].nom)] : ['', 'Aucun point à venir'];
  const asc = c.r.perso.ascendance_libre;
  const gemmes = c.r.pieces ? Object.entries(c.gemmes || {}).filter(([place, g]) => !g.si_achat || premier(c, place)) : [];
  return `<aside class="A-g${loin}" aria-label="Mon équipement">${cases}${c.r.pieces ? '' : '<p class="A-vide">Ton équipement s’affichera ici dès que ton perso sera relu.</p>'}
<div class="A-hors">${gemmes.map((g) => gemme(c, g)).join('')}${tuile(`${c.adresse}?vue=talents`, `<i>${talents[0]}</i>`, 'Talents', talents[1], `${c.vue.ecran === 'talents' ? 'choisi' : ''}${c.pointLibre ? ' prochain' : ''}`, '', cleTalent(c.pointLibre ? c.points[0] : apres[0]))}${asc ? tuile(ouAscendance(c) || `${c.adresse}?vue=talents`, `<i>${asc}</i>`, 'Ascendance', pl(asc, 'point gratuit', 'points gratuits').replace(/^\d+ /, '')) : ''}</div></aside>`;
}

// ---------- agir sur un achat : chercher, acheter, refuser. Le même bloc partout.
function agir(c, x) {
  if (c.runeAttend(x)) {
    const { nom, nombre, prix: p, compris } = x.rune;
    return `<ol class="suitepas"><li class="ok">C’est acheté.</li>${x.ouvre ? `<li>Ouvre ${pl(x.ouvre, 'emplacement', 'emplacements')}.</li>` : ''}<li><b>Pose ${nombre} ${e(nom)}.</b> ${compris ? 'C’est déjà dans le prix.' : `Compte ${e(p)}.`}</li></ol>
<div class="actes">${bouton('C’est posé', 'plein', poste('pose', x.id))}${bouton('Pas encore acheté', 'texte', poste('fait', x.id, { fait: '0' }))}</div>`;
  }
  if (c.fait(x)) return apresAchat(c, x);
  const quoi = ['gemme', 'soutien', 'onction'].includes(x.genre) ? 'C’est fait' : 'Je l’ai acheté';
  const id = e(x.id);
  const raison = (cle, texte) => bouton(texte, 'choix', poste('refus', x.id, { raison: cle }));
  return `<div class="actes" id="actes-${id}">${x.lien ? `<a class="plein" href="${e(x.lien)}" target="_blank" rel="noopener noreferrer">Chercher en vente</a>` : ''}${bouton(quoi, x.lien ? 'second' : 'plein', poste('fait', x.id, { fait: '1' }))}${bouton('Pas d’accord', 'texte', `data-bascule="actes-${id} refus-${id}"`)}</div>
<div class="refus" id="refus-${id}" role="group" aria-label="Pas d’accord" hidden><p>Qu’est-ce qui ne va pas ?</p>${raison('debloque', 'Je ne l’ai pas débloqué')}${raison('cher', 'Trop cher pour moi')}${raison('garde', 'Je garde le mien')}${x.pourquoi ? bouton('Pourquoi celui-là ?', 'choix', `data-bascule="actes-${id} refus-${id}" data-ouvre="pourquoi-${id}"`) : ''}${bouton('Annuler', 'texte', `data-bascule="actes-${id} refus-${id}"`)}</div>
${x.pourquoi ? `<p class="pourquoi" id="pourquoi-${id}" hidden>${e(x.pourquoi)} Tout sort de Path of Building, rien n’est vérifié en jeu.</p>` : ''}`;
}
function apresAchat(c, x) {
  const n = c.suivante;
  const vendre = x.genre === 'objet' && x.remplace ? ` Vends ton ancienne pièce, ${e(x.remplace)}, à un marchand : ça te rend de l’or.` : '';
  return `<div class="faite"><p class="ok">C’est fait${x.gain?.length ? ` : ${e(x.gain[0])}` : ''}.</p><p>${ilReste(c)}${vendre}</p><div class="actes">${n ? vers(c.lienDe(n), `Ensuite : ${e(n.titre)}, ${e(n.prix.texte)}`, 'plein') : vers(c.adresse, 'Voir la suite', 'plein')}${bouton('Annuler', 'texte', poste('fait', x.id, { fait: '0' }))}</div></div>`;
}
const attention = (x) => (x.attention ? `<p class="stop"><b>Attention.</b> ${e(x.attention)}</p>` : '');
const prixDe = (c, x) => `<div class="A-prix">${prix(x.prix.texte, c.icones, 'grand')}${orTexte(x)}</div>`;

// ---------- la liste
export function rangee(c, x) {
  const f = c.fini(x);
  return vers(c.lienDe(x), `<span class="r-n">${c.rang(x)}</span><span class="r-i">${img(x.icone)}</span><span class="r-t"><b>${e(x.titre)}</b>${x.base ? `<i class="jeu rare">${e(x.base)}</i>` : ''}</span><span class="r-g">${gainCourt(x.gain)}</span><span class="r-o">${orTexte(x)}</span><span class="r-p">${f ? '<span class="ok">fait</span>' : c.runeAttend(x) ? '<span class="ok">rune à poser</span>' : prix(x.prix.texte, c.icones)}</span>`, `rangee${f ? ' fini' : ''}`, sur(cleAchat(x)));
}
const liste = (c, sauf) => { const l = c.liste.filter((x) => x !== sauf); return l.length ? `<div class="liste">${l.map((x) => marque(c, x) + rangee(c, x)).join('')}</div>` : ''; };
export function carte(c, x) {
  return `<section class="A-prochain${x.icone ? '' : ' sans-img'}">${x.icone ? `<div class="A-gros"${sur(cleAchat(x))}>${img(x.icone)}</div>` : ''}<div class="A-dire"><h2>${vers(c.lienDe(x), e(x.titre))}</h2>${x.base ? `<p class="jeu rare">${mot(cleAchat(x), e(x.base))}</p>` : ''}<p>${e(detail(x))}</p>${gains(x.gain)}</div>${prixDe(c, x)}${c.fait(x) ? '' : marque(c, x)}${attention(x)}${agir(c, x)}</section>`;
}
function bilan(c) {
  const l = c.restent;
  if (!l.length) return '';
  const intacte = !c.faits.some((id) => id !== 'talents') && l.length === c.r.etapes.length && !c.change;
  const total = intacte ? c.r.total.texte : enMonnaie(cher(l), c.r.cours);
  const or = orDe(l);
  const reste = enExaltes(c.budget, c.r.cours) - cher(l);
  const garde = intacte ? (c.r.reste?.exaltes > 0 ? c.r.reste.texte : '') : reste >= 1 ? enMonnaie(reste, c.r.cours) : '';
  return `${c.liste.length > l.length ? 'Encore ' : ''}${pl(l.length, 'achat', 'achats')}, ${e(total)}${or ? ` et ${nb(or)} d’or` : ''} en tout${l.some(orInconnu) && or ? ', sans compter l’or des gemmes' : ''}.${garde ? ` Il te restera ${e(garde)}.` : ''}`;
}
function avantApres({ avant: a, apres: b }) {
  const l = (nom, x, y, manque) => (x == null || y == null ? '' : `<tr><th scope="row">${nom}</th><td>${x}</td><td class="${manque ? 'moins' : ''}">${y}</td></tr>`);
  const n = (v) => (v == null ? null : nb(v));
  const res = (t) => t?.map((x) => Math.round(x)).join(', ');
  return `<table class="aa"><thead><tr><td></td><th scope="col">Aujourd’hui</th><th scope="col">Après la liste</th></tr></thead><tbody>${l('Dégâts par seconde, boss', n(a.boss), n(b.boss))}${l('Dégâts par seconde, carte', n(a.carte), n(b.carte))}${l('Lancers par seconde', dec(a.vitesse, 2), dec(b.vitesse, 2))}${l('Bouclier', n(a.bouclier), n(b.bouclier))}${l('Vie effective', n(a.vie_effective), n(b.vie_effective))}${l('Mana rendue, dépensée', `${nb(a.mana_rendue)}, ${nb(a.mana_depensee)}`, `${nb(b.mana_rendue)}, ${nb(b.mana_depensee)}`, b.mana_rendue < b.mana_depensee)}${l('Résistances feu, froid, foudre', res(a.resistances), res(b.resistances), b.resistances?.some((x) => x < 75))}</tbody></table>`;
}
const plusTard = (c) => (c.r.ensuite ? `<p class="bilan">Plus tard : ${e(c.r.ensuite.titre)}, ${e(c.r.ensuite.prix?.texte ?? c.r.ensuite.prix)}. ${e(c.r.ensuite.detail)}</p>` : '');

// Tout ce que le calcul signale, au même endroit.
function savoir(c) {
  const runes = Object.entries(c.r.runes || {}).filter(([, n]) => n > 0).map(([k, n]) => `${n} ${RUNES[k]} (${k})`);
  const l = [...(runes.length ? [`Runes à poser sur les nouvelles pièces : ${runes.join(', ')}.`] : []), ...(c.r.alertes || [])];
  return l.length ? `<div class="savoir"><h3>À savoir</h3>${l.map((x) => `<p>${e(x)}</p>`).join('')}</div>` : '';
}
// Ses refus, puis ceux d'Atlas. Un refus d'Atlas ne se remet pas d'un clic : il montre sa raison.
function ecartees(c) {
  const siens = Object.entries(c.refus || {}).filter(([f, r]) => !r.remis && !c.liste.some((x) => famille(x.id) === f));
  const atlas = (c.r?.ecartes || []).filter((x) => x.par === 'atlas' && !siens.some(([f]) => f === x.id));
  if (!siens.length && !atlas.length) return '';
  return `<div class="ecartees-bloc"><h3>Ce que je ne te propose plus</h3><ul class="ecartees">${siens.map(([f, r]) => `<li><span><b>${e(r.titre)}</b> : ${RAISONS[r.raison]}.</span>${bouton('Remettre', 'texte', poste('remettre', f))}</li>`).join('')}${atlas.map((x) => `<li><span><b>${e(x.titre)}</b> : ${e(x.raison)}. C’est Atlas qui l’a écarté.</span></li>`).join('')}</ul></div>`;
}

// ---------- les bandes : la liste est là, mais quelque chose cloche
const bande = (texte, geste) => `<div class="etat attention" role="status"><p>${texte}</p>${geste}</div>`;
const CHANGE = { perso: 'Ton perso a changé. La liste date d’avant.', relie: 'Ton perso est de nouveau relié. La liste date d’avant.', bourse: 'Ton budget a changé. La liste date d’avant.', remis: 'Tu as remis un achat dans ta liste. Elle date d’avant.' };
// Le reste de l'écran tient toujours : seule la lecture de son perso attend.
const bandeAcces = (c) => (c.lecture.acces ? bande(`${ARRETS.acces[0]}. ${ARRETS.acces[1]}`, '') : '');
const bandeChange = (c) => (c.change ? bande(CHANGE[c.change.quoi], relire('Refaire la liste', 'texte')) : '');
function bandes(c) {
  const seule = c.relance ? ` Si cette page reste ouverte, je relis ${quand(c.relance, c.maintenant)}.` : '';
  return `${bandeAcces(c)}${bandeChange(c)}${c.r.partiel ? bande(e(c.r.partiel) + seule, relire('Relire', 'texte')) : ''}`;
}
// « de 16h57 », « d’hier à 16h57 », « du 24 décembre à 16h57 »
const datee = (c) => quand(c.r.prix_le, c.maintenant).replace(/^à /, 'de ').replace(/^hier/, 'd’hier').replace(/^le /, 'du ');
// Sur une pièce, quand la liste affichée n'est pas celle du jour.
export function bandePiece(c) {
  const dit = c.demande?.muet ? 'Le Mac ne répond pas.' : c.demande ? 'Je refais ta liste.' : c.erreur ? `${ARRETS[c.erreur.code]?.[0] || ARRETS.calcul[0]}.` : c.vieux ? 'Ta liste a vieilli.' : '';
  return dit ? bande(`${dit} Ce que tu vois date ${datee(c)}.`, vers(c.adresse, 'Voir', 'texte')) : bandeAcces(c) + bandeChange(c);
}

// ---------- 1. Acheter
function pointLibre(c) {
  if (!c.pointLibre) return '';
  const n = somme(c.points, (t) => t.points);
  const [t] = c.points;
  const un = c.points.length === 1;
  return `<section class="point"><i class="palier">${n}</i><div><b>${un && n === 1 ? `Place ton point : ${mot(cleTalent(t), e(t.nom))}` : `Place tes ${n} points`}</b><p>${un ? `${n > 1 ? `${e(t.nom)}, ${n} fois. ` : ''}${e(effet(t))}` : c.points.map((x) => mot(cleTalent(x), e(x.nom))).join(', ')}</p></div>${un ? bouton('C’est placé', 'second', poste('fait', 'talents', { fait: '1' })) : vers(`${c.adresse}?vue=talents`, 'Voir lesquels', 'second')}</section>`;
}
const effet = (t) => String(t.effet || '').replace(/ \/ /g, ', ');
function prochainPoint(c) {
  const t = c.r.talents.find((x) => x.quand !== 'maintenant');
  return t && !c.pointLibre ? vers(`${c.adresse}?vue=talents`, `<span>Prochain point, ${e(t.quand)}</span><b>${e(t.nom)}</b>`, 'npoint', sur(cleTalent(t))) : '';
}
function toast(c) {
  const x = c.dernier && c.liste.find((y) => y.id === c.dernier);
  if (c.dernier === 'talents') return `<div class="toast" role="status"><p class="ok">C’est placé.</p>${bouton('Annuler', 'texte', poste('fait', 'talents', { fait: '0' }))}</div>`;
  return x && c.fini(x) ? `<div class="toast" role="status"><p><b class="ok">${e(x.titre)}</b> : fait. ${ilReste(c)}</p>${bouton('Annuler', 'texte', poste('fait', x.id, { fait: '0' }))}</div>` : '';
}
const change = (c) => `<details class="change" id="change"><summary class="lien">Ce que ça change</summary>${avantApres(c.r)}${plusTard(c)}</details>`;

// Son budget dans l'écran, avec le bouton qui refait la liste : là où elle s'arrête, il dit ce qu'il a vraiment.
const refaire = (c, texte, gestes) => `<div class="budget"><h3>${texte}</h3>${bourse(c, `<div class="actes">${gestes}</div>`)}</div>`;
const envoi = (texte) => `<button type="submit" class="plein">${texte}</button>`;
function rienAcheter(c) {
  const avec = e(c.r.budget?.texte || 'ce que tu avais');
  const [titre, texte] = c.change?.quoi === 'bourse'
    ? ['Ton budget a changé', `Avec ${avec}, rien ne valait son prix. Refais la liste avec ce que tu as maintenant.`]
    : ['Garde ta monnaie', `Avec ${avec}, aucun objet en vente n’améliore assez ton perso pour valoir son prix.`];
  return `<section class="attente"><h2>${titre}</h2><p>${texte}</p>${refaire(c, 'Combien as-tu maintenant ?', `${envoi('Refaire la liste')}${farmer(c, 'second')}`)}</section>`;
}

function duJour(c) {
  const x = c.suivante;
  const pied = `${ecartees(c)}${demander(c, 'acheter')}`;
  // Le budget et son bouton sont déjà dans l'écran : pas de bande pour redire qu'il a changé.
  const bandesSans = bandes(c.change?.quoi === 'bourse' ? { ...c, change: null } : c);
  if (!c.r.etapes.length) return `${bandesSans}${toast(c)}${pointLibre(c)}${rienAcheter(c)}${savoir(c)}${prochainPoint(c)}${plusTard(c)}${pied}`;
  if (!c.liste.length) return `${bandes(c)}${toast(c)}${pointLibre(c)}<section class="attente"><h2>Ta liste est vide</h2><p>Tu as écarté tout ce que je te proposais. Refais la liste : je cherche autre chose.</p><div class="actes">${relire('Refaire la liste', 'plein')}</div></section>${pied}`;
  if (!x) return `${bandesSans}${toast(c)}${pointLibre(c)}<section class="attente"><h2>Tes achats sont faits</h2><p>Relis ton perso : je vérifie ce que tu portes et je refais la liste.${c.r.ensuite ? ` Ensuite viendra ${e(c.r.ensuite.titre)}, ${e(c.r.ensuite.prix?.texte ?? c.r.ensuite.prix)}.` : ''}</p>${refaire(c, 'Il te reste', `${envoi('Relire mon perso')}${farmer(c, 'second')}`)}</section>${liste(c)}${change(c)}${savoir(c)}${pied}`;
  return `${bandes(c)}${toast(c)}${pointLibre(c)}${carte(c, x)}${prochainPoint(c)}${liste(c, x)}<p class="bilan pied">${bilan(c)}</p>${change(c)}${savoir(c)}${pied}`;
}

// ---------- ce qui arrête la liste : ce qui s'est passé, quoi faire, et la liste d'avant dessous
export const ARRETS = {
  acces: ['Ton perso n’est plus relié', 'Ouvre l’onglet Import de Path of Building, puis reviens ici.', 'C’est fait'],
  perso: ['Ton perso n’a pas pu être lu', 'Le site du jeu n’a pas répondu. Réessaie dans une minute.', 'Réessayer'],
  prix: ['Les prix n’ont pas pu être lus', 'Le site de trade n’a pas répondu. Réessaie dans une minute.', 'Réessayer'],
  calcul: ['Le calcul s’est arrêté', 'Il n’est pas allé au bout. Relance ; s’il s’arrête encore, Atlas est prévenu tout seul.', 'Relancer'],
};
const avant = (c, debut) => (c.liste.length ? `<h3 class="avant">${debut} ${datee(c)}</h3>${liste(c)}` : '');
function arret(c, [titre, texte, geste]) {
  return `<section class="arret" role="status"><h2>${titre}</h2><p>${e(texte)}</p><div class="actes">${geste ? relire(geste, 'plein') : ''}${farmer(c, 'second')}</div></section>${c.r ? avant(c, 'Ta liste') : ''}${demander(c, 'acheter')}`;
}
function panne(c) {
  const { code, texte } = c.erreur;
  const [titre, defaut, geste] = ARRETS[code] || ARRETS.calcul;
  return arret(c, [titre, code === 'acces' ? defaut : texte || defaut, geste]);
}
function enCours(c) {
  const dites = c.demande.avancement?.length ? c.demande.avancement : ['J’attends le Mac'];
  return `<section class="attente"><h2>Je ${c.r ? 'refais' : 'fais'} ta liste</h2><p>Avec ${e(c.demande.texte)}. Compte environ une minute. Tu peux retourner jouer : elle s’affiche toute seule, et le titre de la fenêtre dira « Prêt ».</p>${c.change?.quoi === 'bourse' ? `<p class="garde" role="status"><b>Ton nouveau budget est gardé${monnaieTexte(c.budget) ? ` : ${e(monnaieTexte(c.budget))}` : ''}.</b> Ce calcul finit avec l’ancien. Ensuite, un appui sur « Refaire la liste » la refait avec le nouveau.</p>` : ''}<ol aria-live="polite">${dites.map((t, i) => `<li class="${i < dites.length - 1 ? 'fait' : 'encours'}">${e(t)}</li>`).join('')}</ol></section>${c.r ? avant(c, 'En attendant, ta liste') : ''}`;
}
const jamais = (c) => `<section class="attente"><h2>Combien as-tu ?</h2><p>Écris ta monnaie. Je lis ton équipement, tes talents et tes gemmes, puis je te rends la liste à acheter, dans l’ordre.</p>${bourse(c, `<div class="actes"><button class="plein" type="submit">Faire ma liste</button></div>`)}<p class="bilan">Sans monnaie, tu auras quand même tes prochains points de talent. L’or est facultatif : vide, je ne compte pas de limite.</p></section>`;

export function acheter(c) {
  if (c.demande?.muet) return arret(c, ['Le Mac ne répond pas', 'Il est sans doute en veille. Ta demande est gardée : elle partira toute seule à son réveil.', '']);
  if (c.demande) return enCours(c);
  if (c.erreur) return panne(c);
  if (!c.r) return jamais(c);
  if (c.vieux) return arret(c, ['Ta liste a vieilli', `Ses prix ont été lus ${quand(c.r.prix_le, c.maintenant)}. Relis avant d’acheter : certains objets sont partis.`, 'Relire maintenant']);
  return duJour(c);
}

// ---------- 2. Une pièce
const lignesPortees = (p) => [
  p.bouclier == null ? null : `${nb(p.bouclier)} de bouclier`, ...(p.implicites || []), ...(p.enchantements || []), ...(p.lignes || []),
  ...(p.runes || []).map((r) => ({ classe: 'rune', texte: r.effet || r.nom })),
  p.corrompu ? { classe: 'moins', texte: 'Corrupted' } : null,
];
function bullePortee(c, place) {
  const p = portee(c, place);
  if (!p) return '';
  const x = p.achat;
  if (x) return bulle({ tete: 'Ce que tu portes', nom: x.exemple || x.titre, base: x.base, rarete: p.rarete, icone: x.icone, lignes: x.cible, cle: p.cle });
  return bullePiece(p.piece, 'Ce que tu portes', p.cle);
}
export function bullePiece(p, tete, cle) {
  const { nom, base, runes = [], emplacements = 0 } = p;
  const vides = emplacements - runes.length;
  const pied = [runes.length ? `Rune${runes.length > 1 ? 's' : ''} : ${runes.map((r) => mot(`r:${r.nom}`, e(r.nom)) + (r.liee ? ' (prise pour toujours)' : '')).join(', ')}` : '', vides > 0 ? pl(vides, 'emplacement vide', 'emplacements vides') : ''].filter(Boolean).join('. ');
  return bulle({ tete, nom: nom || base, base: nom ? base : '', rarete: RARETES[p.rarete] || 'normal', icone: p.icone, lignes: lignesPortees(p), pied, cle });
}
const bulleVisee = (x) => (x.genre === 'objet' || x.cible?.length ? bulle({ tete: 'Ce qu’il te faut', nom: x.exemple || x.titre, base: x.base, rarete: x.genre === 'unique' ? 'unique' : 'rare', icone: x.icone, lignes: x.cible, cle: cleAchat(x), pied: x.genre === 'objet' ? 'S’il est parti, prends-en un du même niveau.' : '' }) : '');
export const face = (...bulles) => { const l = bulles.filter(Boolean); return l.length ? `<div class="face${l.length > 1 ? '' : ' seul'}">${l.join('')}</div>` : ''; };
// Ce qu'on peut faire d'une pièce : le même en-tête sur chacun de ces écrans.
export function tetePiece(c, place, actif) {
  const cherche = PIECES[place] && c.r?.pieces?.[place] ? [['mieux', 'Chercher mieux', `?vue=mieux&piece=${place}`]] : [];
  const verbes = [['ameliorer', 'Améliorer', `?piece=${place}`], ...cherche, ['rune', 'Rune', `?question=rune&piece=${place}`], ['craft', 'Crafter', `?question=craft&piece=${place}`],
    ['comparer', 'Comparer un objet', `?vue=objet&piece=${place}${c.objet.id ? `&vu=${c.objet.id}` : ''}`]];
  return `<header class="A-tete"><h2>${CASES[place]}</h2><nav class="verbes" aria-label="Que faire de cette pièce">${verbes.map(([k, t, ou]) => (k === actif ? `<a class="actif" aria-current="page">${t}</a>` : vers(c.adresse + ou, t))).join('')}</nav>${vers(c.adresse, 'Toute la liste', 'texte')}</header>`;
}

function piece(c) {
  const { place } = c.vue;
  const x = c.liste.find((y) => y.id === c.vue.achat) || (place && premier(c, place));
  const porte = Object.hasOwn(CASES, place || '');
  const nom = porte ? CASES[place] : c.gemmes?.[place]?.nom || x?.titre;
  const haut = `${bandePiece(c)}${porte ? tetePiece(c, place, 'ameliorer') : tete(e(nom), vers(c.adresse, 'Toute la liste', 'texte'))}`;
  const bas = demander(c, porte ? `piece-${place}` : 'acheter', porte ? '' : e(nom));
  return `${haut}${x ? unAchat(c, x, porte, nom) : sansAchat(c, place, porte)}${bas}`;
}
export const ecartee = ([sorte, r]) => `<section class="calme-p"><h3>${e(r.titre)}</h3><p>Je ne te le propose plus : ${RAISONS[r.raison]}.</p><div class="actes">${bouton('Remettre dans ma liste', 'second', poste('remettre', sorte))}</div></section>`;
function sansAchat(c, place, porte) {
  const refus = Object.entries(c.refus || {}).find(([f, r]) => !r.remis && c.r.etapes.some((y) => y.place === place && y.id && famille(y.id) === f));
  const bulles = porte ? face(bullePortee(c, place)) : '';
  if (refus) return `${ecartee(refus)}${bulles}`;
  // Le trade muet sur certaines pièces : « rien ne vaut l'achat » serait peut-être faux.
  if (c.r.partiel) return `<section class="calme-p"><h3>Rien à te proposer ici pour l’instant</h3><p>${e(c.r.partiel)}</p></section>${bulles}`;
  return `<section class="calme-p"><h3>Rien ne vaut l’achat ici</h3><p>Avec ${e(c.r.budget.texte)}, ta monnaie rapporte plus ailleurs.${porte ? ` Garde ${LE[place]}.` : ''}</p>${porte && PIECES[place] && c.r.pieces?.[place] ? `<div class="actes">${vers(`${c.adresse}?vue=mieux&piece=${place}`, 'Chercher mieux', 'second')}</div>` : ''}</section>${bulles}`;
}
function unAchat(c, x, porte, nom) {
  const f = c.fait(x);
  const objet = x.genre === 'objet';
  const n = c.suivante;
  const titre = objet || x.titre === nom ? '' : `<h3 class="gros">${e(x.titre)}</h3>`;
  const suite = objet ? '' : `<p class="suite-p">${e(detail(x))}</p>`;
  const rune = x.rune && !f ? `<p class="suite-p">Ensuite : ${x.ouvre ? `ouvre ${pl(x.ouvre, 'emplacement', 'emplacements')}, puis ` : ''}pose ${x.rune.nombre} ${e(x.rune.nom)}. ${x.rune.compris ? 'C’est dans le prix.' : `Compte ${e(x.rune.prix)}.`}</p>` : objet && !x.rune && detail(x) ? `<p class="suite-p">${e(detail(x))}</p>` : '';
  const portes = porte ? bullePortee(c, x.place) : '';
  return `${titre}<div class="A-verdict"><div>${gains(x.gain)}</div>${prixDe(c, x)}</div>${f ? '' : marque(c, x)}${attention(x)}${agir(c, x)}
${n && x !== n && !f ? `<p class="ordre">C’est ton achat ${c.rang(x)} sur ${c.liste.length}. ${vers(c.lienDe(n), `D’abord : ${e(n.titre)}, ${e(n.prix.texte)}`, 'lien')}</p>` : ''}
${suite}${face(portes, f && ['objet', 'unique'].includes(x.genre) ? '' : bulleVisee(x))}${!portes && x.remplace && !f ? `<p class="suite-p">À la place de ${e(x.remplace)}.</p>` : ''}${rune}`;
}

// ---------- 3. Talents, en liste : jamais de carte de l'arbre
function talents(c) {
  const place = c.points.length && !c.pointLibre;
  const n = somme(c.points, (t) => t.points);
  const seul = c.pointLibre && c.points.length === 1;
  const place1 = bouton('C’est placé', 'plein', poste('fait', 'talents', { fait: '1' }));
  const gain = (t) => [t.gain || []].flat().map((g) => (/^[+−-]/.test(g) ? gains([g]) : `<small>${e(g)}</small>`)).join('');
  const ligne = (t, classe, dit) => `<li class="${classe}"><em>${dit}</em><div><b>${mot(cleTalent(t), e(t.nom))}${t.points > 1 ? `, ${t.points} fois` : ''}</b><span${sur(cleTalent(t))}>${e(effet(t))}</span>${t.chemin ? `<small>${e(t.chemin)}</small>` : ''}${t.retirer ? `<small>À la place de ${e(t.retirer)}</small>` : ''}${gain(t)}${t.or ? `<small>${nb(t.or)} d’or</small>` : ''}</div>${seul && t === c.points[0] ? place1 : ''}</li>`;
  const apres = regrouper(c.r.talents.filter((t) => t.quand !== 'maintenant'));
  const gratuits = c.r.rappels || [];
  return `${bandePiece(c)}${tete(c.pointLibre ? (n > 1 ? 'Place tes points' : 'Place ton point') : 'Tes prochains points', vers(c.adresse, 'Toute la liste', 'texte'))}
<p class="gros-p">${c.pointLibre ? `Tu as ${pl(n, 'point libre', 'points libres')}. ${n > 1 ? 'Prends-les dans cet ordre.' : ''}` : place ? 'C’est placé. Voici la suite.' : apres.length ? 'Tu n’as aucun point libre. Prends-les dans cet ordre.' : 'Tu n’as aucun point libre, et rien à prévoir pour l’instant.'}</p>
<ol class="talents">${c.points.map((t) => ligne(t, place ? 'pris' : 'un', place ? 'placé' : 'maintenant')).join('')}${apres.map((t, i) => ligne(t, i || c.points.length ? '' : 'un', e(t.quand))).join('')}</ol>
${c.pointLibre ? `${gains(c.r.gain_talents)}${seul ? '' : `<div class="actes">${place1}</div>`}` : place ? `<div class="actes">${bouton('Annuler', 'texte', poste('fait', 'talents', { fait: '0' }))}</div>` : ''}
${gratuits.length ? `<section class="A-prochain sans-img"><div class="A-dire"><h2>Gratuit, et pas encore pris</h2>${gratuits.map((x) => `<p>${e(x)}</p>`).join('')}</div><div class="A-prix"><span class="prix grand">gratuit</span></div>${ouAscendance(c) ? `<div class="actes">${vers(ouAscendance(c), 'Où prendre ces points', 'plein')}</div>` : ''}</section>` : ''}${demander(c, 'talents')}`;
}

// ---------- la bourse, en haut de tous les écrans
const saisi = (n) => dec(n, 2);
const nombre = (v) => Number(v.replace(/\s/g, '').replace(',', '.')) || 0;
export function bourse(c, dessous = '') {
  const champ = (k, v, nom, icone, vide = '0', un = nom, monnaie = '') => `<label class="champ">${icone ? img(icone).replace('<img', `<img${sur(monnaie && `m:${monnaie}`)}`) : ''}<input name="${k}" inputmode="decimal" autocomplete="off" maxlength="9" value="${e(v)}" placeholder="${vide}" style="--l:${Math.max(1.4, v.length + 0.4)}" aria-label="${nom}"><span data-un="${un}" data-des="${nom}">${nombre(v) < 2 ? un : nom}</span></label>`;
  return `<form class="bourse-form" method="post" action="${c.adresse}" data-bourse><div class="bourse" role="group" aria-label="Mon budget">${dessous ? '' : '<b class="nom">Mon budget</b>'}${MONNAIES.map(([k, un, nom, ic]) => champ(k, c.budget[k] ? saisi(c.budget[k]) : '', nom, c.icones?.[ic], '0', un, ic)).join('')}${champ('or', c.budget.or == null ? '' : nb(c.budget.or), 'd’or', null, '?')}</div>${dessous}</form>`;
}

// ---------- l'écran demandé : { ecran: 'acheter' | 'piece' | 'talents', place, achat }
export const corps = (c) => (c.r && c.vue.ecran === 'piece' ? piece(c) : c.r && c.vue.ecran === 'talents' ? talents(c) : acheter(c));

// Sous « Acheter », dans la barre : la réponse du moment.
export function resume(c) {
  if (c.demande) return c.demande.muet ? 'Le Mac ne répond pas' : 'Calcul en cours';
  if (c.erreur?.code === 'acces') return 'Perso à relier';
  if (!c.r) return c.erreur ? 'Calcul arrêté' : 'Dis ta monnaie';
  if (!c.r.etapes.length) return 'Rien aujourd’hui';
  if (!c.liste.length) return 'Liste vide';
  return c.restent.length ? `${pl(c.restent.length, 'achat', 'achats')}, ${enMonnaie(cher(c.restent), c.r.cours)}` : 'Tout est fait';
}
// Le titre de la fenêtre : il le voit depuis le jeu sans l'ouvrir.
export function titre(c) {
  if (c.demande) return c.demande.muet ? 'Le Mac ne répond pas' : 'Calcul en cours…';
  if (c.erreur) return ARRETS[c.erreur.code]?.[0] || ARRETS.calcul[0];
  if (!c.r) return 'Path of Exile';
  const n = c.restent.length + (c.pointLibre ? 1 : 0);
  return n ? `Prêt : ${pl(n, 'chose', 'choses')} à faire` : 'Prêt : rien à faire';
}

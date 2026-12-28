// Ce que tous les écrans de l'espace Path of Exile partagent : écrire un nombre, une heure, un prix, un objet du jeu.
// Aucun calcul sur le perso ou les prix : tout vient du contrat (gaming/poe2/upgrade/CONTRAT.md, côté Jarvis).

import { echapper as e } from '../vues.mjs';

export { e };
export const nb = (n) => Math.round(n).toLocaleString('fr-FR').replace(/\s/g, '\u202f');
export const dec = (n, d = 1) => Number(n).toLocaleString('fr-FR', { maximumFractionDigits: d });
export const pl = (n, un, des) => `${n} ${n > 1 ? des : un}`;

const FUSEAU = 'Europe/Paris';
const jour = (d) => d.toLocaleDateString('fr-CA', { timeZone: FUSEAU });
const heure = (d) => d.toLocaleTimeString('fr-FR', { timeZone: FUSEAU, hour: '2-digit', minute: '2-digit' }).replace(':', 'h');
// « à 16h57 », « hier à 16h57 », « le 24 décembre à 16h57 »
export function quand(iso, maintenant) {
  const d = new Date(iso);
  if (jour(d) === jour(maintenant)) return `à ${heure(d)}`;
  if (jour(d) === jour(new Date(maintenant - 864e5))) return `hier à ${heure(d)}`;
  return `le ${d.toLocaleDateString('fr-FR', { timeZone: FUSEAU, day: 'numeric', month: 'long' })} à ${heure(d)}`;
}

// Espaces insécables : « 34 % », « 2 divines », « 47 002 » ne se coupent pas en bout de ligne.
export const typo = (html) => html
  .replace(/ ([:;?!»%])/g, '\u00a0$1').replace(/« /g, '«\u00a0')
  .replace(/(\d) (divines?|exaltés?|chaos|d’or)(?![\p{L}])/gu, '$1\u00a0$2').replace(/(\d) (\d{3})(?!\d)/g, '$1\u202f$2')
  .replace(/ (I{1,3}|IV|V)(?=[\s<.,)])/g, '\u00a0$1');

// L'infobulle du jeu sur un élément : sa clé dans les fiches (bulles.mjs). Sans fiche connue, l'attribut est retiré avant l'envoi.
export const sur = (cle) => (cle ? ` data-i="${e(cle)}"` : '');
export const mot = (cle, html) => (cle ? `<x-i${sur(cle)}>${html}</x-i>` : html);

export const MONNAIES = [['divine', 'divine', 'divines', 'Divine Orb'], ['chaos', 'chaos', 'chaos', 'Chaos Orb'], ['exalte', 'exalté', 'exaltés', 'Exalted Orb']];
export const img = (src, alt = '') => (src ? `<img src="${e(src)}" alt="${e(alt)}" draggable="false">` : '');

// Un prix du contrat est un texte prêt : « 13 chaos ». On met seulement l'image de la monnaie devant.
export function prix(texte, icones, classe = '') {
  const [, n, unite] = /^([\d\s,.]+?)\s(\D+)$/.exec(texte) || [];
  const m = unite && MONNAIES.find(([, un, des]) => unite === un || unite === des);
  return `<span class="prix ${classe}"${m ? sur(`m:${m[3]}`) : ''}>${m ? `${img(icones?.[m[3]])}<b>${e(n)}</b> ${e(unite)}` : e(texte)}</span>`;
}

const perte = (g) => /^[−-]/.test(g);
export const gains = (l) => (l?.length ? `<ul class="gains">${l.map((g) => `<li class="${perte(g) ? 'moins' : 'plus'}">${e(g).replace(/^([+−-]\d[\d\s]*(?:[.,]\d+\s*)?%?)/, '<b>$1</b>')}</li>`).join('')}</ul>` : '');
export const gainCourt = (l) => (l?.length ? `<span class="${perte(l[0]) ? 'moins' : 'plus'}">${e(l[0].replace(' de dégâts sur un boss', ' boss'))}</span>` : '');

export const RARETES = { Rare: 'rare', Unique: 'unique', Magic: 'magique', Normal: 'normal' };
// Un objet, montré comme le jeu le montre. `lignes` : du texte, ou { texte, classe }. `cle` : son infobulle, avec les paliers.
export function bulle({ nom, base, rarete, icone, lignes = [], tete, pied, cle }) {
  const li = lignes.filter(Boolean).map((l) => (l.texte ? `<li class="${l.classe}">${e(l.texte)}</li>` : `<li>${e(l)}</li>`)).join('');
  return `<section class="objetjeu ${rarete}"${sur(cle)}>${tete ? `<p class="tete">${tete}</p>` : ''}<header>${img(icone)}<div><h3>${e(nom)}</h3>${base ? `<p>${e(base)}</p>` : ''}</div></header>${li ? `<ul>${li}</ul>` : ''}${pied ? `<footer>${pied}</footer>` : ''}</section>`;
}

export const tete = (titre, retour = '') => `<header class="A-tete"><h2>${titre}</h2>${retour}</header>`;
// Un lien qui change d'écran sans recharger la page (coquille.mjs) ; sans script, c'est un lien.
export const vers = (href, texte, classe = '', plus = '') => `<a class="${classe}" href="${e(href)}" data-vue ${plus}>${texte}</a>`;

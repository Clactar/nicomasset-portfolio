// Les infobulles du jeu, côté serveur : quel élément a une fiche, et laquelle.
//
// Le module qui les affiche (bulles/bulles.js et .css) est la copie exacte de celui du guide, dans Jarvis (gaming/poe2/guide-suivre/) :
// il se change là-bas. Les fiches, le glossaire et les cadres du jeu sont privés : Jarvis les envoie (PUT /admin/api/poe/bulles),
// ils vivent sur le volume et la page les charge une fois, après s'être affichée.
//
// Un écran pose `data-i="clé"` partout où une fiche est possible : o: pièce portée, e: achat conseillé, x: objet trouvé, v: annonce de « Chercher mieux », g: gemme, t: talent,
// r: rune, c: charme, m: monnaie, k: mot du glossaire. `lier` passe derrière : il retire les clés sans fiche et relie les noms du jeu cités dans les phrases.

import crypto from 'node:crypto';
import zlib from 'node:zlib';

export const AUCUNE = { cle: '', gz: null, cles: new Set(), noms: new Map(), objets: {} };
const objet = (x) => Boolean(x) && typeof x === 'object' && !Array.isArray(x);

// Ce que Jarvis envoie. `noms` et `objets` ne servent qu'ici ; le reste part au navigateur.
export function lireBulles(octets) {
  if (!octets) return AUCUNE;
  const { noms, objets, ...page } = JSON.parse(octets.toString('utf8'));
  if (![noms, objets, page.fiches, page.def, page.mots].every(objet) || typeof page.cadres !== 'string') throw new Error('fiches, def, mots, cadres, noms et objets sont attendus');
  return { cle: crypto.createHash('sha256').update(octets).digest('hex').slice(0, 24), gz: zlib.gzipSync(JSON.stringify(page)), cles: new Set(Object.keys(page.fiches)), noms: new Map(Object.entries(noms)), objets };
}

// La fiche du dernier calcul ; à défaut celle du guide, si c'est encore la même pièce, ligne pour ligne.
const nu = (t) => t.replace(/\[([^\]|]+)(?:\|([^\]]+))?\]/g, (_, a, b) => b || a);
function ficheDe(p, objets) {
  if (p.fiche) return p.fiche;
  const f = Object.hasOwn(objets, `${p.nom}|${p.base}`) && objets[`${p.nom}|${p.base}`];
  if (!f) return null;
  const dites = new Set(f.b.flat().map(([, t]) => nu(t)));
  return (p.lignes || []).every((l) => dites.has(l)) ? f : null;
}
export function siennes({ r, objet: trouve, mieux }, { objets }) {
  const f = {};
  const noms = new Map();
  for (const [place, p] of Object.entries(r?.pieces || {})) {
    f[`o:${place}`] = ficheDe(p, objets);
    if (p.nom) noms.set(p.nom, `o:${place}`);
  }
  for (const x of r?.etapes || []) f[`e:${x.id || `e${x.rang}`}`] = x.fiche;
  for (const [place, { resultat: m }] of Object.entries(mieux?.resultats || {})) [...(m.mieux || []), ...(m.reste || [])].forEach((x, i) => { f[`v:${place}:${i}`] = x.fiche; });
  const o = trouve?.resultat;
  if (o?.objet) f['x:trouve'] = o.objet.fiche;
  if (o?.le_tien) f['x:tien'] = ficheDe(o.le_tien, objets);
  return { fiches: Object.fromEntries(Object.entries(f).filter(([, x]) => x)), noms };
}

const MOT = /(?:[\p{L}\d]|['’-]|&#39;)+/gu;
const ELISION = /^(?:[cdjlmnst]|qu)(?:['’]|&#39;)(?=\p{Lu})/iu;
const LONGUEUR = 7;
// Le plus long nom connu à partir de chaque majuscule : « Withering Presence » avant « Presence ».
function nommer(texte, cleDe, poser) {
  const mots = [...texte.matchAll(MOT)].map((m) => {
    const d = m.index + (ELISION.exec(m[0])?.[0].length || 0);
    const f = m.index + m[0].length;
    return { d, f, n: texte.slice(d, f).replace(/’|&#39;/g, "'") };
  });
  let sortie = '';
  let ecrit = 0;
  for (let i = 0; i < mots.length; i++) {
    if (!/^\p{Lu}/u.test(mots[i].n)) continue;
    let nom = '';
    let trouve = null;
    for (let j = i; j < Math.min(mots.length, i + LONGUEUR); j++) {
      if (j > i && !/^[ \u00a0]$/.test(texte.slice(mots[j - 1].f, mots[j].d))) break;
      nom += (j > i ? ' ' : '') + mots[j].n;
      const cle = cleDe(nom);
      if (cle) trouve = { cle, j };
    }
    if (!trouve) continue;
    const { d } = mots[i];
    const { f } = mots[trouve.j];
    sortie += texte.slice(ecrit, d) + poser(trouve.cle, texte.slice(d, f));
    ecrit = f;
    i = trouve.j;
  }
  return sortie + texte.slice(ecrit);
}

const SEULES = /^(?:img|input|br|hr|meta|link)$/;
const MUETTES = /^(?:button|textarea|label|summary|script)$/;
const lu = (t) => t.replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const ecrit = (t) => t.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
// Rend l'écran relié et les seules fiches de son perso qu'il cite. Les noms se cherchent hors des boutons, et jamais dans un élément qui a déjà sa fiche.
export function lier(html, bulles, perso) {
  const fiches = {};
  const connue = (cle) => {
    if (bulles.cles.has(cle)) return true;
    if (!Object.hasOwn(perso.fiches, cle)) return false;
    fiches[cle] = perso.fiches[cle];
    return true;
  };
  const cleDe = (nom) => { const cle = perso.noms.get(nom) || bulles.noms.get(nom); return cle && connue(cle) ? cle : null; };
  const pile = [];
  const dans = () => pile.at(-1) || { muet: false, lien: false };
  const morceaux = html.split(/(<[^>]*>)/).map((x) => {
    if (x[0] !== '<') return !x.trim() || dans().muet || dans().bouton ? x : nommer(x, cleDe, (cle, t) => `<x-i data-i="${ecrit(cle)}"${dans().lien ? '' : ' tabindex="0"'}>${t}</x-i>`);
    const [, ferme, balise] = /^<(\/?)([a-z][a-z0-9-]*)/i.exec(x) || [];
    if (!balise) return x;
    if (ferme) {
      let p;
      do p = pile.pop(); while (p && p.balise !== balise);
      return p?.nue ? '' : x;
    }
    const ici = dans();
    const lien = ici.lien || balise === 'a' || balise === 'button';
    let fiche = false;
    const rendu = x.replace(/ data-i="([^"]*)"/, (attribut, cle) => {
      fiche = connue(lu(cle));
      return fiche ? `${attribut}${lien ? '' : ' tabindex="0"'}` : '';
    });
    const nue = balise === 'x-i' && !fiche;
    // Un lien habillé en bouton met son texte en ligne lui-même : le couper en morceaux le décalerait.
    if (!SEULES.test(balise) && !x.endsWith('/>')) pile.push({ balise, lien, nue, muet: ici.muet || fiche || MUETTES.test(balise), bouton: balise === 'a' && / class="[^"]+"/.test(x) });
    if (nue) return '';
    return fiche ? rendu.replace(/ title="[^"]*"/, '') : rendu;
  });
  return { html: morceaux.join(''), fiches };
}

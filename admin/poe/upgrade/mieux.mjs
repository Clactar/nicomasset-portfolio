// « Chercher mieux », pour une pièce portée : le Mac pose chaque annonce sur son perso et la mesure (CONTRAT.md, « Chercher mieux »).
// Aucune note ici, aucun classement : l'écran montre ce que la mesure a gardé, dans son ordre, et dit pourquoi les autres sont écartées.

import { e, nb, dec, pl, quand, prix, gains, mot, sur } from '../commun.mjs';
import { LE, demander } from '../demander.mjs';
import { enExaltes, monnaieTexte } from './etat.mjs';
import { ARRETS, VIEUX_MS, bandePiece, bouton, enMonnaie, tetePiece } from './ecran.mjs';

const MOTS = {
  arme: ['bâton', 'bâtons', 'le tien'], casque: ['tiare', 'tiares', 'la tienne'], focus: ['focus', 'focus', 'le tien'], corps: ['robe', 'robes', 'la tienne'],
  amulette: ['amulette', 'amulettes', 'la tienne'], anneau2: ['anneau', 'anneaux', 'le tien'], gants: ['paire de gants', 'paires de gants', 'les tiens'],
  ceinture: ['ceinture', 'ceintures', 'la tienne'], bottes: ['paire de bottes', 'paires de bottes', 'les tiennes'],
};
const REFUS = {
  résistances: 'il te manquerait des résistances', mana: 'ta mana ne tiendrait plus', attributs: 'il te manquerait des attributs', esprit: 'il te manquerait de l’esprit',
};
const PREMIERES = 5;

const signe = (n, d = 0) => `${n < 0 ? '−' : '+'}${d ? dec(Math.abs(n), d) : nb(Math.abs(n))}`;
const lancer = (place, texte, classe, inactif) => bouton(texte, classe, `data-mieux="${place}"${inactif ? ' disabled' : ''}`);

function change(x, moi) {
  const mana = x.mana - moi.mana;
  return [
    Math.abs(x.gain) >= 0.1 && `${signe(x.gain, 1)} % de puissance, environ`,
    Math.abs(x.boss) >= 0.1 && `${signe(x.boss, 1)} % de dégâts sur un boss`,
    x.es && `${signe(x.es)} de bouclier`,
    mana && `${signe(mana)} de mana par seconde`,
    x.rarete && `${signe(x.rarete)} % de Rarity of Items`,
  ].filter(Boolean);
}
const cout = (c, x) => `<div class="A-prix">${prix(enMonnaie(x.ex, c.r.cours), c.icones, 'grand')}<span class="or">${x.or_ == null ? 'or à confirmer' : x.or_ ? `${nb(x.or_)} d’or` : 'sans or'}</span></div>`;
function annonce(c, r, x, i) {
  const cle = `v:${c.vue.place}:${i}`;
  const or = c.budget.or != null && x.or_ > c.budget.or ? `<p class="coupure">Il te manque ${nb(x.or_ - c.budget.or)} d’or pour l’acheter.</p>` : '';
  return `<section class="A-prochain sans-img"><div class="A-dire"><h2>${mot(cle, e(x.nom || x.base))}</h2>${x.nom ? `<p class="jeu rare">${mot(cle, e(x.base))}</p>` : ''}${gains(change(x, r.moi))}<p>Tes résistances avec : ${x.res.map((n) => Math.round(n)).join(', ')}.</p></div>${cout(c, x)}${or}<div class="actes"><a class="${i ? 'second' : 'plein'}" href="${e(x.lien)}" target="_blank" rel="noopener noreferrer">Voir en vente</a></div></section>`;
}
const raison = (x) => (x.refus ? REFUS[x.refus] || x.refus : x.gain > 0 ? `presque pareil, ${signe(x.gain, 1)} %` : x.gain < 0 ? `moins bien, ${signe(x.gain, 1)} %` : 'pareil');
function ecartees(c, r) {
  if (!r.reste.length) return '';
  const n = r.mieux.length;
  return `<details class="change" id="ecartees-mieux"><summary class="lien">Pourquoi pas ${n ? 'les autres' : 'celles-là'}</summary><ul class="ecartees">${r.reste.map((x, i) => `<li><span${sur(`v:${c.vue.place}:${n + i}`)}><b>${e(x.nom || x.base)}</b>, ${e(enMonnaie(x.ex, c.r.cours))} : ${e(raison(x))}.</span></li>`).join('')}</ul></details>`;
}

function reponse(c, m) {
  const { resultat: r } = m;
  const { place } = c.vue;
  const [un, des, tien] = MOTS[place];
  const n = r.mieux.length;
  const essais = r.mesures ? `${pl(r.mesures, 'annonce essayée', 'annonces essayées')} sur ton perso` : 'Aucune annonce à essayer';
  const coupe = r.incomplet ? ' Le site de trade a coupé en route : il en reste que je n’ai pas lues.' : '';
  const dit = n ? `${essais}. ${n > 1 ? 'La meilleure est en premier.' : ''}` : `${essais}${r.mesures ? `, aucune ne fait vraiment mieux que ${tien}` : ' à ce prix'}. Garde ${tien}.`;
  const cartes = r.mieux.map((x, i) => annonce(c, r, x, i));
  return `<section class="coin ${n ? 'mieux' : 'pareil'}" role="status"><h2>${n ? `${pl(n, un, des)} ${n > 1 ? 'font' : 'fait'} mieux que ${tien}` : 'Rien de mieux à ce prix'}</h2><p class="gros-p">${dit}${coupe}</p></section>
${cartes.slice(0, PREMIERES).join('')}${cartes.length > PREMIERES ? `<details class="change" id="suite-mieux"><summary class="lien">Voir les ${cartes.length - PREMIERES} suivantes</summary>${cartes.slice(PREMIERES).join('')}</details>` : ''}
${ecartees(c, r)}<p class="bilan">Cherché ${quand(m.recu_le, c.maintenant)}, avec ${e(m.avec)}.</p><div class="actes">${lancer(place, 'Chercher à nouveau', 'second', occupe(c))}</div>`;
}

const occupe = (c) => Boolean(c.demande || (c.mieux.demande && !c.mieux.demande.muet));
const arret = (place, titre, texte, geste, inactif) => `<section class="arret" role="status"><h2>${titre}</h2><p>${e(texte)}</p><div class="actes">${lancer(place, geste, 'plein', inactif)}</div></section>`;
function rate(c, { code, texte }) {
  const [titre, defaut, geste] = ARRETS[code] || ARRETS.calcul;
  return arret(c.vue.place, code === 'prix' ? 'Le site de trade fait patienter' : titre, code === 'acces' ? defaut : texte || defaut, geste, occupe(c));
}
function accueil(c) {
  const { place } = c.vue;
  const [, des, tien] = MOTS[place];
  const d = c.mieux.demande;
  const attend = c.demande ? 'Ta liste se termine d’abord.' : d && !d.muet ? `Je cherche d’abord pour ${LE[d.place]}.` : '';
  const bourse = enExaltes(c.budget, c.r.cours) >= 1;
  return `<section class="attente"><p>J’essaie sur ton perso des ${des} en vente, et je te montre seulement ce qui fait vraiment mieux que ${tien}.</p><p>${bourse ? `Avec ${e(monnaieTexte(c.budget))}.` : 'Écris d’abord ton budget en haut.'}${attend ? ` ${attend}` : ''}</p><div class="actes">${lancer(place, 'Chercher mieux', 'plein', !bourse || attend)}</div></section>`;
}
function enCours(d) {
  const dites = d.avancement.length ? d.avancement : ['J’attends le Mac'];
  return `<section class="attente"><h2>Je cherche mieux que ${MOTS[d.place][2]}</h2><p>Avec ${e(d.texte)}. Compte 15 à 35 secondes : la réponse s’affiche ici toute seule.</p><ol aria-live="polite">${dites.map((t, i) => `<li class="${i < dites.length - 1 ? 'fait' : 'encours'}">${e(t)}</li>`).join('')}</ol><div class="actes">${lancer(d.place, 'Recherche en cours', 'plein', true)}</div></section>`;
}

const derniere = (c) => { const m = c.mieux.resultats[c.vue.place]; return m && c.maintenant - new Date(m.recu_le) < VIEUX_MS ? m : null; };
export function mieux(c) {
  const { place } = c.vue;
  const d = c.mieux.demande?.place === place ? c.mieux.demande : null;
  const m = derniere(c);
  const corps = d?.muet ? arret(place, 'Le Mac ne répond pas', 'Il est sans doute en veille. Réveille-le, puis recommence.', 'Recommencer') : d ? enCours(d) : !m ? accueil(c) : m.resultat.etat === 'erreur' ? rate(c, m.resultat.erreur || {}) : reponse(c, m);
  // L'accès perdu se dit une fois : ici en grand, ailleurs dans la bande.
  const dit = !d && m?.resultat.erreur?.code === 'acces';
  return `${dit ? '' : bandePiece(c)}${tetePiece(c, place, 'mieux')}${corps}${demander(c, `piece-${place}`)}`;
}
// Le titre de la fenêtre se lit depuis le jeu.
export function titreMieux(c) {
  const { place } = c.vue;
  const d = c.mieux.demande?.place === place ? c.mieux.demande : null;
  if (d) return d.muet ? 'Le Mac ne répond pas' : 'Je cherche…';
  const r = derniere(c)?.resultat;
  if (!r) return 'Chercher mieux';
  return r.etat === 'erreur' ? 'Recherche arrêtée' : r.mieux.length ? `${pl(r.mieux.length, 'pièce fait', 'pièces font')} mieux` : 'Rien de mieux à ce prix';
}

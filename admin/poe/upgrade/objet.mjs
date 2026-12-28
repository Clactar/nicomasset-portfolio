// « Objet trouvé » : il appuie, retourne dans le jeu sur l'objet, et le verdict s'affiche seul (CONTRAT.md, « Objet trouvé »).
// La fenêtre est à côté du jeu : la phrase à suivre et le verdict se lisent du coin de l'œil. Les phrases arrivent prêtes.

import { e, nb, prix, bulle, tete, vers, RARETES } from '../commun.mjs';
import { LE, demander } from '../demander.mjs';
import { ARRETS, bouton, bullePiece, face, importer, poste, relire, tetePiece } from './ecran.mjs';

const RETOURNE = 'Retourne dans le jeu et reste une seconde sur l’objet';
const SANS_ARTICLE = { amulette: 'la', anneau1: 'le', anneau2: 'le' };
const pronom = (place) => SANS_ARTICLE[place] || LE[place]?.split(' ')[0] || 'le';
const MANQUE = { objet: 'Objet pas lu' };

const lire = (texte, classe) => bouton(texte, classe, 'data-objet');
// La fenêtre du Mac n'ouvre pas de choix de fichier : une capture s'y colle.
const coller = (c) => `<details class="change coller" id="coller"><summary class="lien">Coller un texte ou une capture</summary><form method="post" action="${e(c.adresse.replace(/upgrade$/, 'objet'))}" data-coller><label for="colle">Le texte copié sur le site de trade${c.fenetre ? ', ou une capture (⌘V)' : ''}</label><textarea id="colle" name="texte" rows="4" required maxlength="8000"></textarea><div class="actes"><button class="second" type="submit">Comparer</button>${c.fenetre ? '' : '<label class="second fichier">Choisir une capture<input type="file" name="capture" accept="image/*" class="cache"></label>'}</div></form></details>`;

const accueil = (c) => `<section class="attente"><p>Appuie, retourne dans le jeu et reste sur l’objet : tu as 20 secondes. Je le compare à ce que tu portes et je te dis ici si tu le mets.</p><div class="actes">${lire('Lire l’objet dans le jeu', 'plein')}</div></section>${coller(c)}`;

const phrase = (d) => (d.attend ? 'Ta liste se termine d’abord' : d.avancement.at(-1) || (d.apporte ? 'Je lis l’objet' : RETOURNE));
function lecture(d) {
  const suite = d.attend ? 'Attends avant de retourner sur l’objet : je te le dis ici.' : d.apporte || d.avancement.length > 1 ? 'Encore quelques secondes.' : 'Tu as 20 secondes. La réponse s’affiche ici toute seule.';
  return `<section class="coin" role="status"><h2>${e(phrase(d))}</h2><p class="gros-p">${suite}</p></section>`;
}
const arret = (titre, texte, geste, dessous = '') => `<section class="arret" role="status"><h2>${titre}</h2><p>${e(texte)}</p>${dessous}<div class="actes">${lire(geste, 'plein')}</div></section>`;
function rate(c, { code, texte }) {
  const [titre, defaut] = ARRETS[code] || ARRETS.calcul;
  if (code === 'acces') return arret(titre, defaut, 'C’est importé, lis l’objet', importer(c));
  return `${arret(MANQUE[code] || titre, texte || defaut, 'Lire l’objet dans le jeu')}${coller(c)}`;
}

const valeur = (v) => (Array.isArray(v) ? v.map((x) => Math.round(x)).join(', ') : nb(v));
const mesures = (l) => (l.length ? `<table class="aa"><thead><tr><td></td><th scope="col">Porté</th><th scope="col">Trouvé</th><td></td></tr></thead><tbody>${l.map((m) => `<tr><th scope="row">${e(m.nom)}</th><td>${valeur(m.avant)}</td><td>${valeur(m.apres)}</td><td class="${{ mieux: 'plus', moins: 'moins' }[m.sens] || ''}">${e(m.ecart)}</td></tr>`).join('')}</tbody></table>` : '');

function mis(c, r, le) {
  const vendre = r.le_tien ? ` Vends ${e(r.le_tien.nom || r.le_tien.base)} à un marchand : ça te rend de l’or.` : '';
  const suite = c.demande
    ? `<p>Je relis ton perso. Ta liste arrive dans environ une minute.</p><div class="actes">${vers(c.adresse, 'Voir ma liste', 'plein')}</div>`
    : `<p>Équipe-${le} dans le jeu, puis relis ton perso : ta liste d’achats va changer.${vendre}</p><div class="actes">${c.r || c.erreur ? relire('Relire mon perso', 'plein') : vers(c.adresse, 'Faire ma liste', 'plein')}${bouton('Annuler', 'texte', poste('mets', c.objet.id))}</div>`;
  return `<div class="faite"><p class="ok">C’est noté, tu ${le} mets.</p>${suite}</div>`;
}
function vendre(c, v, le) {
  if (!v) return '';
  return `<div><h3>Si tu ${le} vends</h3>${v.prix ? prix(v.prix.texte, c.icones, 'grand') : ''}<p>${e(v.texte)}</p>${v.lien ? `<div class="actes"><a class="second" href="${e(v.lien)}" target="_blank" rel="noopener noreferrer">${e(v.lien_texte || 'Voir les prix')}</a></div>` : ''}</div>`;
}
function verdict(c, r) {
  const le = pronom(r.place);
  const { objet: o } = r;
  // Un objet pour plus tard (« Garde-la pour le niveau 82 ») ne se met pas aujourd'hui.
  const met = r.verdict === 'mieux' && !/^Garde/.test(r.titre) ? bouton(`Je ${le} mets`, 'plein', poste('mets', c.objet.id)) : '';
  const quand = r.verdict === 'moins' ? bouton(`Je ${le} mets quand même`, 'texte', poste('mets', c.objet.id)) : '';
  const cote = `${r.rune ? `<div><h3>${e(r.rune.titre)}</h3><p>${e(r.rune.texte)}</p></div>` : ''}${vendre(c, r.vente, le)}`;
  const trouve = bulle({
    cle: 'x:trouve',
    tete: 'L’objet trouvé', nom: o.nom || o.base, base: o.nom === o.base ? '' : o.base, rarete: RARETES[o.rarete] || 'normal',
    lignes: [o.bouclier == null ? null : `${nb(o.bouclier)} de bouclier`, ...o.lignes, o.corrompu ? { classe: 'moins', texte: 'Corrupted' } : null], pied: o.niveau ? `Niveau demandé : ${nb(o.niveau)}` : '',
  });
  return `<section class="coin ${e(r.verdict)}" role="status"><h2>${e(r.titre)}</h2><p class="gros-p">${e(r.dessous)}</p></section>
${r.doutes?.length ? `<div class="doutes" role="alert"><h3>Lecture incomplète</h3>${r.doutes.map((x) => `<p>${e(x)}</p>`).join('')}</div>` : ''}
${c.objet.mis ? mis(c, r, le) : `<div class="actes">${met}${lire('Lire un autre objet', met ? 'second' : 'plein')}${quand}</div>`}
${mesures(r.mesures)}${r.pourquoi ? `<p class="pq">${e(r.pourquoi)}</p>` : ''}${cote ? `<div class="deuxprix">${cote}</div>` : ''}
${face(r.le_tien ? bullePiece(r.le_tien, 'Ce que tu portes', 'x:tien') : '', trouve)}${coller(c)}`;
}

// Venu d'une pièce, il voit d'abord de quoi en comparer une ; `vu` est le verdict qui était déjà là.
export const montre = (o, vu) => Boolean(o?.resultat) && !o.demande && !(vu && vu === o.id);
export function objet(c) {
  const { demande: d, resultat: r } = c.objet;
  const vu = montre(c.objet, c.vue.vu);
  const corps = d?.muet ? `${arret('Le Mac ne répond pas', 'Il est sans doute en veille. Réveille-le, puis recommence.', 'Recommencer')}` : d ? lecture(d) : !vu ? accueil(c) : r.etat === 'ok' ? verdict(c, r) : rate(c, r.erreur || {});
  const haut = c.vue.piece ? tetePiece(c, c.vue.place || c.vue.piece, 'comparer') : d || vu ? '' : tete('Objet trouvé');
  return `${haut}${corps}${demander(c, 'objet', 'cet objet')}`;
}
export const resumeObjet = (c) => (c.objet.demande && !c.objet.demande.muet ? 'Lecture en cours' : 'Je le mets ?');
// Le titre de la fenêtre : le verdict se lit depuis le jeu.
export function titreObjet(c) {
  const { demande: d, resultat: r } = c.objet;
  if (d) return d.muet ? 'Le Mac ne répond pas' : phrase(d);
  if (!montre(c.objet, c.vue.vu)) return 'Objet trouvé';
  return r.etat === 'ok' ? r.titre : MANQUE.objet;
}

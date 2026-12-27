// Demander quelque chose à Atlas depuis l'écran qu'il regarde. La demande retient cet écran (`ecran`) : la réponse y revient,
// et Atlas sait de quoi il parle.

import { dateHeure } from '../vues.mjs';
import { e, tete, vers } from './commun.mjs';

export const LE = { arme: 'le bâton', casque: 'la tiare', focus: 'le focus', corps: 'la robe', amulette: 'l’amulette', anneau1: 'l’anneau de gauche', anneau2: 'l’anneau de droite', gants: 'les gants', ceinture: 'la ceinture', bottes: 'les bottes' };
const ATTENTE_LONGUE_MS = 20 * 60 * 1000;
const FRAICHE_MS = 24 * 3600 * 1000;

// Les questions dont l'écran n'existe pas encore : la demande à Atlas, déjà écrite, qu'il corrige et envoie.
export const QUESTIONS = {
  farmer: { titre: 'Farmer', sujet: 'quoi farmer', texte: 'Qu’est-ce que je farme avec mon perso, tel qu’il est aujourd’hui ?' },
  meurs: { titre: 'Je meurs', sujet: 'ce qui te tue', texte: 'Je meurs trop. Qu’est-ce qui me tue, et quelle est la réparation la moins chère ?\nÇa m’arrive surtout : ' },
  objet: { titre: 'Objet trouvé', sujet: 'un objet trouvé', texte: 'J’ai trouvé cet objet. Je le mets ou je le vends ?\n' },
  crafter: { titre: 'Crafter', sujet: 'le craft', texte: 'Qu’est-ce que je peux crafter moi-même pour moins cher que de l’acheter ?' },
  creer: { titre: 'Créer un build', sujet: 'un nouveau build', texte: 'Propose-moi trois pistes de build.\nMon idée : \nMon budget, en divines : \nCe que je refuse : ' },
};
const DE_PIECE = {
  rune: { titre: 'Rune', sujet: (p) => `la rune sur ${p}`, texte: (p) => `Quelle rune je mets sur ${p} ?` },
  craft: { titre: 'Crafter', sujet: (p) => `crafter ${p}`, texte: (p) => `Je peux crafter mieux que ce que je porte, pour ${p} ? Ou je l’achète ?` },
  comparer: { titre: 'Comparer un objet', sujet: (p) => `un objet à comparer avec ${p}`, texte: (p) => `Compare cet objet avec ${p} que je porte. Je le mets ou je le vends ?\n` },
};
const SUJETS = { acheter: 'ta liste d’achats', talents: 'tes talents', build: 'ce build' };

// « piece-corps », « rune-corps », « meurs » : ce que la demande retient. null : un écran qu'on ne connaît pas.
export function sujetDe(ecran) {
  if (Object.hasOwn(SUJETS, ecran)) return SUJETS[ecran];
  if (Object.hasOwn(QUESTIONS, ecran)) return QUESTIONS[ecran].sujet;
  const [, quoi, piece] = /^(piece|rune|craft|comparer)-([a-z0-9]+)$/.exec(ecran || '') || [];
  if (!piece || !Object.hasOwn(LE, piece)) return null;
  return quoi === 'piece' ? LE[piece] : DE_PIECE[quoi].sujet(LE[piece]);
}
export function question(cle, piece) {
  if (Object.hasOwn(QUESTIONS, cle)) return { ...QUESTIONS[cle], ecran: cle };
  if (!Object.hasOwn(DE_PIECE, cle) || !Object.hasOwn(LE, piece || '')) return null;
  const q = DE_PIECE[cle];
  return { titre: q.titre, sujet: q.sujet(LE[piece]), texte: q.texte(LE[piece]), ecran: `${cle}-${piece}`, piece };
}

// Pas encore relevée alors qu'elle devrait l'être.
export const attendue = (d, maintenant) => !d.transmise_le && maintenant - new Date(d.demandee_le) > ATTENTE_LONGUE_MS;
export function suivi(d, maintenant, fenetre) {
  if (d.faite_le) return `Fait le ${dateHeure(d.faite_le)}${d.reponse ? ` : ${e(d.reponse)}` : ''}`;
  if (d.transmise_le) return `Atlas y travaille depuis le ${dateHeure(d.transmise_le)}`;
  if (attendue(d, maintenant)) return `Pas encore partie chez Atlas : ${fenetre ? 'elle repart à ta prochaine visite' : 'le Mac est sans doute éteint, elle partira à son réveil'}`;
  return `Envoyée le ${dateHeure(d.demandee_le)}, Atlas la reçoit dans quelques minutes`;
}

// Une demande d'avant les écrans porte seulement sur son build.
export const surEcran = (d, build, ecran) => d.build === build && (d.ecran || 'build') === ecran;
const memes = (s, ecran) => s.demandes.filter((d) => surEcran(d, s.build.id, ecran)).reverse();
const action = (s) => `/admin/poe/b/${s.build.id}/demande`;

// En bas de presque tous les écrans. La dernière question posée ici reste visible, avec sa réponse, une journée.
export function demander(s, ecran, court) {
  const sujet = sujetDe(ecran);
  const [d] = memes(s, ecran);
  const montree = d && (!d.faite_le || s.maintenant - new Date(d.faite_le) < FRAICHE_MS);
  const form = `<form class="demander" id="q-form" method="post" action="${action(s)}" data-demande${montree ? ' hidden' : ''}><input type="hidden" name="ecran" value="${e(ecran)}"><label class="cache" for="q">Demande à Atlas</label><input id="q" name="texte" required maxlength="5000" autocomplete="off" placeholder="Une question sur ${e(court || sujet)} ?"><button class="second" type="submit">Envoyer</button></form>`;
  if (!montree) return form;
  const dit = d.faite_le
    ? `<div class="reponse"><p>Tu demandais : « ${e(d.texte)} »</p><p><b>Atlas :</b> ${e(d.reponse || 'c’est fait.')}</p></div>`
    : `<p>Sur <b>${e(sujet)}</b>, tu as demandé : « ${e(d.texte)} ». ${suivi(d, s.maintenant, s.fenetre)}. Sa réponse s’affichera ici.</p>`;
  return `<div class="demander envoye" id="q-dite">${dit}<button class="texte" type="button" data-bascule="q-form q-dite">Une autre</button></div>${form}`;
}

export function pageQuestion(s, q) {
  const passees = memes(s, q.ecran);
  return `${tete(q.titre, q.piece ? vers(`${s.adresse}?piece=${q.piece}`, `Revenir : ${LE[q.piece]}`, 'texte') : '')}
<p class="gros-p">Cet écran n’est pas encore prêt. En attendant, Atlas te répond lui-même : envoie-lui la question, corrigée comme tu veux. Sa réponse revient ici.</p>
<form class="question" method="post" action="${action(s)}" data-demande><input type="hidden" name="ecran" value="${e(q.ecran)}"><label class="cache" for="q">Ta question à Atlas</label><textarea id="q" name="texte" required maxlength="5000" rows="5">${e(q.texte)}</textarea><div class="actes"><button class="plein" type="submit">Envoyer à Atlas</button></div></form>
${passees.length ? `<h3>Tes questions</h3><ul class="demandes">${passees.map((d) => `<li class="${d.faite_le ? 'repondue' : d.transmise_le ? 'travail' : ''}"><b>« ${e(d.texte)} »</b><span>${suivi(d, s.maintenant, s.fenetre)}</span></li>`).join('')}</ul>` : ''}`;
}

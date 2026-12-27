// « Comment upgrade ? » : ce qu'il demande, ce que le Mac répond, ce qu'il a coché.
//
// Un état par build, dans poe/upgrade.json sur le volume :
//   demande  : la demande en cours, ou null. Le Mac la prend, dit où il en est, puis rend le résultat
//   resultat : le dernier bon résultat (CONTRAT.md, côté Jarvis) ; un calcul raté ne l'efface pas
//   faits    : les pas cochés de ce résultat ; un nouveau résultat repart de zéro
//   erreur   : pourquoi le dernier calcul a raté, ou null
//   budget   : la dernière somme demandée ; `comptes` : les pas cochés qu'elle a déjà payés

import crypto from 'node:crypto';
import { pas } from './ecran.mjs';

export const MUET_MS = 30 * 1000;
// Le Mac s'arrête de lui-même à trois minutes : au-delà, il s'est coupé en route et la demande est à reprendre.
export const PERDUE_MS = 4 * 60 * 1000;
const LIGNES_MAX = 30;
const MONNAIES = [['divine', 'divine', 'divines'], ['chaos', 'chaos', 'chaos'], ['exalte', 'exalté', 'exaltés']];

const nombre = (v) => {
  const n = Number.parseFloat(String(v ?? '').replace(/\s/g, '').replace(',', '.'));
  return n > 0 ? Math.min(n, 999999) : 0;
};
const enTexte = (b) =>
  MONNAIES.filter(([k]) => b[k]).map(([k, un, des]) => `${b[k].toLocaleString('fr-FR')} ${b[k] >= 2 ? des : un}`).join(' et ') || 'ta monnaie';

// Ce qu'il reste d'une somme après une dépense en exaltés : la petite monnaie part la première.
export function depenser(budget, exaltes, cours) {
  const b = { ...budget };
  let aPayer = exaltes;
  for (const [k, taux] of [['exalte', 1], ['chaos', cours?.chaos], ['divine', cours?.divine]]) {
    if (!taux || !b[k]) continue;
    const pris = Math.min(b[k] * taux, aPayer);
    b[k] = Math.round((b[k] - pris / taux) * 100) / 100;
    aPayer -= pris;
  }
  return b;
}
// La somme du jour : la dernière demandée, moins les achats cochés depuis.
function somme(e) {
  if (!e.budget || !e.resultat) return e.budget;
  const payes = pas(e.resultat).filter((p) => e.faits.includes(p.id) && !(e.comptes || []).includes(p.id));
  return depenser(e.budget, payes.reduce((t, p) => t + (p.prix?.exaltes || 0), 0), e.resultat.cours);
}

export function creerEtat({ lire, sauver, maintenant }) {
  const etats = lire() || {};
  const etat = (id) => (etats[id] ||= { demande: null, resultat: null, resultat_id: '', faits: [], comptes: [], erreur: null, budget: null });
  const depuis = (iso) => maintenant() - new Date(iso);
  const perdue = (d) => Boolean(d.prise_le) && depuis(d.prise_le) > PERDUE_MS;
  const enCours = (id) => Object.entries(etats).find(([, e]) => e.demande?.id === id);

  return {
    // Ce que l'écran lit.
    pour(build, icones) {
      const e = etat(build.id);
      const d = e.demande;
      const muet = d && (d.prise_le ? perdue(d) : depuis(d.demandee_le) > MUET_MS);
      return { build, icones, maintenant: maintenant(), resultat: e.resultat, resultat_id: e.resultat_id, faits: e.faits, erreur: e.erreur, budget: somme(e) || {}, demande: d && { ...d, muet } };
    },
    // Un second appui pendant un calcul ne lance rien. Sans somme envoyée (la fenêtre de Jarvis qui s'ouvre), la dernière sert ;
    // s'il n'y en a jamais eu, il n'y a rien à lancer.
    demander(id, f) {
      const e = etat(id);
      if (e.demande) return;
      const saisie = MONNAIES.some(([k]) => k in f);
      if (!saisie && !e.budget) return;
      const budget = saisie ? Object.fromEntries(MONNAIES.map(([k]) => [k, nombre(f[k])])) : somme(e);
      const t = maintenant();
      Object.assign(e, {
        budget, comptes: [...e.faits], erreur: null,
        demande: { id: `u-${t.getTime().toString(36)}-${crypto.randomBytes(3).toString('hex')}`, budget, texte: enTexte(budget), demandee_le: t.toISOString(), prise_le: null, avancement: [] },
      });
      sauver(etats);
    },
    // `resultat` dit quelle liste il avait sous les yeux : une vieille page ouverte ne coche rien dans la nouvelle.
    cocher(id, { pas: cle, fait, resultat }) {
      const e = etat(id);
      if (!e.resultat || resultat !== e.resultat_id || !pas(e.resultat).some((p) => p.id === cle)) return;
      e.faits = e.faits.filter((x) => x !== cle);
      if (fait === '1') e.faits.push(cle);
      sauver(etats);
    },

    // Ce que le Mac appelle. `reprise` : il vient de démarrer, une demande déjà prise n'a donc plus personne.
    prendre({ reprise } = {}) {
      const libres = Object.entries(etats).filter(([, e]) => e.demande && (!e.demande.prise_le || reprise || perdue(e.demande)));
      const [choix] = libres.sort(([, a], [, b]) => a.demande.demandee_le.localeCompare(b.demande.demandee_le));
      if (!choix) return null;
      const [build, { demande }] = choix;
      Object.assign(demande, { prise_le: maintenant().toISOString(), avancement: [] });
      sauver(etats);
      return { id: demande.id, build, budget: demande.budget };
    },
    avancer({ id, texte }) {
      const [, e] = enCours(id) || [];
      if (!e) return false;
      e.demande.avancement = [...e.demande.avancement, String(texte).slice(0, 200)].slice(-LIGNES_MAX);
      sauver(etats);
      return true;
    },
    // `essayer` rend l'écran avant de garder : un résultat que la page ne sait pas afficher est refusé.
    rendre({ id, resultat: r }, essayer) {
      const [, e] = enCours(id) || [];
      if (!e) return false;
      const suite = r?.etat === 'ok'
        ? { ...e, demande: null, erreur: null, resultat: r, resultat_id: id, budget: somme(e), faits: [], comptes: [] }
        : { ...e, demande: null, erreur: { code: String(r?.erreur?.code || 'calcul'), texte: String(r?.erreur?.texte || '') } };
      essayer(suite);
      Object.assign(e, suite);
      sauver(etats);
      return true;
    },
  };
}

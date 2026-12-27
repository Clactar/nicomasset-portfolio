// « Acheter » : ce qu'il demande, ce que le Mac répond, ce qu'il a coché, ce qu'il a refusé.
//
// Un état par build, dans poe/upgrade.json sur le volume :
//   demande  : la demande en cours, ou null. Le Mac la prend, dit où il en est, puis rend le résultat
//   resultat : le dernier bon résultat (CONTRAT.md, côté Jarvis) ; un calcul raté ne l'efface pas
//   faits, poses : les achats faits et les runes posées de ce résultat ; un nouveau résultat repart de zéro
//   budget   : sa bourse, à jour : un achat coché la fait baisser. `or` à null : il ne l'a pas dit, pas de limite
//   payes    : ce que chaque achat coché a pris dans la bourse, pour le rendre si l'achat est annulé
//   change   : pourquoi la liste ne correspond plus à sa bourse ou à ses refus, ou null
//   refus    : ses « Pas d'accord », par sorte de pièce. `remis` garde la trace d'un refus levé, pour que la fenêtre
//              du Mac et le site se mettent d'accord : le geste le plus récent gagne
//   erreur   : pourquoi le dernier calcul a raté, ou null
//   recu_le  : quand ce résultat est arrivé
//   objet    : « Objet trouvé », à part de la liste : { demande, id, resultat, recu_le, mis }. Le texte ou l'image qu'il donne
//              ne s'écrit pas ici : gardé en mémoire le temps que le Mac le lise
//   seule    : ce résultat vient d'une relecture que la page a lancée seule ; elle n'en lance pas une seconde

import crypto from 'node:crypto';
import { MONNAIES, dec, nb } from '../commun.mjs';

export const MUET_MS = 30 * 1000;
// Le Mac s'arrête de lui-même à trois minutes : au-delà, il s'est coupé en route et la demande est à reprendre.
export const PERDUE_MS = 4 * 60 * 1000;
const LIGNES_MAX = 30;
const TEXTE_MAX = 8000;
const IMAGE = /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/;
export const RAISONS = {
  debloque: 'pas encore débloqué chez toi',
  cher: 'trop cher pour toi, j’en cherche un autre au prochain calcul',
  garde: 'tu gardes ce que tu portes',
};
const FAMILLE = /^[a-z0-9]{1,20}$/;
// La règle d'Atlas (CONTRAT.md) : refusé parce que trop cher, l'achat revient à moins des trois quarts de ce prix.
const MOINS_CHER = 0.75;

const cent = (n) => Math.round(n * 100) / 100;
const nombre = (v) => {
  const n = Number.parseFloat(String(v ?? '').replace(/\s/g, '').replace(',', '.'));
  return n > 0 ? Math.min(n, 9999999) : 0;
};
const lireBourse = (f) => ({
  ...Object.fromEntries(MONNAIES.map(([k]) => [k, nombre(f[k])])),
  or: /\d/.test(f.or || '') ? Math.round(nombre(f.or)) : null,
});
export const monnaieTexte = (b) =>
  MONNAIES.filter(([k]) => b?.[k]).map(([k, un, des]) => `${dec(b[k], 2)} ${b[k] >= 2 ? des : un}`).join(' et ');
const enTexte = (b) => [monnaieTexte(b) || 'ta monnaie', ...(b.or ? [`${nb(b.or)} d’or`] : [])].join(' et ');

// Ce que prend une dépense en exaltés : la petite monnaie part la première.
export function depenser(budget, exaltes, cours, or = 0) {
  const reste = { ...budget };
  const pris = {};
  let aPayer = exaltes;
  for (const [k, taux] of [['exalte', 1], ['chaos', cours?.chaos], ['divine', cours?.divine]]) {
    if (!taux || !reste[k]) continue;
    const p = Math.min(reste[k] * taux, aPayer);
    pris[k] = cent(p / taux);
    reste[k] = cent(reste[k] - pris[k]);
    aPayer -= p;
  }
  if (or && reste.or != null) {
    pris.or = Math.min(reste.or, or);
    reste.or -= pris.or;
  }
  return { reste, pris };
}

export const famille = (id) => String(id).split('-')[0];
export const refuse = (refus, x) => {
  const r = refus?.[famille(x.id)];
  return Boolean(r) && !r.remis && !(r.raison === 'cher' && x.prix.exaltes < MOINS_CHER * r.prix);
};

// Les talents à prendre maintenant forment un seul pas, le premier. Puis un pas par achat.
// Deux nœuds identiques qui se suivent s'écrivent une fois (« Cast Speed, 2 fois »), sauf s'ils ne sont pas au même endroit.
export const regrouper = (l) => l.reduce((o, t) => {
  const d = o.at(-1);
  if (d && ['nom', 'effet', 'quand', 'chemin', 'gain'].every((k) => JSON.stringify(d[k]) === JSON.stringify(t[k]))) d.points += t.points || 1;
  else o.push({ ...t, points: t.points || 1 });
  return o;
}, []);
export const aPlacer = (r) => regrouper(r.talents.filter((t) => t.quand === 'maintenant'));
export const achats = (r) => r.etapes.map((x) => ({ ...x, id: x.id || `e${x.rang}` }));
const cout = (r, id) => {
  if (id === 'talents') return aPlacer(r).length ? { exaltes: 0, or: aPlacer(r).reduce((n, t) => n + (t.or || 0), 0) } : null;
  const x = achats(r).find((y) => y.id === id);
  return x ? { exaltes: x.prix.exaltes, or: x.or || 0 } : null;
};

const NEUF = { demande: null, resultat: null, resultat_id: '', faits: [], poses: [], payes: {}, refus: {}, change: null, erreur: null, budget: null, recu_le: null, seule: false, objet: null };

// Quand la page peut relire seule un résultat partiel, ou null. Jamais s'il a coché des achats : la nouvelle liste les oublierait.
function relance(e) {
  const s = e.resultat?.partiel && Number(e.resultat.relire_dans);
  if (!(s > 0) || !e.recu_le || e.seule || e.demande || e.erreur || e.faits.length) return null;
  return new Date(Date.parse(e.recu_le) + s * 1000).toISOString();
}

export function creerEtat({ lire, sauver, maintenant }) {
  const etats = lire() || {};
  const apportes = new Map(); // demande → { texte, image }
  for (const id of Object.keys(etats)) {
    etats[id] = { ...structuredClone(NEUF), ...etats[id] };
    // Ce qu'il avait donné est parti avec le serveur d'avant : sans lui, le Mac lirait l'écran à la place.
    if (etats[id].objet?.demande?.apporte) etats[id].objet.demande = null;
  }
  const etat = (id) => (etats[id] ||= structuredClone(NEUF));
  const depuis = (iso) => maintenant() - new Date(iso);
  const perdue = (d) => Boolean(d.prise_le) && depuis(d.prise_le) > PERDUE_MS;
  const enCours = (id) => Object.entries(etats).find(([, e]) => e.demande?.id === id);
  const objetEnCours = (id) => Object.values(etats).map((e) => e.objet).find((o) => o?.demande?.id === id);
  // Un objet se lit tout de suite ou jamais : au bout de quatre minutes, il n'est plus devant.
  const passee = (d) => depuis(d.prise_le || d.demandee_le) > PERDUE_MS;
  const libre = (d, reprise) => !passee(d) && (!d.prise_le || reprise);
  const refuser = (e, id, r) => { e.refus[famille(id)] = { ...r, le: maintenant().toISOString() }; };

  // Une liste plus récente a relu ce qu'il porte : la comparaison d'avant ne vaut plus.
  function objetDe(e) {
    const { demande: d, ...o } = e.objet || {};
    const vaut = o.resultat && !(e.recu_le > o.recu_le);
    const attend = d && !d.prise_le && e.demande?.prise_le && !perdue(e.demande);
    const muet = d && (passee(d) || (!d.prise_le && !attend && depuis(d.demandee_le) > MUET_MS));
    return { ...o, resultat: vaut ? o.resultat : null, demande: d ? { ...d, attend: Boolean(attend), muet } : null };
  }

  const GESTES = {
    fait(e, { pas, fait }) {
      const c = cout(e.resultat, pas);
      if (!c || (fait === '1') === e.faits.includes(pas)) return;
      if (fait === '1') {
        const { reste, pris } = depenser(e.budget || {}, c.exaltes, e.resultat.cours, c.or);
        Object.assign(e, { budget: reste, faits: [...e.faits, pas], payes: { ...e.payes, [pas]: pris } });
        return;
      }
      const { [pas]: rendu, ...payes } = e.payes;
      const budget = { ...e.budget };
      for (const [k, n] of Object.entries(rendu || {})) if (budget[k] != null) budget[k] = cent(budget[k] + n);
      Object.assign(e, { budget, payes, faits: e.faits.filter((x) => x !== pas), poses: e.poses.filter((x) => x !== pas) });
    },
    pose(e, { pas }) {
      if (e.faits.includes(pas) && !e.poses.includes(pas)) e.poses.push(pas);
    },
    refus(e, { pas, raison }) {
      const x = achats(e.resultat).find((y) => y.id === pas);
      if (!x || e.faits.includes(pas) || !Object.hasOwn(RAISONS, raison)) return;
      refuser(e, pas, { id: pas, raison, titre: x.titre, prix: x.prix.exaltes });
    },
    remettre(e, { pas }) {
      const r = e.refus[famille(pas)];
      if (!r || r.remis) return;
      refuser(e, pas, { ...r, remis: true });
      if (!e.resultat || !achats(e.resultat).some((x) => famille(x.id) === famille(pas))) e.change ||= { quoi: 'remis' };
    },
    mets(e, { pas }) {
      if (e.objet?.id === pas) e.objet.mis = !e.objet.mis;
    },
    bourse(e, f) {
      const avant = e.budget;
      e.budget = lireBourse(f);
      const pareil = (a) => a && [...MONNAIES.map(([k]) => k), 'or'].every((k) => (a[k] ?? null) === (e.budget[k] ?? null));
      if (!e.resultat || pareil(avant)) return;
      // Le même montant retapé ne périme pas la liste.
      if (e.change?.quoi === 'bourse') { if (pareil(e.change.avant)) e.change = null; } else e.change ||= { quoi: 'bourse', avant };
    },
  };

  return {
    // Ce que l'écran lit.
    pour(id) {
      const e = etats[id] || NEUF;
      const d = e.demande;
      const muet = d && (d.prise_le ? perdue(d) : depuis(d.demandee_le) > MUET_MS);
      return { ...e, budget: e.budget || {}, maintenant: maintenant(), relance: relance(e), demande: d && { ...d, muet }, objet: objetDe(e) };
    },
    // « Objet trouvé ». Rien dans `f` : le Mac lit la fiche affichée dans le jeu. Rend faux si ce qu'il donne n'est pas lisible.
    demanderObjet(id, f) {
      const e = etat(id);
      const texte = String(f.texte || '').trim().slice(0, TEXTE_MAX) || null;
      const image = texte ? null : f.image || null;
      if (image && !IMAGE.test(image)) return false;
      const o = (e.objet ||= { demande: null, id: '', resultat: null, recu_le: null, mis: false });
      if (o.demande && !objetDe(e).demande.muet) return true;
      const t = maintenant();
      apportes.delete(o.demande?.id);
      o.demande = { id: `o-${t.getTime().toString(36)}-${crypto.randomBytes(3).toString('hex')}`, demandee_le: t.toISOString(), prise_le: null, avancement: [], apporte: Boolean(texte || image) };
      if (o.demande.apporte) apportes.set(o.demande.id, { texte, image });
      sauver(etats);
      return true;
    },
    // Un second appui pendant un calcul ne lance rien. Sans somme envoyée (la fenêtre de Jarvis qui s'ouvre), la bourse connue sert ;
    // s'il n'y en a jamais eu, il n'y a rien à lancer.
    demander(id, f) {
      const e = etat(id);
      if (e.demande) return;
      if (f.seule && (f.resultat !== e.resultat_id || !relance(e))) return;
      const saisie = MONNAIES.some(([k]) => k in f);
      if (!saisie && !e.budget) return;
      const budget = saisie ? lireBourse(f) : e.budget;
      const t = maintenant();
      Object.assign(e, {
        budget, change: null, erreur: null,
        demande: { id: `u-${t.getTime().toString(36)}-${crypto.randomBytes(3).toString('hex')}`, budget, texte: enTexte(budget), demandee_le: t.toISOString(), prise_le: null, avancement: [], ...(f.seule ? { seule: true } : {}) },
      });
      sauver(etats);
    },
    // `resultat` dit quelle liste il avait sous les yeux : une vieille page ouverte ne coche rien dans la nouvelle.
    // Lever un refus ou écrire sa monnaie ne dépend d'aucune liste. Rend vrai si le geste a compté.
    geste(id, { geste, ...f }) {
      const e = etat(id);
      if (!Object.hasOwn(GESTES, geste)) return false;
      if (!['bourse', 'remettre', 'mets'].includes(geste) && (!e.resultat || f.resultat !== e.resultat_id)) return false;
      if (geste === 'bourse' && e.demande) return false;
      GESTES[geste](e, f);
      sauver(etats);
      return true;
    },

    // Les refus se rejoignent entre la fenêtre du Mac et le site : par sorte de pièce, le geste le plus récent gagne.
    refus: () => Object.fromEntries(Object.entries(etats).map(([id, e]) => [id, e.refus]).filter(([, r]) => Object.keys(r).length)),
    rejoindreRefus(recus, connus) {
      let n = 0;
      for (const [id, refus] of Object.entries(recus)) {
        if (!connus(id)) continue;
        for (const [f, r] of Object.entries(refus || {})) {
          if (!FAMILLE.test(f) || famille(r?.id) !== f || !Object.hasOwn(RAISONS, r.raison) || Number.isNaN(Date.parse(r.le))) continue;
          const ici = etat(id).refus[f];
          if (ici && Date.parse(ici.le) >= Date.parse(r.le)) continue;
          etat(id).refus[f] = { id: String(r.id).slice(0, 60), raison: r.raison, titre: String(r.titre || f).slice(0, 200), prix: Number(r.prix) || 0, le: new Date(r.le).toISOString(), ...(r.remis ? { remis: true } : {}) };
          n++;
        }
      }
      if (n) sauver(etats);
      return n;
    },

    // Ce que le Mac appelle. `reprise` : il vient de démarrer, une demande déjà prise n'a donc plus personne.
    prendre({ reprise } = {}) {
      const libres = Object.entries(etats).flatMap(([build, { demande: d, objet: o, refus }]) => [
        ...(d && (!d.prise_le || reprise || perdue(d)) ? [{ build, demande: d, refus }] : []),
        ...(o?.demande && libre(o.demande, reprise) ? [{ build, demande: o.demande, objet: true }] : []),
      ]);
      const [choix] = libres.sort((a, b) => a.demande.demandee_le.localeCompare(b.demande.demandee_le));
      if (!choix) return null;
      const { build, demande, refus, objet } = choix;
      Object.assign(demande, { prise_le: maintenant().toISOString(), avancement: [] });
      sauver(etats);
      if (objet) return { id: demande.id, type: 'objet', build, objet: apportes.get(demande.id) || { texte: null, image: null } };
      const { or, ...monnaie } = demande.budget;
      return {
        id: demande.id, build,
        // Dans le contrat, 0 d'or veut dire « pas de limite ». S'il n'en a plus du tout, on le dit avec 1.
        budget: { ...monnaie, ...(or == null ? {} : { or: or || 1 }) },
        ecartes: Object.values(refus).filter((r) => !r.remis).map(({ id, raison, prix, le }) => ({ id, raison, ...(raison === 'cher' ? { prix } : {}), le: le.slice(0, 10) })),
      };
    },
    avancer({ id, texte }) {
      const e = objetEnCours(id) || enCours(id)?.[1];
      if (!e) return false;
      e.demande.avancement = [...e.demande.avancement, String(texte).slice(0, 200)].slice(-LIGNES_MAX);
      sauver(etats);
      return true;
    },
    // `essayer` rend l'écran avant de garder : un résultat que la page ne sait pas afficher est refusé.
    rendre({ id, resultat: r }, essayer) {
      const o = objetEnCours(id);
      if (o) {
        const suite = { demande: null, id, resultat: r, recu_le: maintenant().toISOString(), mis: false };
        essayer({ ...structuredClone(NEUF), objet: suite });
        apportes.delete(id);
        Object.assign(o, suite);
        sauver(etats);
        return true;
      }
      const [, e] = enCours(id) || [];
      if (!e) return false;
      const suite = r?.etat === 'ok'
        ? { ...e, demande: null, erreur: null, resultat: r, resultat_id: id, faits: [], poses: [], payes: {}, change: null, recu_le: maintenant().toISOString(), seule: Boolean(e.demande.seule) }
        : { ...e, demande: null, erreur: { code: String(r?.erreur?.code || 'calcul'), texte: String(r?.erreur?.texte || '') } };
      essayer(suite);
      Object.assign(e, suite);
      sauver(etats);
      return true;
    },
  };
}

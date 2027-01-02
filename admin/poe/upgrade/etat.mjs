// « Acheter » : ce qu'il demande, ce que le Mac répond, ce qu'il a coché, ce qu'il a refusé.
//
// Un état par build, dans poe/upgrade.json sur le volume :
//   demande  : la demande en cours, ou null. Le Mac la prend, dit où il en est, puis rend le résultat
//   resultat : le dernier bon résultat (CONTRAT.md, côté Jarvis) ; un calcul raté ne l'efface pas
//   faits, poses : les achats faits et les runes posées de ce résultat ; un nouveau résultat repart de zéro
//   budget   : sa bourse, à jour : un achat coché la fait baisser. `or` à null : il ne l'a pas dit, pas de limite
//   payes    : ce que chaque achat coché a pris dans la bourse, pour le rendre si l'achat est annulé
//   change   : pourquoi la liste ne correspond plus à sa bourse ou à ses refus, ou null. Une bourse changée pendant un calcul
//              y reste quand il rend sa liste : elle est faite avec le montant d'avant
//   refus    : ses « Pas d'accord », par sorte de pièce. `remis` garde la trace d'un refus levé, pour que la fenêtre
//              du Mac et le site se mettent d'accord : le geste le plus récent gagne
//   erreur   : pourquoi le dernier calcul a raté, ou null
//   recu_le  : quand ce résultat est arrivé
//   objet    : « Objet trouvé », à part de la liste : { demande, id, resultat, recu_le, mis }. Le texte ou l'image qu'il donne
//              ne s'écrit pas ici : gardé en mémoire le temps que le Mac le lise
//   mieux    : « Chercher mieux », une pièce à la fois : { demande, resultats: { place: { id, resultat, recu_le, avec } } }
//   lecture  : son perso relu seul, à l'ouverture et au retour sur la page : { demande, le, acces }. `acces` : Path of Building
//              ne le relie plus au jeu. Une lecture met à jour ce qu’il porte et où vont ses points, jamais les achats ni les prix
//   touche_le : son dernier geste sur cette liste, son arrivée, ou la relecture qui a vu son perso changer. La fenêtre du Mac et le site montrent la même liste : la plus récente
//              gagne, puis le dernier geste dessus (`listes`, `rejoindreListe`)
//   seule    : ce résultat vient d'une relecture que la page a lancée seule ; elle n'en lance pas une seconde

import crypto from 'node:crypto';
import { MONNAIES, dec, nb } from '../commun.mjs';

export const MUET_MS = 30 * 1000;
// Le Mac s'arrête de lui-même à trois minutes : au-delà, il s'est coupé en route et la demande est à reprendre.
export const PERDUE_MS = 4 * 60 * 1000;
// Son perso ne se relit pas seul plus souvent ; accès perdu, chaque retour réessaie (rien ne part vers le jeu tant qu'il l'est).
const LECTURE_MS = 5 * 60 * 1000;
const RETOUR_MS = 10 * 1000;
const APARTES = ['objet', 'mieux', 'lecture'];
// Ce que « Chercher mieux » sait remplacer (CONTRAT.md). L'anneau de gauche n'en est pas : le calcul remplace celui de droite.
export const PIECES = { arme: 'baton', casque: 'tiare', focus: 'focus', corps: 'robe', amulette: 'amulette', anneau2: 'anneau', gants: 'gants', ceinture: 'ceinture', bottes: 'bottes' };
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
export const enExaltes = (b, cours) => (b?.divine || 0) * (cours?.divine || 0) + (b?.chaos || 0) * (cours?.chaos || 0) + (b?.exalte || 0);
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

const NEUF = { demande: null, resultat: null, resultat_id: '', faits: [], poses: [], payes: {}, refus: {}, change: null, erreur: null, budget: null, recu_le: null, touche_le: null, seule: false, objet: null, mieux: null, lecture: null };
// Ce qui voyage entre la fenêtre et le site : la liste et ce qu'il y a fait. Ses refus se réunissent à part, un par un.
const LISTE = ['resultat', 'resultat_id', 'faits', 'poses', 'payes', 'change', 'budget', 'recu_le', 'touche_le'];
const age = (e) => [Date.parse(e?.recu_le) || 0, Date.parse(e?.touche_le) || 0];
const plusRecente = (a, b) => { const [x, y] = [age(a), age(b)]; return x[0] > y[0] || (x[0] === y[0] && x[1] > y[1]); };
// Ce qu'il porte, sans ce qui change d'une lecture à l'autre pour la même pièce (image, fiche).
const porte = (pieces) => JSON.stringify(Object.entries(pieces || {}).sort(([a], [b]) => a.localeCompare(b)).map(([k, p]) => [k, p.nom, p.base, p.implicites, p.lignes, p.enchantements, (p.runes || []).map((r) => r.nom)]));
const nomDe = (p) => (p.nom && p.nom !== p.base ? `${p.nom} ${p.base}` : p.base);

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
  const aparte = (id) => Object.values(etats).flatMap((e) => APARTES.map((k) => [k, e])).find(([k, e]) => e[k]?.demande?.id === id);
  const neuve = (lettre) => { const t = maintenant(); return { id: `${lettre}-${t.getTime().toString(36)}-${crypto.randomBytes(3).toString('hex')}`, demandee_le: t.toISOString(), prise_le: null, avancement: [] }; };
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

  const sansReponse = (d) => passee(d) || (!d.prise_le && depuis(d.demandee_le) > MUET_MS);
  // Une réponse ne vaut que face à la pièce qu'elle a mesurée : il en a changé, elle s'efface.
  function mieuxDe({ mieux, resultat }) {
    const d = mieux?.demande;
    const valent = Object.entries(mieux?.resultats || {}).filter(([place, { resultat: r }]) => {
      const p = resultat?.pieces?.[place];
      return p && (r.etat === 'erreur' || [nomDe(p), `${p.nom} ${p.base}`].includes(r.porte));
    });
    return { demande: d ? { ...d, muet: sansReponse(d) } : null, resultats: Object.fromEntries(valent) };
  }
  const lectureDe = ({ lecture: l }) => ({ acces: Boolean(l?.acces), enCours: Boolean(l?.demande) && !sansReponse(l.demande) });
  // Toute réponse du Mac dit au passage si son perso est encore relié. Relié de nouveau, ce que la coupure avait arrêté se relance d'un appui.
  function relier(e, r) {
    if (r?.erreur?.code === 'acces') return { lecture: { demande: null, le: null, ...e.lecture, acces: true } };
    if (r?.etat === 'erreur' || !e.lecture) return {};
    return { lecture: { ...e.lecture, acces: false } };
  }
  // Où vont ses points : ceux de la lecture. Si elle ne les donne pas, ceux de la liste ne valent qu'au même niveau.
  const libres = (x) => aPlacer(x).map((t) => t.id).join(' ');
  const vu = (x) => JSON.stringify([x.perso.niveau, x.talents, x.pieces ? porte(x.pieces) : '']);
  function points(e, r) {
    if (Array.isArray(r.talents)) return { talents: r.talents, gain_talents: r.gain_talents || [] };
    return e.resultat.perso.niveau === r.perso.niveau ? {} : { talents: [], gain_talents: [] };
  }
  function relu(e, r) {
    const suite = { ...e, lecture: { demande: null, le: maintenant().toISOString(), acces: Boolean(e.lecture.acces) } };
    if (r?.etat !== 'ok') return { ...suite, ...relier(suite, r) };
    suite.lecture.acces = false;
    if (e.erreur?.code === 'acces') Object.assign(suite, { erreur: null, change: e.resultat ? { quoi: 'relie' } : null });
    if (e.objet?.resultat?.erreur?.code === 'acces') suite.objet = { ...e.objet, resultat: null };
    if (e.mieux) suite.mieux = { ...e.mieux, resultats: Object.fromEntries(Object.entries(e.mieux.resultats).filter(([, x]) => x.resultat.erreur?.code !== 'acces')) };
    if (!e.resultat || e.demande) return suite;
    const { pieces, perso } = e.resultat;
    if ((pieces && porte(pieces) !== porte(r.pieces)) || perso.niveau !== r.perso.niveau) suite.change ||= { quoi: 'perso' };
    suite.resultat = { ...e.resultat, ...points(e, r), pieces: r.pieces, perso: { ...perso, niveau: r.perso.niveau }, lu_le: r.lu_le };
    // « C'est placé » tient tant que la lecture montre les mêmes points : le site du jeu a souvent quelques minutes de retard.
    if (libres(suite.resultat) !== libres(e.resultat)) suite.faits = e.faits.filter((x) => x !== 'talents');
    // Ce qu'il porte ou ses points ont bougé : cette liste passe devant celle d'en face (fenêtre du Mac ou site).
    if (vu(suite.resultat) !== vu(e.resultat)) suite.touche_le = suite.lecture.le;
    return suite;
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
      const { budget: avant, demande: d } = e;
      e.budget = lireBourse(f);
      const pareil = (a) => a && [...MONNAIES.map(([k]) => k), 'or'].every((k) => (a[k] ?? null) === (e.budget[k] ?? null));
      if (pareil(avant) || (!e.resultat && !d)) return;
      // Le Mac ne l'a pas encore prise : elle part avec ce montant.
      if (d && !d.prise_le) { Object.assign(d, { budget: e.budget, texte: enTexte(e.budget) }); return; }
      // Le même montant retapé ne périme pas la liste. Pendant un calcul, c'est le montant de ce calcul qui compte.
      if (e.change?.quoi === 'bourse') { if (pareil(e.change.avant)) e.change = null; } else if (d || !e.change) e.change = { quoi: 'bourse', avant: d ? d.budget : avant };
    },
  };

  return {
    // Ce que l'écran lit.
    pour(id) {
      const e = etats[id] || NEUF;
      const d = e.demande;
      const muet = d && (d.prise_le ? perdue(d) : depuis(d.demandee_le) > MUET_MS);
      return { ...e, budget: e.budget || {}, maintenant: maintenant(), relance: relance(e), demande: d && { ...d, muet }, objet: objetDe(e), mieux: mieuxDe(e), lecture: lectureDe(e) };
    },
    // « Objet trouvé ». Rien dans `f` : le Mac lit la fiche affichée dans le jeu. Rend faux si ce qu'il donne n'est pas lisible.
    demanderObjet(id, f) {
      const e = etat(id);
      const texte = String(f.texte || '').trim().slice(0, TEXTE_MAX) || null;
      const image = texte ? null : f.image || null;
      if (image && !IMAGE.test(image)) return false;
      const o = (e.objet ||= { demande: null, id: '', resultat: null, recu_le: null, mis: false });
      if (o.demande && !objetDe(e).demande.muet) return true;
      apportes.delete(o.demande?.id);
      o.demande = { ...neuve('o'), apporte: Boolean(texte || image) };
      if (o.demande.apporte) apportes.set(o.demande.id, { texte, image });
      sauver(etats);
      return true;
    },
    // « Chercher mieux » : une pièce portée, avec toute sa bourse. Faux si ça n'a pas de sens ; une recherche ou une liste en cours passe d'abord.
    demanderMieux(id, place) {
      const e = etats[id];
      const budget = Math.floor(enExaltes(e?.budget, e?.resultat?.cours));
      if (!Object.hasOwn(PIECES, place || '') || !e?.resultat?.pieces?.[place] || !budget) return false;
      const m = (e.mieux ||= { demande: null, resultats: {} });
      if (e.demande || (m.demande && !sansReponse(m.demande))) return true;
      m.demande = { ...neuve('m'), place, budget, texte: monnaieTexte(e.budget) };
      sauver(etats);
      return true;
    },
    // Son perso, relu sans qu'il le demande. Vrai si une lecture part.
    demanderLecture(id) {
      const e = etats[id];
      if (!e || e.demande || (!e.resultat && e.erreur?.code !== 'acces') || lectureDe(e).enCours) return false;
      const acces = e.lecture?.acces || e.erreur?.code === 'acces';
      const [dernieres, delai] = acces ? [[e.lecture?.le], RETOUR_MS] : [[e.lecture?.le, e.recu_le], LECTURE_MS];
      if (dernieres.some((le) => le && depuis(le) < delai)) return false;
      e.lecture = { le: null, acces: false, ...e.lecture, demande: neuve('l') };
      sauver(etats);
      return true;
    },
    // Un second appui pendant un calcul ne lance rien, mais le montant envoyé avec lui est gardé. Sans somme envoyée (la fenêtre de Jarvis qui s'ouvre), la bourse connue sert ;
    // s'il n'y en a jamais eu, il n'y a rien à lancer.
    demander(id, f) {
      const e = etat(id);
      const saisie = MONNAIES.some(([k]) => k in f);
      if (e.demande) {
        if (saisie) { GESTES.bourse(e, f); sauver(etats); }
        return;
      }
      if (f.seule && (f.resultat !== e.resultat_id || !relance(e))) return;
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
      GESTES[geste](e, f);
      e.touche_le = maintenant().toISOString();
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

    listes: () => Object.fromEntries(Object.entries(etats).filter(([, e]) => e.resultat && e.recu_le).map(([id, { recu_le, touche_le }]) => [id, { recu_le, touche_le }])),
    liste: (id) => (etats[id]?.resultat && etats[id].recu_le ? Object.fromEntries(LISTE.map((k) => [k, etats[id][k]])) : null),
    // Une liste venue de l'autre côté. Un calcul en cours ici passe d'abord : il en rendra une plus neuve. `seule` : elle ne se relit pas seule une seconde fois.
    rejoindreListe(id, recue, essayer) {
      const e = etat(id);
      if (e.demande || !Array.isArray(recue?.faits) || !Array.isArray(recue.poses) || !recue.resultat_id || !plusRecente(recue, e)) return false;
      const suite = { ...e, ...Object.fromEntries(LISTE.map((k) => [k, recue[k] ?? NEUF[k]])), erreur: null, seule: true };
      essayer(suite);
      Object.assign(e, suite);
      sauver(etats);
      return true;
    },

    // Ce que le Mac appelle. `reprise` : il vient de démarrer, une demande déjà prise n'a donc plus personne.
    prendre({ reprise } = {}) {
      const libres = Object.entries(etats).flatMap(([build, { demande: d, refus, ...e }]) => [
        ...(d && (!d.prise_le || reprise || perdue(d)) ? [{ build, demande: d, refus }] : []),
        ...APARTES.filter((k) => e[k]?.demande && libre(e[k].demande, reprise)).map((k) => ({ build, demande: e[k].demande, sorte: k })),
      ]);
      const [choix] = libres.sort((a, b) => a.demande.demandee_le.localeCompare(b.demande.demandee_le));
      if (!choix) return null;
      const { build, demande, refus, sorte } = choix;
      Object.assign(demande, { prise_le: maintenant().toISOString(), avancement: [] });
      sauver(etats);
      if (sorte === 'lecture') return { id: demande.id, type: 'perso', build };
      if (sorte === 'mieux') return { id: demande.id, type: 'mieux', build, piece: PIECES[demande.place], budget: demande.budget };
      if (sorte === 'objet') return { id: demande.id, type: 'objet', build, objet: apportes.get(demande.id) || { texte: null, image: null } };
      const { or, ...monnaie } = demande.budget;
      return {
        id: demande.id, build,
        // Dans le contrat, 0 d'or veut dire « pas de limite ». S'il n'en a plus du tout, on le dit avec 1.
        budget: { ...monnaie, ...(or == null ? {} : { or: or || 1 }) },
        ecartes: Object.values(refus).filter((r) => !r.remis).map(({ id, raison, prix, le }) => ({ id, raison, ...(raison === 'cher' ? { prix } : {}), le: le.slice(0, 10) })),
      };
    },
    avancer({ id, texte }) {
      const [sorte, a] = aparte(id) || [];
      const d = sorte ? a[sorte].demande : enCours(id)?.[1].demande;
      if (!d) return false;
      d.avancement = [...d.avancement, String(texte).slice(0, 200)].slice(-LIGNES_MAX);
      sauver(etats);
      return true;
    },
    // `essayer` rend l'écran avant de garder : un résultat que la page ne sait pas afficher est refusé.
    rendre({ id, resultat: r }, essayer) {
      const recu_le = maintenant().toISOString();
      const [sorte, a] = aparte(id) || [];
      if (sorte) {
        const { place, texte } = a[sorte].demande;
        const suite = {
          objet: () => ({ ...a, ...relier(a, r), objet: { demande: null, id, resultat: r, recu_le, mis: false } }),
          mieux: () => ({ ...a, ...relier(a, r), mieux: { demande: null, resultats: { ...a.mieux.resultats, [place]: { id, resultat: r, recu_le, avec: texte } } } }),
          lecture: () => relu(a, r),
        }[sorte]();
        essayer(sorte === 'objet' ? { ...structuredClone(NEUF), objet: suite.objet } : suite);
        apportes.delete(id);
        Object.assign(a, suite);
        sauver(etats);
        return true;
      }
      const [, e] = enCours(id) || [];
      if (!e) return false;
      const suite = r?.etat === 'ok'
        ? { ...e, demande: null, erreur: null, resultat: r, resultat_id: id, faits: [], poses: [], payes: {}, change: e.change?.quoi === 'bourse' ? e.change : null, recu_le, touche_le: recu_le, seule: Boolean(e.demande.seule) }
        : { ...e, demande: null, erreur: { code: String(r?.erreur?.code || 'calcul'), texte: String(r?.erreur?.texte || '') } };
      Object.assign(suite, relier(e, r));
      essayer(suite);
      Object.assign(e, suite);
      sauver(etats);
      return true;
    },
  };
}

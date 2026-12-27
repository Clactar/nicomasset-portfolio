// L'écran « Comment upgrade ? » : des fonctions qui prennent le contrat (gaming/poe2/upgrade/CONTRAT.md, côté Jarvis)
// et rendent du HTML. Aucun calcul sur le perso ou les prix.
// Règle de tout l'écran : UNE seule chose claire à la fois, celle qu'il doit faire maintenant (.pas.courant, ou le bouton).

import { echapper as e } from '../../vues.mjs';

const nb = (n) => Math.round(n).toLocaleString('fr-FR').replace(/\u202f/g, '\u00a0');
const dec = (n) => Number(n).toLocaleString('fr-FR', { maximumFractionDigits: 1 });
const pl = (n, un, des) => `${n} ${n > 1 ? des : un}`;
const FUSEAU = 'Europe/Paris';
const jour = (d) => d.toLocaleDateString('fr-CA', { timeZone: FUSEAU });
const heure = (d) => d.toLocaleTimeString('fr-FR', { timeZone: FUSEAU, hour: '2-digit', minute: '2-digit' }).replace(':', 'h');
export const VIEUX_MS = 6 * 3600 * 1000;
export function quand(iso, maintenant) {
  const d = new Date(iso);
  if (jour(d) === jour(maintenant)) return `aujourd’hui à ${heure(d)}`;
  if (jour(d) === jour(new Date(maintenant - 864e5))) return `hier à ${heure(d)}`;
  return `le ${d.toLocaleDateString('fr-FR', { timeZone: FUSEAU, day: 'numeric', month: 'long' })} à ${heure(d)}`;
}

const maintenantT = (t) => t.quand === 'maintenant';
const adresse = (b) => `/admin/poe/b/${b.id}`;

// ---------- la monnaie : trois champs et le bouton ----------
const saisi = (n) => Number(n).toLocaleString('fr-FR', { maximumFractionDigits: 2 });
const PIECES = [['divine', 'divines', 'Divine Orb'], ['chaos', 'chaos', 'Chaos Orb'], ['exalte', 'exaltés', 'Exalted Orb']];
export function monnaie({ build, budget = {}, icones, legende = 'J’ai', texte = 'Comment upgrade ?', allume = true, bloque = false }) {
  const fige = bloque ? ' disabled' : '';
  return `<form class="monnaie" method="post" action="${adresse(build)}/upgrade">
<div class="somme" role="group" aria-label="${legende}"><b>${legende}</b>${PIECES.map(([k, nom, ic]) => `<label>${icones?.[ic] ? `<img src="${e(icones[ic])}" alt="">` : ''}<input name="${k}" inputmode="decimal" autocomplete="off" maxlength="6" placeholder="0" value="${budget[k] ? e(saisi(budget[k])) : ''}"${fige}><span>${nom}</span></label>`).join('')}</div>
<button class="bouton${allume ? '' : ' second'}" type="submit"${fige}>${texte}</button></form>`;
}

// ---------- la liste ----------
// Les talents à prendre maintenant forment un seul pas, le premier. Puis un pas par achat.
// Deux nœuds identiques qui se suivent s'écrivent une fois (« Cast Speed, 2 fois »).
const regrouper = (l) => l.reduce((o, t) => { const d = o.at(-1); if (d && d.nom === t.nom && d.effet === t.effet) d.points += t.points || 1; else o.push({ ...t, points: t.points || 1 }); return o; }, []);
export function pas(r) {
  const t = regrouper(r.talents.filter(maintenantT));
  return [...(t.length ? [{ id: 'talents', talents: t, gain: r.gain_talents || [] }] : []), ...r.etapes.map((x) => ({ id: x.id || `e${x.rang}`, ...x }))];
}
// « Efficiency II » ne se coupe pas avant le chiffre.
const jeu = (t) => e(t).replace(/ (I{1,3}|IV|V)\b/g, '\u00a0$1');
// Ni « +1 » en bout de ligne et « 210 de bouclier » dessous, ni un « % » tout seul.
const soude = (t) => e(t).replace(/([+−\d]) (?=\d)/g, '$1\u00a0').replace(/ %/g, '\u00a0%');
// Une perte (« −13 % en carte ») ne s'affiche pas comme un gain.
const dits = (l) => lignes(l).map((t) => (/^[−-]/.test(t) ? `<span class="perte">${soude(t)}</span>` : soude(t))).join(', ');
const lignes = (l) => (Array.isArray(l) ? l : [l]).filter(Boolean);
const orDe = (x) => (x.or ? `<span class="or">${nb(x.or)} d’or</span>` : '');

function titrePas(p) {
  if (!p.talents) return e(p.titre);
  const n = p.talents.reduce((s, t) => s + (t.points || 1), 0);
  return p.talents.some((t) => t.retirer) ? `Déplace ${pl(n, 'point', 'points')} de talent` : `Place ${pl(n, 'point', 'points')} de talent`;
}

function corps(p, ouvert) {
  if (p.talents) {
    return `<ol class="talents">${p.talents.map((t) => `<li><strong>${e(t.nom)}${t.points > 1 ? `, ${t.points} fois` : ''}</strong>
<span>${e(t.effet).replace(/ \/ /g, ', ')}</span>${t.chemin ? `<span class="doux">${e(t.chemin)}</span>` : ''}${t.retirer ? `<span class="doux">À la place de ${e(t.retirer)}</span>` : ''}${t.gain ? `<span class="gain">${dits(t.gain)}</span>` : ''}</li>`).join('')}</ol>
<div class="gestes"><button class="bouton" type="button" data-fait="${e(p.id)}">C’est placé</button></div>`;
  }
  return `${p.cible?.length ? `<div class="cible"><span class="doux">${p.exemple ? `L’objet à viser, comme « ${e(p.exemple)} »` : 'L’objet à viser'}</span><ul>${p.cible.map((c) => `<li>${e(c)}</li>`).join('')}</ul></div>` : ''}
${p.attention ? `<p class="attention"><strong>Attention.</strong> ${e(p.attention)}</p>` : ''}
<div class="gestes">${p.lien ? `<a class="bouton" href="${e(p.lien)}" target="_blank" rel="noopener noreferrer">${e(p.lien_texte || 'Chercher sur le trade')}</a>` : ''}<button class="bouton ${p.lien ? 'second' : ''}" type="button" data-fait="${e(p.id)}">${p.genre === 'gemme' || p.genre === 'soutien' || p.genre === 'onction' ? 'C’est fait' : 'Je l’ai acheté'}</button></div>`;
}

// Dans le pas en cours, une explication longue descend sous le prix et le gain : il lit d'abord quoi, combien, et ce que ça rapporte.
const long = (p) => (p.detail || '').length > 60;
function unPas(p, rang, courant) {
  const ic = p.icone, orT = p.talents ? p.talents.reduce((n, t) => n + (t.or || 0), 0) : 0;
  const tete = `<span class="rang">${rang}</span>${ic ? `<img src="${e(ic)}" alt="">` : ''}
<span class="quoi"><strong class="nom">${titrePas(p)}</strong>${p.detail && !(courant && long(p)) ? `<span class="precis">${jeu(p.detail)}</span>` : ''}${p.remplace ? `<span class="doux">À la place de ${e(p.remplace)}</span>` : ''}${lignes(p.gain).length ? `<span class="gain">${dits(p.gain)}</span>` : ''}</span>
${p.talents ? (orT ? `<span class="cout">${orDe({ or: orT })}</span>` : '') : `<span class="cout"><b class="gros">${e(p.prix.texte)}</b>${orDe(p)}</span>`}`;
  const nu = ic ? '' : ' nu';
  if (courant) return `<li class="pas courant${nu}" id="pas-${e(p.id)}" tabindex="-1"><div class="tete">${tete}</div><div class="corps">${long(p) ? `<p>${jeu(p.detail)}</p>` : ''}${corps(p)}</div></li>`;
  return `<li class="pas${nu}" id="pas-${e(p.id)}"><details><summary class="tete">${tete}</summary><div class="corps">${corps(p)}</div></details>${p.lien ? `<a class="bouton second court" href="${e(p.lien)}" target="_blank" rel="noopener noreferrer" aria-label="Chercher : ${e(p.titre)}">Chercher</a>` : ''}</li>`;
}

export function liste(r, faits, allume) {
  const tous = pas(r);
  const reste = tous.filter((p) => !faits.includes(p.id));
  const finis = tous.filter((p) => faits.includes(p.id));
  return `${reste.length ? `<ol class="fil">${reste.map((p, i) => unPas(p, tous.indexOf(p) + 1, allume && i === 0)).join('')}</ol>` : ''}
${finis.length ? `<details class="finis"><summary>Voir ce qui est fait (${finis.length})</summary><ul>${finis.map((p) => `<li><span>${titrePas(p)}</span><button type="button" data-remettre="${e(p.id)}">Remettre dans la liste</button></li>`).join('')}</ul></details>` : ''}`;
}

// ---------- à côté de la liste ----------
export function avantApres(r) {
  const a = r.avant, b = r.apres;
  const l = (nom, x, y, manque) => `<tr><th scope="row">${nom}</th><td>${x}</td><td class="gros${manque ? ' manque' : ''}">${y}</td></tr>`;
  const res = (t) => t.map((x) => Math.round(x)).join(', ');
  return `<section class="compare"><h2>Ton perso, avant et après</h2><table><thead><tr><td></td><th scope="col">Aujourd’hui</th><th scope="col">Après la liste</th></tr></thead><tbody>
${l('Dégâts par seconde, boss', nb(a.boss), nb(b.boss))}${l('Dégâts par seconde, carte', nb(a.carte), nb(b.carte))}${l('Lancers par seconde', dec(a.vitesse), dec(b.vitesse))}${l('Bouclier', nb(a.bouclier), nb(b.bouclier))}
${l('Mana rendue, dépensée', `${nb(a.mana_rendue)}, ${nb(a.mana_depensee)}`, `${nb(b.mana_rendue)}, ${nb(b.mana_depensee)}`, b.mana_rendue < b.mana_depensee)}
${l('Résistances feu, froid, foudre', res(a.resistances), res(b.resistances), b.resistances.some((x) => x < 75))}</tbody></table></section>`;
}
const RUNES = { feu: 'Greater Desert Rune', froid: 'Greater Glacial Rune', foudre: 'Greater Storm Rune' };
function alertes(r) {
  const runes = Object.entries(r.runes || {}).filter(([, n]) => n > 0).map(([k, n]) => `${n} ${RUNES[k]} (${k})`);
  const l = [...(runes.length ? [`Runes à poser sur les nouvelles pièces : ${runes.join(', ')}.`] : []), ...(r.alertes || [])];
  const gratuit = r.rappels?.length ? `<section class="savoir"><h2>Gratuit, et pas encore pris</h2><ul>${r.rappels.map((x) => `<li>${e(x)}</li>`).join('')}</ul></section>` : '';
  return gratuit + (l.length ? `<section class="savoir"><h2>À savoir</h2><ul>${l.map((x) => `<li>${e(x)}</li>`).join('')}</ul></section>` : '');
}
function suite(r) {
  const t = r.talents.filter((x) => !maintenantT(x)).slice(0, 5);
  return `${r.ensuite ? `<section class="suite"><h2>Quand tu auras plus</h2><p class="duo"><strong>${e(r.ensuite.titre)}</strong><b class="gros">${e(r.ensuite.prix?.texte ?? r.ensuite.prix)}</b></p><p>${e(r.ensuite.detail)}</p></section>` : ''}
${t.length ? `<section class="suite"><h2>Tes prochains points</h2><ul class="points">${t.map((x) => `<li><span class="doux">${e(x.quand[0].toUpperCase() + x.quand.slice(1))}</span><strong>${e(x.nom)}</strong><span>${e(x.effet).replace(/ \/ /g, ', ')}</span></li>`).join('')}</ul></section>` : ''}`;
}

const lu = (r, m) => {
  const p = r.perso, l = (n) => (n ? pl(n, 'point libre', 'points libres') : 'aucun point libre');
  return `<p class="sous"><strong class="dernier">Dernier calcul ${quand(r.prix_le, m)}.</strong> ${e(p.nom)}, niveau ${p.niveau}, ${l(p.points_libres)}.</p>`;
};
const enTete = (titre, dessous) => `<div class="annonce"><h1 aria-live="polite">${titre}</h1>${dessous}</div>`;
// Dès qu'un achat est coché, la somme affichée est ce qu'il lui reste (etat.mjs l'a déjà retranché).
const legende = (faits = []) => (faits.some((id) => id !== 'talents') ? 'Il me reste' : 'J’ai');

// ---------- l'écran ----------
// s = { build, resultat, faits, demande, erreur, icones, maintenant }
export function ecran(s) {
  const { resultat: r, faits = [], maintenant: m, demande, erreur, icones, build } = s;
  const o = { build, budget: demande?.budget || s.budget, icones, legende: legende(faits) };
  // La somme, « Recalculer » et l'heure du dernier calcul restent en haut dans tous les états : c'est ce qui dit si la liste est à jour.
  const haut = (plus) => `${monnaie({ ...o, texte: 'Recalculer', ...plus })}${r ? lu(r, m) : ''}`;
  const ancien = r && m - new Date(r.prix_le) > VIEUX_MS;
  const precedent = (titre) => (r ? `<section class="precedent"><h2>${titre}</h2>${liste(r, faits, false)}</section>` : '');

  // Le Mac n'a pas pris la demande
  if (demande?.muet) return `${enTete('Le Mac ne répond pas', `<p class="dire">Il est sans doute éteint ou en veille. Ta demande est gardée : le calcul partira tout seul à son réveil.</p>${haut({ allume: false, bloque: true })}`)}${precedent('En attendant, ton dernier calcul')}`;

  // En cours
  if (demande) {
    const dites = demande.avancement?.length ? demande.avancement : ['J’attends le Mac'];
    return `${enTete('Calcul en cours', `<p class="dire">Environ une minute, avec ${e(demande.texte)}. Tu peux retourner jouer : la liste se met à jour toute seule, et le titre affichera « Prêt ».</p>${haut({ allume: false, bloque: true })}`)}
<ol class="attente" aria-live="polite">${dites.map((t, i) => `<li class="${i < dites.length - 1 ? 'ok' : 'la'}"><i></i><span>${e(t)}</span></li>`).join('')}</ol>${precedent('En attendant, ton dernier calcul')}`;
  }

  // Raté
  if (erreur) {
    const T = { acces: 'Ton compte n’est plus relié', perso: 'Ton perso n’a pas pu être lu', prix: 'Les prix n’ont pas pu être lus', calcul: 'Le calcul a échoué' };
    return `${enTete(T[erreur.code] || T.calcul, `<p class="dire">${e(erreur.texte)}</p>${haut({ texte: 'Réessayer' })}`)}${precedent('En attendant, ton dernier calcul')}`;
  }

  // Jamais demandé
  if (!r) return `${enTete('Comment upgrade ?', `<p class="dire">Écris ce que tu as. Ton équipement, tes talents et tes gemmes sont relus tout seuls, puis tu as la liste de ce qu’il faut faire, dans l’ordre.</p>`)}${monnaie(o)}`;

  const tous = pas(r), reste = tous.filter((p) => !faits.includes(p.id));
  const cote = `<div class="cote">${tous.length ? avantApres(r) : ''}${alertes(r)}${suite(r)}</div>`;

  // Prix trop vieux : d'abord recalculer, la liste reste lisible dessous
  if (ancien) return `${enTete('Ta liste a vieilli', `<p class="dire">Ses prix ont été lus ${quand(r.prix_le, m)}. Relance avant d’acheter.</p>${haut()}`)}
<div class="deux"><div><h2 class="avant">Ta liste d’avant</h2>${liste(r, faits, false)}</div>${cote}</div>`;

  // Rien à acheter, rien à placer
  if (!tous.length) return `${enTete(`Rien à acheter avec ${e(r.budget.texte)}`, `<p class="dire">À ce prix, rien ne fait mieux que ton stuff. Garde ta monnaie.</p>${haut()}`)}<div class="cote">${suite(r)}${alertes(r)}</div>`;

  // Tout est fait
  if (!reste.length) return `${enTete('Tout est fait', `<p class="dire">Vérifie ce qu’il te reste et relance : ton nouveau stuff sera relu tout seul.</p>${haut({ legende: 'Il me reste' })}`)}<div class="deux"><div>${liste(r, faits, false)}</div>${cote}</div>`;

  // La liste du jour
  const n = reste.length, encore = faits.length ? 'Encore ' : '';
  const argent = r.etapes.length
    ? `${e(r.total.texte)}${r.total.or ? ` et ${nb(r.total.or)} d’or` : ''} en tout${r.reste?.exaltes > 0 ? `, il te restera ${e(r.reste.texte)}` : ''}. Suis l’ordre : chaque achat compte sur ceux d’avant.`
    : `Rien à acheter avec ${e(r.budget.texte)} : à ce prix, rien ne fait mieux que ton stuff.`;
  const partiel = r.partiel ? `<p class="partiel">${e(r.partiel)}</p>` : '';
  return `${enTete(`${encore}${pl(n, 'chose', 'choses')} à faire`, `<p class="dire">${argent}</p>${partiel}${haut({ allume: false })}`)}
<div class="deux"><div>${liste(r, faits, true)}</div>${cote}</div>`;
}

// ---------- l'entrée, sur la page du build ----------
export function entree(s) {
  const { resultat: r, faits = [], maintenant: m, demande, icones, build } = s;
  const o = { build, budget: s.budget, icones, legende: legende(faits) };
  const aller = (t) => `<a class="bouton" href="${adresse(build)}/upgrade">${t}</a>`;
  const autre = `<details class="relance"><summary>Recalculer avec une autre somme</summary>${monnaie({ ...o, texte: 'Recalculer', allume: false })}</details>`;
  if (demande) return `<section class="entree"><h2>Comment upgrade ?</h2><p>${demande.muet ? 'Le Mac ne répond pas : le calcul partira à son réveil.' : 'Calcul en cours, environ une minute.'}</p>${aller('Suivre le calcul')}</section>`;
  if (r && m - new Date(r.prix_le) <= VIEUX_MS) {
    const reste = pas(r).filter((p) => !faits.includes(p.id));
    if (reste.length) {
      const p = reste[0];
      return `<section class="entree suivie"><div><h2>Comment upgrade ?</h2><p>${pl(reste.length, 'chose', 'choses')} à faire. La prochaine : <strong>${titrePas(p)}</strong>${p.talents ? '' : `, ${e(p.prix.texte)}`}.</p></div>${aller('Voir la liste')}${autre}</section>`;
    }
  }
  return `<section class="entree"><h2 class="cache">Comment upgrade ?</h2>${monnaie(o)}<p class="sous">Ton équipement, tes talents et tes gemmes sont relus tout seuls.</p></section>`;
}

// Le nom de l'onglet : il le voit depuis le jeu sans ouvrir la page.
export function onglet(s) {
  if (s.demande?.muet) return 'Le Mac ne répond pas';
  if (s.demande) return 'Calcul en cours…';
  if (s.erreur) return 'Calcul raté';
  if (!s.resultat) return 'Comment upgrade ?';
  const n = pas(s.resultat).filter((p) => !(s.faits || []).includes(p.id)).length;
  return n ? `Prêt : ${pl(n, 'chose', 'choses')} à faire` : 'Prêt : rien à faire';
}

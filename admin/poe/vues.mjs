// Les écrans de l'espace Path of Exile 2. Même palette et mêmes polices que le guide
// de build (gaming/poe2/guide-warp/page.css côté Jarvis) : on passe de l'un à l'autre sans rupture.

import fs from 'node:fs';
import { echapper, dateCourte, dateHeure } from '../vues.mjs';
import { entree, ecran, avantApres, onglet, pas } from './upgrade/ecran.mjs';

export const ETATS = {
  joue: 'Tu le joues',
  pret: 'Prêt à jouer',
  theorique: 'Jamais essayé en jeu',
  ancien: 'Mis de côté',
};
const ORDRE = Object.keys(ETATS);
const SEMAINE_MS = 7 * 24 * 3600 * 1000;
const ATTENTE_LONGUE_MS = 20 * 60 * 1000;

const STYLE = `
@font-face{font-family:Alegreya;src:url(/admin/poe/police/alegreya-400.woff2) format("woff2");font-weight:400;font-display:swap}
@font-face{font-family:Alegreya;src:url(/admin/poe/police/alegreya-500.woff2) format("woff2");font-weight:500;font-display:swap}
@font-face{font-family:Alegreya;src:url(/admin/poe/police/alegreya-700.woff2) format("woff2");font-weight:700;font-display:swap}
@font-face{font-family:Grenze;src:url(/admin/poe/police/grenze.woff2) format("woff2");font-weight:500 600;font-display:swap}
:root{--nuit:#10242c;--pont:#183540;--rive:#24495a;--craie:#edf2ec;--brume:#b3c6ca;--foudre:#ffd566;color-scheme:dark}
*{box-sizing:border-box}
html{-webkit-text-size-adjust:100%;background:var(--nuit)}
body{margin:0;background:var(--nuit);color:var(--craie);font:400 18px/1.45 Alegreya,"Gill Sans",sans-serif;font-variant-numeric:lining-nums tabular-nums}
a{color:inherit}
h1,h2,h3,.gros{font-family:Grenze,Georgia,serif;font-weight:500;line-height:1.05;text-wrap:balance;margin:0}
h1{font-size:clamp(38px,5vw,60px)}
h2{font-size:clamp(27px,3vw,36px)}
h3{font-size:26px}
p{margin:0;text-wrap:pretty}
:focus-visible{outline:3px solid var(--foudre);outline-offset:3px}
.page{max-width:1160px;margin:0 auto;padding:0 max(20px,env(safe-area-inset-right)) 96px max(20px,env(safe-area-inset-left))}
.barre{border-bottom:1px solid var(--rive)}
.barre .page{display:flex;align-items:center;gap:20px;padding-top:max(8px,env(safe-area-inset-top));padding-bottom:8px}
.barre a,.barre button{font:500 17px/1 Alegreya,sans-serif;color:var(--brume);text-decoration:none;background:none;border:0;padding:0;min-height:44px;display:inline-flex;align-items:center;cursor:pointer}
.barre a:hover,.barre button:hover{color:var(--craie)}
.barre .ici{color:var(--craie);font-weight:700;margin-right:auto}
.choix{display:flex;gap:4px;overflow-x:auto;scrollbar-width:none;margin:0 -20px;padding:16px 20px 0}
.choix a{flex:none;min-height:44px;display:inline-flex;align-items:center;padding:0 14px;border-radius:8px;font-weight:500;text-decoration:none;color:var(--brume);white-space:nowrap}
.choix a:hover{background:var(--pont);color:var(--craie)}
.choix a[aria-current]{background:var(--craie);color:var(--nuit);font-weight:700}
.sous{color:var(--brume)}
.bouton{min-height:48px;padding:0 20px;border:0;border-radius:8px;background:var(--craie);color:var(--nuit);font:700 18px/1.1 Alegreya,sans-serif;cursor:pointer;text-decoration:none;display:inline-flex;align-items:center;justify-content:center;text-align:center}
.bouton.second{background:var(--rive);color:var(--craie)}
.bouton:hover{filter:brightness(1.08)}
.etat{font-weight:500;color:var(--brume);white-space:nowrap}
.etat.joue{color:var(--foudre);font-weight:700}

.accueil{display:grid;gap:56px;padding-top:36px}
.perso{display:grid;gap:4px}
.perso .liste{margin-top:18px}
.liste{list-style:none;margin:0;padding:0;border-top:1px solid var(--rive)}
.liste li{border-bottom:1px solid var(--rive)}
.liste a{display:grid;gap:6px;padding:18px 0 20px;text-decoration:none}
.liste a:hover h3{text-decoration:underline;text-decoration-thickness:2px;text-underline-offset:5px}
.liste .haut{display:flex;justify-content:space-between;align-items:baseline;gap:4px 16px;flex-wrap:wrap}
.liste .ancien h3{color:var(--brume)}
.nouvelle{padding:16px 0;border-top:1px solid var(--rive);display:grid;gap:6px}
.nouvelle strong{font-size:20px;line-height:1.25}
.touche,.nouvelle .touche a{color:var(--foudre);font-weight:500}
.nouvelle .touche{color:inherit;font-weight:400}
.nouvelles h2{margin-bottom:16px}
summary{cursor:pointer;min-height:44px;display:flex;align-items:center;color:var(--brume);font-weight:500}
@media(min-width:960px){.accueil{grid-template-columns:minmax(0,1.65fr) minmax(0,1fr);gap:72px;padding-top:56px}.accueil .persos{grid-column:1}.accueil .nouvelles{grid-column:2;grid-row:1}}
.persos{display:grid;gap:56px;align-content:start}

.fiche{padding-top:32px;display:grid;gap:44px}
.titre{display:grid;gap:12px}
.titre .resume{font-size:21px;line-height:1.4;max-width:34em}
.infos{display:flex;flex-wrap:wrap;gap:2px 18px;color:var(--brume)}
.chiffres{margin:0;border-top:1px solid var(--rive)}
.chiffres div{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:baseline;gap:0 20px;padding:12px 0;border-bottom:1px solid var(--rive)}
.chiffres dt{color:var(--brume);flex:1 1 200px}
.chiffres dd{margin:0;font-size:29px}
.pour{display:grid;gap:32px}
.pour ul{margin:12px 0 0;padding:0;list-style:none;display:grid;gap:10px}
.pour li{padding-left:18px;position:relative}
.pour li::before{content:"";position:absolute;left:0;top:.6em;width:8px;height:3px;background:var(--brume)}
.pour .forces li::before{background:var(--foudre)}
.actions{display:grid;gap:32px;align-content:start}
.codes{display:grid;gap:12px}
.code{display:grid;grid-template-columns:1fr auto;gap:4px 14px;align-items:center;background:var(--pont);border-radius:10px;padding:14px 16px}
.code details{grid-column:1/-1}
.code summary{font-size:16px;min-height:32px;width:max-content}
.code textarea{margin-top:8px}
.code button{min-width:148px}
textarea{width:100%;font:400 18px/1.4 Alegreya,sans-serif;color:var(--craie);background:var(--pont);border:1px solid var(--rive);border-radius:10px;padding:12px 14px;min-height:120px;resize:vertical}
textarea::placeholder{color:var(--brume);opacity:1}
.code textarea{font:13px/1.35 ui-monospace,Menlo,monospace;min-height:110px;background:var(--nuit)}
.demande form{display:grid;gap:12px;margin-top:14px}
.demande .bouton{justify-self:start}
.flash{background:var(--foudre);color:var(--nuit);font-weight:500;border-radius:8px;padding:12px 14px;margin-top:14px}
.passees{list-style:none;margin:20px 0 0;padding:0}
.passees li{border-top:1px solid var(--rive);padding:14px 0;display:grid;gap:4px;overflow-wrap:anywhere}
@media(min-width:960px){.choix{margin:0;padding:20px 0 0;flex-wrap:wrap}.fiche{grid-template-columns:minmax(0,1.5fr) minmax(0,1fr);gap:56px 72px;padding-top:44px}.titre{grid-column:1/-1}.pour{grid-template-columns:1fr 1fr}.detail{display:grid;gap:44px;align-content:start}}
@media(max-width:959px){.detail{display:contents}.actions{order:-1}.titre{order:-2}}
${fs.readFileSync(new URL('./upgrade/upgrade.css', import.meta.url), 'utf8')}`;

const COPIER = `document.addEventListener('click',async e=>{const b=e.target.closest('[data-code]');if(!b)return;
const z=document.getElementById(b.dataset.code),dire=t=>{b.textContent=t;clearTimeout(b.m);b.m=setTimeout(()=>{b.textContent='Copier le code'},2500)};
try{await navigator.clipboard.writeText(z.value);dire('Code copié')}
catch{z.closest('details').open=true;z.focus();z.select();dire(document.execCommand('copy')?'Code copié':'Copie-le ici')}});
document.querySelector('.choix [aria-current]')?.scrollIntoView({inline:'center',block:'nearest'});`;

function gabarit(titre, corps, nonce, script = COPIER) {
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="robots" content="noindex,nofollow"><meta name="theme-color" content="#10242c">
<meta name="apple-mobile-web-app-title" content="Builds PoE2">
<title>${echapper(titre)}</title><style>${STYLE}</style></head><body>${corps}<script nonce="${nonce}">${script}</script></body></html>`;
}

// Dans la fenêtre de Jarvis il n'y a ni autre rubrique ni session à fermer.
const barre = (gauche, fenetre) => `<header class="barre"><div class="page">${gauche}${fenetre ? '' : `
<a href="/admin">Pages refaites</a>
<form method="post" action="/admin/deconnexion"><button type="submit">Sortir</button></form>`}</div></header>`;

// Ce que Jarvis n'a pas pu relire sur le Mac : la page montre la dernière version lisible et le dit.
const avis = (liste = []) => (liste.length ? `<div class="flash" role="status">${liste.map((a) => `<p>${echapper(a.texte)}</p>`).join('')}</div>` : '');

const etat = (b) => `<span class="etat ${b.etat}">${ETATS[b.etat]}</span>`;
const parEtat = (builds) => [...builds].sort((a, b) => ORDRE.indexOf(a.etat) - ORDRE.indexOf(b.etat));
const adresse = (b) => `/admin/poe/b/${b.id}`;

function source(s) {
  if (!s) return '';
  if (!/^https?:\/\//.test(s)) return `<span class="sous">Source : ${echapper(s)}</span>`;
  let hote = s;
  try { hote = new URL(s).hostname.replace(/^www\./, ''); } catch { /* adresse illisible : on la montre telle quelle */ }
  return `<span class="sous">Source : <a href="${echapper(s)}" target="_blank" rel="noopener noreferrer">${echapper(hote)}</a></span>`;
}

function nouvelle(n, builds) {
  const touches = (n.builds || []).map((id) => builds.find((b) => b.id === id)).filter(Boolean);
  return `<article class="nouvelle"><span class="sous">${dateCourte(n.date)}</span><strong>${echapper(n.titre)}</strong>
<p>${echapper(n.texte)}</p>
${touches.length ? `<p class="touche">Touche ${touches.map((b) => `<a href="${adresse(b)}">${echapper(b.nom)}</a>`).join(', ')}</p>` : ''}${source(n.source)}</article>`;
}

function listeBuilds(builds, recentes) {
  const neuf = (b) => recentes.find((n) => (n.builds || []).includes(b.id));
  return `<ul class="liste">${parEtat(builds).map((b) => `<li class="${b.etat}"><a href="${adresse(b)}"><span class="haut"><h3>${echapper(b.nom)}</h3>${etat(b)}</span>
<p>${echapper(b.resume)}</p><span class="sous">${echapper(b.classe)}, niveau ${echapper(b.niveau)}</span>${neuf(b) ? `<span class="touche">Cette semaine : ${echapper(neuf(b).titre)}</span>` : ''}</a></li>`).join('')}</ul>`;
}

export function pageAccueil({ espace, perso, maintenant, nonce, fenetre }) {
  const { persos, builds } = espace;
  const sansPerso = builds.filter((b) => !b.perso);
  const groupes = [
    ...persos.map((p) => ({
      id: p.id, court: p.nom, titre: p.nom,
      sous: `${echapper(p.classe)}, niveau ${echapper(p.niveau)}. Ligue ${echapper(p.ligue)}.${p.lu_le ? ` Relevé en jeu le ${dateCourte(p.lu_le)}.` : ''}`,
      builds: builds.filter((b) => b.perso === p.id),
    })),
    ...(sansPerso.length ? [{ id: 'sans', court: 'Sans perso', titre: 'Pour un autre perso', sous: 'Aucun de tes persos ne les joue pour l’instant.', builds: sansPerso }] : []),
  ];
  const tri = [...espace.nouveautes].sort((a, b) => String(b.date).localeCompare(String(a.date)));
  const recentes = tri.filter((n) => maintenant - new Date(n.date) < SEMAINE_MS);
  const anciennes = tri.filter((n) => !recentes.includes(n));
  const choisi = groupes.find((g) => g.id === perso);
  const onglet = (id, nom, actif) => `<a href="/admin/poe${id ? `?perso=${encodeURIComponent(id)}` : ''}"${actif ? ' aria-current="true"' : ''}>${echapper(nom)}</a>`;
  const choix = groupes.length > 1
    ? `<nav class="choix" aria-label="Choisir un perso">${onglet('', 'Tous', !choisi)}${groupes.map((g) => onglet(g.id, g.court, g === choisi)).join('')}</nav>`
    : '';
  const sections = (choisi ? [choisi] : groupes)
    .map((g) => `<section class="perso"><h1>${echapper(g.titre)}</h1><p class="sous">${g.sous}</p>${g.builds.length ? listeBuilds(g.builds, recentes) : '<p class="liste">Aucun build pour ce perso.</p>'}</section>`)
    .join('');
  return gabarit('Mes builds Path of Exile 2', `${barre('<span class="ici">Mes builds</span>', fenetre)}<main class="page">${choix}${avis(espace.avis)}
<div class="accueil"><div class="persos">${sections || '<p>Aucun build publié pour l’instant.</p>'}</div>
<section class="nouvelles"><h2>Nouveau cette semaine</h2>
${recentes.map((n) => nouvelle(n, builds)).join('') || '<p class="sous">Rien de noté ces sept derniers jours.</p>'}
${anciennes.length ? `<details><summary>Les semaines d’avant (${anciennes.length})</summary>${anciennes.map((n) => nouvelle(n, builds)).join('')}</details>` : ''}
${espace.patch ? `<p class="sous" style="margin-top:20px">Version du jeu : ${echapper(espace.patch)}. Page mise à jour le ${dateCourte(espace.maj)}.</p>` : ''}</section></div></main>`, nonce);
}

const FLASH = {
  demande: 'C’est envoyé. Atlas s’y met dans les minutes qui viennent, et tu retrouves la conversation dans Jarvis.',
  vide: 'Écris ce que tu veux changer avant d’envoyer.',
};

function suivi(d, maintenant, fenetre) {
  if (d.faite_le) return `Fait le ${dateHeure(d.faite_le)}${d.reponse ? ` : ${echapper(d.reponse)}` : ''}`;
  if (d.transmise_le) return `Atlas y travaille depuis le ${dateHeure(d.transmise_le)}`;
  if (maintenant - new Date(d.demandee_le) > ATTENTE_LONGUE_MS) return `Pas encore partie chez Atlas : ${fenetre ? 'elle repart à ta prochaine visite de cette page' : 'le Mac est sans doute éteint, elle partira à son réveil'}`;
  return `Envoyée le ${dateHeure(d.demandee_le)}, Atlas la reçoit dans quelques minutes`;
}

// `upgrade` : l'état de « Comment upgrade ? » pour ce build, absent si le build ne sait pas se calculer.
export function pageBuild({ espace, build: b, demandes, message, maintenant, nonce, upgrade, fenetre }) {
  const perso = espace.persos.find((p) => p.id === b.perso);
  const nouvelles = espace.nouveautes.filter((n) => (n.builds || []).includes(b.id)).sort((x, y) => String(y.date).localeCompare(String(x.date)));
  const siens = demandes.filter((d) => d.build === b.id).reverse();
  const points = (titre, classe, liste) => (liste?.length ? `<section class="${classe}"><h2>${titre}</h2><ul>${liste.map((x) => `<li>${echapper(x)}</li>`).join('')}</ul></section>` : '');
  return gabarit(b.nom, `${barre('<a class="ici" href="/admin/poe">Mes builds</a>', fenetre)}<main class="page">
<nav class="choix" aria-label="Changer de build">${parEtat(espace.builds).map((x) => `<a href="${adresse(x)}"${x === b ? ' aria-current="page"' : ''}>${echapper(x.nom)}</a>`).join('')}</nav>${avis(espace.avis?.filter((a) => a.build === b.id))}
<div class="fiche">
<div class="titre"><h1>${echapper(b.nom)}</h1>
<p class="infos">${etat(b)}<span>${echapper(b.classe)}</span><span>Niveau ${echapper(b.niveau)}</span><span>${perso ? `Perso ${echapper(perso.nom)}` : 'Sans perso pour l’instant'}</span></p>
<p class="resume">${echapper(b.resume)}</p></div>
${upgrade ? entree(upgrade) : ''}
<div class="detail">
${upgrade?.resultat && pas(upgrade.resultat).length ? avantApres(upgrade.resultat) : b.chiffres?.length ? `<section><h2 style="margin-bottom:14px">En chiffres</h2><dl class="chiffres">${b.chiffres.map((c) => `<div><dt>${echapper(c.nom)}</dt><dd class="gros">${echapper(c.valeur)}</dd></div>`).join('')}</dl></section>` : ''}
<div class="pour">${points('Ce qu’il fait bien', 'forces', b.forces)}${points('Ses limites', 'limites', b.limites)}</div>
${nouvelles.length ? `<section class="nouvelles"><h2>Ce qui a changé pour lui</h2>${nouvelles.map((n) => nouvelle({ ...n, builds: [] }, [])).join('')}</section>` : ''}
<p class="sous">Calculé pour la version ${echapper(b.patch)} du jeu, mis à jour le ${dateCourte(b.maj)}.</p>
</div>
<div class="actions">
${b.guide ? `<a class="bouton${upgrade ? ' second' : ''}" href="/admin/poe/g/${b.id}">Ouvrir le guide complet</a>` : '<p class="sous">Pas encore de guide pour ce build. Tu peux le demander à Atlas plus bas.</p>'}
${b.variantes?.length ? `<section class="codes"><h2>Path of Building</h2>${b.variantes.map((v, i) => `<div class="code"><strong>${echapper(v.nom)}</strong><button class="bouton second" type="button" data-code="code-${i}">Copier le code</button>
<details><summary>Voir le code</summary><textarea id="code-${i}" readonly aria-label="Code ${echapper(v.nom)}">${echapper(v.code)}</textarea></details></div>`).join('')}</section>` : ''}
<section class="demande" id="demande"><h2>${upgrade ? 'Demander autre chose' : 'Demander une amélioration'}</h2>
${FLASH[message] ? `<p class="flash" role="status">${FLASH[message]}</p>` : ''}
<form method="post" action="${adresse(b)}/demande"><textarea name="texte" required maxlength="5000" aria-label="Ce que tu veux changer sur ce build" placeholder="Ex. : ${upgrade ? 'un build pour mon prochain perso, ou jouer sans tenir de touche' : 'plus de mana sans perdre de dégâts, avec 2 divines'}"></textarea>
<button class="bouton" type="submit">Envoyer à Atlas</button></form>
${siens.length ? `<ul class="passees">${siens.map((d) => `<li><span>${echapper(d.texte)}</span><span class="sous">${suivi(d, maintenant, fenetre)}</span></li>`).join('')}</ul>` : ''}</section>
</div></div></main>`, nonce);
}

// Le navigateur ne fabrique rien : il échange l'écran que le serveur a rendu. `tour` écarte une réponse partie avant un clic.
const SUIVRE = `const z=document.getElementById('ecran'),ici=location.pathname;let minuteur,tour=0;
const attend=()=>z.dataset.attend==='1';
const suivre=()=>{clearTimeout(minuteur);if(attend()||!document.hidden)minuteur=setTimeout(relire,attend()?3000:15000)};
const champs=()=>[...z.querySelectorAll('.monnaie input')];
// Une somme en cours de frappe survit au changement d'écran.
const poser=d=>{const tapes=champs().filter(i=>i.value!==i.defaultValue).map(i=>[i.name,i.value,i===document.activeElement]);z.innerHTML=d.html;
for(const [n,v,la] of tapes){const i=champs().find(x=>x.name===n);if(i&&!i.disabled){i.value=v;if(la)i.focus()}}
z.dataset.cle=d.cle;z.dataset.attend=d.attend?'1':'';z.dataset.resultat=d.resultat;document.title=d.titre};
async function demander(chemin,options){const n=++tour,r=await fetch(ici+chemin,options);if(r.redirected||r.status===401){location.reload();return false}
if(r.status===204||n!==tour)return false;if(!r.ok)throw new Error(r.status);const d=await r.json();if(n!==tour)return false;poser(d);return true}
async function relire(){try{await demander('/etat?cle='+z.dataset.cle)}catch{}suivre()}
document.addEventListener('visibilitychange',()=>{if(!document.hidden)relire()});
addEventListener('pageshow',e=>{if(e.persisted)relire()});
document.addEventListener('click',async e=>{const b=e.target.closest('[data-fait],[data-remettre]');if(!b)return;
const fait='fait' in b.dataset;b.disabled=true;
try{const change=await demander('/fait',{method:'POST',body:new URLSearchParams({pas:fait?b.dataset.fait:b.dataset.remettre,fait:fait?'1':'0',resultat:z.dataset.resultat})});
if(change&&fait){const c=z.querySelector('.pas.courant');(c||z.querySelector('h1')).scrollIntoView({block:'nearest'});c?.focus({preventScroll:true})}}
catch{b.disabled=false;b.textContent='Pas enregistré, réessaie'}suivre()});suivre();`;

export function pageUpgrade({ build: b, nonce, vue }) {
  return gabarit(vue.titre, `<header class="barre"><div class="page"><a class="ici" href="${adresse(b)}">‹&nbsp;${echapper(b.nom)}</a></div></header>
<main class="page up" id="ecran" data-cle="${vue.cle}" data-attend="${vue.attend ? '1' : ''}" data-resultat="${echapper(vue.resultat)}">${vue.html}</main>`, nonce, SUIVRE);
}
export const rendreUpgrade = (s) => ({ html: ecran(s), titre: onglet(s) });

// Le guide est une page autonome : on y pose seulement de quoi revenir au build.
export function injecterRetour(guide, b) {
  const lien = `<a href="${adresse(b)}" style="all:revert;display:block;padding:max(12px,env(safe-area-inset-top)) 20px 12px;background:#10242c;color:#edf2ec;font:500 17px/1.4 system-ui,sans-serif;text-decoration:none">‹ ${echapper(b.nom)}</a>`;
  return guide.replace(/<body[^>]*>/i, (balise) => balise + lien);
}

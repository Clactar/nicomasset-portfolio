const z = document.getElementById('ecran');
let minuteur; let frappe; let envoi; let relance; let tour = 0;
const adresse = () => z.dataset.adresse;
const ici = () => location.pathname + location.search;
const attend = () => Number(z.dataset.attend);
const suivre = () => { clearTimeout(minuteur); if (attend() || !document.hidden) minuteur = setTimeout(relire, attend() || 15000); };
const champs = () => [...z.querySelectorAll('input:not([type=hidden]),textarea:not([readonly])')];
// Sa bourse s'enregistre toute seule dès que l'écran la porte en haut ; sur « Combien as-tu ? », elle attend le bouton.
const enregistre = () => z.querySelector('.A-h [data-bourse]');
const cleDe = (i) => `${i.closest('.A-h') ? 'h' : ''}${i.name}`;
const large = (i) => {
  i.style.setProperty('--l', Math.max(1.4, i.value.length + 0.4));
  const nom = i.parentElement.querySelector('[data-un]');
  if (nom) nom.textContent = (Number(i.value.replace(/\s/g, '').replace(',', '.')) || 0) < 2 ? nom.dataset.un : nom.dataset.des;
};
const defilants = () => [...z.querySelectorAll('.A-g,.A-d')];
const hauteurs = () => [scrollY, ...defilants().map((x) => x.scrollTop)];
const remettre = ([page, ...l]) => { scrollTo(0, page || 0); defilants().forEach((x, i) => { x.scrollTop = l[i] || 0; }); };

// Les fiches de son perso arrivent avec l'écran ; celles du jeu, communes à tous, une seule fois, une fois la page affichée.
let bullesLues = '';
async function chargerBulles() {
  const { bulles } = z.dataset;
  if (!bulles || bulles === bullesLues) return;
  bullesLues = bulles;
  try {
    const r = await fetch(`/admin/poe/bulles/${bulles}.json`);
    if (!r.ok) throw new Error(r.status);
    const { cadres, ...jeu } = await r.json();
    document.head.append(Object.assign(document.createElement('style'), { textContent: cadres }));
    Bulles.charger(jeu);
  } catch { bullesLues = ''; /* pas d'infobulle cette fois : le prochain écran réessaie */ }
}
// Les deux colonnes défilent dans la page : une fiche ouverte ne reste pas en l'air.
document.addEventListener('scroll', (ev) => { if (!Bulles.figee && !ev.target.closest?.('.bulle')) Bulles.fermer(); }, { capture: true, passive: true });

// Au doigt : l'iPhone n'envoie de clic qu'à un élément qui en attend un, donc chaque fiche en attend un, pour elle et pour ses mots.
// Une fiche longue remplit l'écran du téléphone : la toucher hors d'un mot la ferme aussi.
let auDoigt = false;
document.addEventListener('pointerdown', (ev) => { auDoigt = ev.pointerType === 'touch'; }, true);
const toucherFiche = (ev) => {
  if (!auDoigt || ev.target.closest('.mot') || document.querySelectorAll('.bulle').length > 1) return;
  ev.stopPropagation();
  Bulles.fermer();
};
new MutationObserver(() => document.querySelectorAll('body>.bulle').forEach((x) => { x.onclick = toucherFiche; })).observe(document.body, { childList: true });

// L'arbre d'Atlas est plus grand que son cadre : il s'ouvre sur le talent entouré, puis garde la place où il l'a laissé.
const toile = () => z.querySelector('.toile');
const placeToile = () => { const t = toile(); return t && { arbre: t.dataset.arbre, x: t.scrollLeft, y: t.scrollTop }; };
function cadrer(avant) {
  const t = toile();
  if (!t) return;
  const memeArbre = avant?.arbre === t.dataset.arbre;
  if (memeArbre) t.scrollTo(avant.x, avant.y);
  const n = t.querySelector('.vise');
  if (!n) return;
  const [a, b] = [n.getBoundingClientRect(), t.getBoundingClientRect()];
  if (memeArbre && a.left >= b.left && a.right <= b.right && a.top >= b.top && a.bottom <= b.bottom) return;
  t.scrollTo(t.scrollLeft + a.left + a.width / 2 - b.left - b.width / 2, t.scrollTop + a.top + a.height / 2 - b.top - b.height / 2);
}
// Ce qu'il est en train d'écrire et ce qu'il a déplié survivent à la mise à jour du même écran.
function poser(d, ailleurs, garde) {
  // Un montant déjà enregistré se relit du serveur, qui le tient à jour : un achat coché le fait baisser.
  const tapes = champs().filter((i) => i === document.activeElement || (i.value !== i.defaultValue && (frappe || !i.closest('.champ') || !enregistre()))).map((i) => [cleDe(i), i.value, i === document.activeElement, i.selectionStart, i.selectionEnd]);
  const ouverts = [...z.querySelectorAll('details[open][id]')].map((x) => x.id);
  const y = hauteurs();
  const vue = placeToile();
  const gauche = z.querySelector('.A-g')?.scrollTop || 0;
  if (ailleurs || !Bulles.figee) Bulles.fermer();
  z.innerHTML = d.html;
  Bulles.charger({ fiches: d.fiches });
  if (!ailleurs) {
    for (const [cle, valeur, la, a, b] of tapes) {
      const i = champs().find((x) => cleDe(x) === cle);
      if (!i) continue;
      i.value = valeur;
      if (i.closest('.champ')) large(i);
      if (la) { i.focus({ preventScroll: true }); i.setSelectionRange(a, b); }
    }
    for (const id of ouverts) { const x = document.getElementById(id); if (x) x.open = true; }
  }
  remettre(ailleurs && !garde ? [0, ...(z.querySelector('.A-g') ? [gauche] : [])] : y);
  cadrer(vue);
  Object.assign(z.dataset, { cle: d.cle, attend: d.attend, resultat: d.resultat, adresse: d.adresse, relance: d.relance, bulles: d.bulles });
  document.title = d.titre;
  prevoir();
  chargerBulles();
}
// /admin/poe/farming#ritual : l'ancre est pour la page du cadre.
const ancrer = () => { const f = z.querySelector('.e-farming iframe'); if (f && location.hash) f.contentWindow.location.replace(f.getAttribute('src') + location.hash); };
// Une réponse partie avant un geste plus récent est écartée. Session perdue ou version changée : la page se recharge.
async function demander(url, options = {}, ailleurs = false, garde = false) {
  const n = ++tour;
  const r = await fetch(url, { redirect: 'manual', ...options, headers: { 'x-vue': ailleurs ? 'neuve' : z.dataset.cle } });
  if (r.type === 'opaqueredirect' || r.status === 401) { location.reload(); return false; }
  if (r.status === 204 || n !== tour) return false;
  if (!r.ok) throw new Error(r.status);
  const d = await r.json();
  if (d.version !== z.dataset.version) { location.reload(); return false; }
  if (n !== tour) return false;
  poser(d, ailleurs, garde);
  return true;
}
// Un guide ouvert garde sa place et ses cases : rien ne le redessine dans son dos.
async function relire() { try { if (!frappe && !envoi && !z.querySelector('iframe')) await demander(ici()); } catch { /* serveur muet : on repasse */ } suivre(); }
// Des pièces manquaient : si la page est encore ouverte à l'heure dite, elle relit seule. Le serveur n'en accepte qu'une.
const VEILLE_MS = 5 * 60 * 1000;
function prevoir() {
  clearTimeout(relance);
  const le = Date.parse(z.dataset.relance);
  if (le > Date.now()) relance = setTimeout(async () => {
    if (Date.now() - le > VEILLE_MS) return; // l'appareil dormait : personne n'attend
    try {
      await garder();
      await fetch(adresse(), { method: 'POST', redirect: 'manual', body: new URLSearchParams({ seule: '1', resultat: z.dataset.resultat }) });
    } catch { /* serveur muet : « Relire » reste là */ }
    relire();
  }, le - Date.now());
}
// Son perso se relit seul quand il ouvre la page ou y revient. Le serveur refuse s'il est assez frais.
async function relirePerso() {
  if (document.hidden) return;
  try { if ((await fetch(adresse().replace(/upgrade$/, 'lecture'), { method: 'POST', redirect: 'manual' })).status === 202) relire(); } catch { /* serveur muet : au prochain retour */ }
}
const geste = (corps) => demander(`${adresse()}/geste?ici=${encodeURIComponent(ici())}`, { method: 'POST', body: new URLSearchParams({ ...corps, resultat: z.dataset.resultat }) });
const lireBourse = (f) => Object.fromEntries(new FormData(f || z.querySelector('[data-bourse]')));
async function garder() {
  if (!frappe) return;
  clearTimeout(frappe); frappe = 0; envoi = true;
  try { await geste({ ...lireBourse(), geste: 'bourse' }); } catch (e) { if (!frappe) armer(3000); throw e; } finally { envoi = false; }
}
// Serveur muet : le montant reste dans le champ et repart jusqu'à ce qu'il soit gardé.
function armer(ms) { clearTimeout(frappe); frappe = setTimeout(() => garder().catch(() => {}).then(suivre), ms); }
// Un formulaire dont la réponse est une redirection : l'écran se relit ensuite.
async function envoyer(url, corps, formulaire) {
  tour++;
  const r = await fetch(url, { method: 'POST', redirect: 'manual', body: new URLSearchParams(corps) });
  if (r.status === 401) return location.reload();
  if (r.type !== 'opaqueredirect') throw new Error(r.status);
  formulaire?.reset();
  await demander(ici());
}
async function essayer(b, travail) {
  if (b) b.disabled = true;
  try { await travail(); } catch { if (b) { b.disabled = false; b.textContent = 'Pas enregistré, réessaie'; } }
  suivre();
}
// « Objet trouvé » : sans rien, le Mac lit la fiche affichée dans le jeu. Une capture part en JPEG, à sa taille.
const lireObjet = (corps, formulaire) => envoyer(adresse().replace(/upgrade$/, 'objet'), corps, formulaire);
async function capture(fichier) {
  const i = await createImageBitmap(fichier);
  const c = Object.assign(document.createElement('canvas'), { width: i.width, height: i.height });
  c.getContext('2d').drawImage(i, 0, 0);
  await lireObjet({ image: c.toDataURL('image/jpeg', 0.92) });
}
async function copier(b) {
  const code = document.getElementById(b.dataset.code);
  const dire = (t) => { b.textContent = t; clearTimeout(b.retour); b.retour = setTimeout(() => { b.textContent = 'Copier le code'; }, 2500); };
  try { await navigator.clipboard.writeText(code.value); dire('Code copié'); } catch {
    if (code.hidden) b.nextElementSibling.click();
    code.focus(); code.select();
    dire(document.execCommand('copy') ? 'Code copié' : 'Copie-le ici');
  }
}
// `garde` : un talent touché dans l'arbre. La page ne remonte pas, et « retour » ne les repasse pas un par un.
async function aller(url, garde) {
  history.replaceState({ y: hauteurs() }, '');
  try {
    await garder();
    const pris = await demander(url, {}, true, garde);
    if (pris && garde) {
      history.replaceState({}, '', url);
      z.querySelector('.toile .vise')?.focus({ preventScroll: true });
      // En étroit, la fiche est sous l'arbre : on l'amène, sinon rien ne semble s'être passé.
      const f = z.querySelector('.fichea');
      if (f && f.getBoundingClientRect().top > innerHeight - 160) f.scrollIntoView({ block: 'end' });
    } else if (pris) { history.pushState({}, '', url); ancrer(); z.querySelector('.A-d')?.focus({ preventScroll: true }); }
  } catch { location.href = url; }
  suivre();
}

document.addEventListener('click', (ev) => {
  const a = ev.target.closest('a[data-vue]');
  if (a && !ev.metaKey && !ev.ctrlKey && !ev.shiftKey) { ev.preventDefault(); aller(a.getAttribute('href'), 'garde' in a.dataset); return; }
  const b = ev.target.closest('button');
  if (!b) return;
  if (b.dataset.bascule) {
    for (const id of b.dataset.bascule.split(' ')) { const x = document.getElementById(id); x.hidden = !x.hidden; }
    if (b.dataset.ouvre) document.getElementById(b.dataset.ouvre).hidden = false;
  } else if ('deplie' in b.dataset) b.setAttribute('aria-expanded', b.getAttribute('aria-expanded') !== 'true');
  else if (b.dataset.code) copier(b);
  else if ('objet' in b.dataset) essayer(b, () => lireObjet({}));
  else if (b.dataset.mieux) essayer(b, async () => { await garder(); await envoyer(adresse().replace(/upgrade$/, 'mieux'), { place: b.dataset.mieux }); });
  else if (b.dataset.geste) essayer(b, async () => { await garder(); await geste(Object.fromEntries(new URLSearchParams(b.dataset.geste))); });
  else if ('relire' in b.dataset) essayer(b, () => { clearTimeout(frappe); frappe = 0; return envoyer(adresse(), lireBourse()); });
});
document.addEventListener('submit', (ev) => {
  const f = ev.target;
  if (!f.matches('[data-bourse],[data-demande],[data-coller]')) return;
  ev.preventDefault();
  const b = ev.submitter || f.querySelector('button');
  if ('coller' in f.dataset) essayer(b, () => lireObjet({ texte: f.elements.texte.value }, f));
  else if ('demande' in f.dataset) essayer(b, () => envoyer(f.action, new FormData(f), f));
  else if (b) essayer(b, () => { clearTimeout(frappe); frappe = 0; return envoyer(adresse(), lireBourse(f)); });
  else garder().catch(() => {});
});
document.addEventListener('input', (ev) => {
  if (!ev.target.closest('.champ')) return;
  // Le budget du haut et celui de l'écran sont le même.
  for (const i of z.querySelectorAll(`.champ input[name=${ev.target.name}]`)) { if (i !== ev.target) i.value = ev.target.value; large(i); }
  if (enregistre()) armer(700);
});
// Un clic dans un montant le sélectionne en entier, à chaque fois : on tape par-dessus.
document.addEventListener('click', (ev) => { if (ev.target.matches('.champ input')) ev.target.select(); });
document.addEventListener('change', (ev) => {
  const [fichier] = ev.target.files || [];
  if (!fichier) return;
  ev.target.value = '';
  essayer(ev.target.form.querySelector('button'), () => capture(fichier));
});
// Une capture ou un texte se colle où qu'il soit dans l'écran ; un texte collé dans un champ y reste.
document.addEventListener('paste', (ev) => {
  const f = z.querySelector('[data-coller]');
  if (!f) return;
  const fichier = [...ev.clipboardData.files].find((x) => x.type.startsWith('image/'));
  const texte = ev.target.closest?.('input,textarea') ? '' : ev.clipboardData.getData('text/plain').trim();
  if (!fichier && !texte) return;
  ev.preventDefault();
  document.getElementById('coller').open = true;
  essayer(f.querySelector('button'), () => (fichier ? capture(fichier) : lireObjet({ texte })));
});
addEventListener('popstate', async (ev) => {
  try { await demander(ici(), {}, true); ancrer(); remettre(ev.state?.y || []); } catch { location.reload(); }
  suivre();
});
document.addEventListener('visibilitychange', () => { if (!document.hidden) { relire(); relirePerso(); } });
addEventListener('focus', relirePerso);
addEventListener('pageshow', (ev) => { if (ev.persisted) relire(); });
ancrer();
cadrer();
suivre();
prevoir();
relirePerso();
Bulles.charger({ fiches: JSON.parse(document.getElementById('fiches').textContent) });
chargerBulles();

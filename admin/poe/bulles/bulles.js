// Les infobulles du jeu. Survol : la fiche. Alt : elle se fige, montre le détail, et ses mots-clés s'ouvrent à leur tour.
// Bulles.charger({fiches, def, mots}) puis n'importe quel élément [data-i="clé"] ; Bulles.montrer(fiche, rect) pour une cible dessinée (l'arbre).
window.Bulles = (() => {
  const D = { fiches: {}, def: {}, mots: {} }, pile = [], esc = (t) => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  let alt = false, cible = null, motif = null, appris = false, doigt = false;
  try { appris = localStorage.getItem('poe-bulles-alt') === '1'; } catch { /* navigation privée */ }

  let tus = [];                                                                       // les mots déjà ouverts ne renvoient pas vers eux-mêmes
  const mot = (i, t) => (D.def[i] && !tus.includes(i) ? `<span class="mot" data-mot="${esc(i)}">${esc(t)}</span>` : esc(t));
  const chercher = (t) => {
    if (!motif) { const m = Object.keys(D.mots).sort((a, b) => b.length - a.length).map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')); motif = m.length ? new RegExp(`(?<![\\w'-])(?:${m.join('|')})(?![\\w'])`, 'g') : /$^/g; }
    let r = '', p = 0;
    for (const m of t.matchAll(motif)) { r += esc(t.slice(p, m.index)) + mot(D.mots[m[0]], m[0]); p = m.index + m[0].length; }
    return r + esc(t.slice(p));
  };
  // le jeu balise ses textes : [Id|texte affiché]
  const riche = (t) => t.split(/(\[[^\]]+\])/).map((x) => { const m = x.match(/^\[([^\]|]+)(?:\|([^\]]+))?\]$/); return m ? (D.def[m[1]] ? mot(m[1], m[2] || m[1]) : esc(m[2] || m[1])) : chercher(x); }).join('');
  const ligne = ([g, t]) => { if (g === 'a') return `<p class="l-a">${esc(t)}</p>`; const p = g === 'p' && t.indexOf(': '); return `<p class="l-${g === '+' ? 'g' : g}">${p > 0 ? `${riche(t.slice(0, p + 1))} <b>${riche(t.slice(p + 2))}</b>` : riche(t)}</p>`; };
  const corps = (f, detail) => {
    const blocs = (detail && f.d) || f.b;
    return `<header class="t-${f.t}${f.n.length > 1 ? ' double' : ''}">${f.n.map((x) => `<span>${esc(x)}</span>`).join('')}</header><div class="corps s-${f.t}">${blocs.map((b) => `<div>${b.map(ligne).join('')}</div>`).join('')}</div>` +
      (!detail && !appris && !doigt && f.t !== 'mot' ? '<footer>Tiens <kbd>Alt</kbd> pour figer et voir le détail</footer>' : '');
  };

  const placer = (el, r, mot) => {
    el.style.maxHeight = `${innerHeight - 16}px`;
    const l = el.offsetWidth, h = el.offsetHeight, m = 10;
    let x = r.right + m, y = r.top + r.height / 2 - h / 2;
    if (x + l > innerWidth - 8) x = r.left - m - l;
    if (mot) { x = Math.max(8, Math.min(innerWidth - l - 8, r.left + r.width / 2 - l / 2)); y = r.bottom + 4 + h > innerHeight - 8 ? r.top - 4 - h : r.bottom + 4; } else if (x < 8) { x = Math.max(8, Math.min(innerWidth - l - 8, r.left + r.width / 2 - l / 2)); y = r.top - m - h < 8 ? r.bottom + m : r.top - m - h; }
    el.style.left = `${Math.round(x)}px`; el.style.top = `${Math.round(Math.max(8, Math.min(innerHeight - h - 8, y)))}px`;
  };
  const fermer = (n = 0) => { while (pile.length > n) pile.pop().el.remove(); if (!n && cible) { cible.el?.removeAttribute?.('aria-describedby'); cible = null; } };
  const poser = (f, r, n, detail) => {
    fermer(n);
    const el = document.createElement('div');
    el.className = `bulle${detail ? ' fige' : ''}`; el.id = `bulle-${n}`; el.setAttribute('role', 'tooltip'); el.innerHTML = corps(f, detail);
    document.body.append(el); pile.push({ el, f, r }); if (el.scrollHeight > innerHeight - 18) el.classList.add('large'); placer(el, r, f.t === 'mot');
    return el;
  };
  const montrer = (f, r, el = null, extra) => { if (alt && pile.length) return; poser(f, r, 0, alt); cible = { f, r, el, extra }; el?.setAttribute?.('aria-describedby', 'bulle-0'); };
  const cacher = () => { if (!alt) fermer(); };

  const surLa = (el) => el && el.isConnected && (el.matches(':hover') || el === document.activeElement);
  const basculer = (v) => {
    if (alt === v) return;
    alt = v; document.documentElement.classList.toggle('alt', v);
    if (!pile.length || !cible) return;
    if (v && !appris) { appris = true; try { localStorage.setItem('poe-bulles-alt', '1'); } catch { /* idem */ } }
    const c = cible;
    if (v) { poser(c.f, c.r, 0, true); cible = c; } else if (c.el && surLa(c.el)) { poser(c.f, c.r, 0, false); cible = c; } else fermer();
  };

  // une cible large (une ligne de liste) s'ancre sur son icône ou sur la souris, jamais au bout de la ligne
  const ancre = (el, e) => { const i = el.querySelector(':scope > img, :scope > header > img'), r = (i || el).getBoundingClientRect(); return !i && r.width > 260 && e ? new DOMRect(e.clientX - 8, r.top, 16, r.height) : r; };
  const ouvrir = (el, e) => { const f = D.fiches[el.dataset.i]; if (f && cible?.el !== el) montrer(f, ancre(el, e), el); };
  const niveau = (x) => pile.findIndex((p) => p.el.contains(x));
  const ouvrirMot = (m) => { const n = niveau(m), i = m.dataset.mot, d = D.def[i]; if (n < 0 || !d || pile[n + 1]?.mot === i) return; fermer(n + 1); const L = d[1].split(/\n+/).filter(Boolean).map((t) => [['q', t]]); tus = [i, ...pile.map((p) => p.mot).filter(Boolean)]; poser({ t: 'mot', n: [d[0] || m.textContent], b: L }, m.getBoundingClientRect(), n + 1, true); tus = []; pile[n + 1].mot = i; };

  let genre = 'mouse', quand = 0; document.addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') quand = performance.now(); genre = e.pointerType; if (genre === 'touch' && pile.length && niveau(e.target) < 0) fermer(); }, true);
  const auDoigt = (e) => e.pointerType === 'touch' || (quand && performance.now() - quand < 1500);                       // un toucher est suivi d'une fausse souris
  document.addEventListener('pointerover', (e) => {
    if (auDoigt(e)) return;
    doigt = false; basculer(e.altKey);
    const m = e.target.closest?.('.mot'); if (m && alt) return ouvrirMot(m);
    const el = e.target.closest?.('[data-i]'); if (el && !(alt && pile.length)) ouvrir(el, e);
  });
  document.addEventListener('pointerout', (e) => { if (!auDoigt(e) && !alt && cible?.el && !cible.el.contains(e.relatedTarget)) fermer(); });
  document.addEventListener('pointermove', (e) => { if (!auDoigt(e)) basculer(e.altKey); }, { passive: true });
  document.documentElement.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse' && !document.hasFocus()) window.focus(); });
  addEventListener('keydown', (e) => { if (e.key === 'Alt') { if (pile.length) e.preventDefault(); basculer(true); } else if (e.key === 'Escape') { alt = false; document.documentElement.classList.remove('alt'); fermer(); } });
  addEventListener('keyup', (e) => { if (e.key === 'Alt') { e.preventDefault(); basculer(false); } });
  addEventListener('blur', () => basculer(false));
  document.addEventListener('focusin', (e) => { const el = e.target.closest?.('[data-i]'); if (el && e.target.matches(':focus-visible')) ouvrir(el); });
  document.addEventListener('focusout', () => { if (!doigt) cacher(); });
  addEventListener('scroll', () => { if (!alt) fermer(); }, { passive: true });
  addEventListener('resize', () => fermer());
  // au doigt : toucher ouvre la fiche détaillée, toucher un mot l'explique, toucher ailleurs ferme
  document.addEventListener('click', (e) => {
    if (genre !== 'touch') return;
    doigt = true;
    const m = e.target.closest('.mot'); if (m) return ouvrirMot(m);
    const n = niveau(e.target); if (n >= 0) return fermer(n + 1);
    const el = e.target.closest('[data-i]'), f = el && D.fiches[el.dataset.i];
    if (e.target.closest('a,button:not([data-i]),input,canvas')) return;
    fermer(); if (f) { poser(f, ancre(el), 0, true); cible = { f, r: null, el }; }
  });

  return { charger(x) { Object.assign(D.fiches, x.fiches); Object.assign(D.def, x.def); Object.assign(D.mots, x.mots); motif = null; }, montrer, cacher, fermer, figer: (f, r) => { doigt = true; fermer(); poser(f, r, 0, true); cible = { f, r, el: null }; },
    get figee() { return alt && pile.length > 0; }, get alt() { return alt; }, auDoigt, D };
})();

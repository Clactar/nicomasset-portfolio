// Ses points d'Atlas : ce qu'il a déjà pris, et le suivant.
//
// L'arbre vient de Jarvis (`espace.atlas`, contrat dans gaming/poe2/atlas/CONTRAT.md). Ce qu'il coche vit ici, dans poe/atlas.json
// sur le volume : { id du talent: { pris, le } }. Le geste le plus récent gagne, entre la fenêtre du Mac et le site comme contre
// ce qu'Atlas a lu sur son écran de jeu (`atlas.lu`).

const ID = /^[\w.:-]{1,60}$/;
const temps = (iso) => Date.parse(iso) || 0;

// Ce qui ferait tomber l'écran est refusé à l'arrivée ; le reste s'affiche sans.
export function defautAtlas(a) {
  if (!Array.isArray(a?.arbres) || !a.arbres.length) return 'atlas : arbres est attendu';
  const vus = new Set();
  for (const x of a.arbres) {
    if (!ID.test(x?.id || '') || vus.has(x.id) || !x.nom || !Array.isArray(x.noeuds)) return `atlas : arbre « ${x?.id} » invalide ou en double`;
    vus.add(x.id);
  }
  const ids = new Set();
  for (const n of a.arbres.flatMap((x) => x.noeuds)) {
    if (!ID.test(n?.id || '') || ids.has(n.id) || !n.nom) return `atlas : talent « ${n?.id} » invalide ou en double`;
    ids.add(n.id);
  }
  return null;
}

export function creerPoints({ lire, sauver, maintenant }) {
  const coches = lire() || {};
  const apresLecture = (lu, id) => (coches[id] && temps(coches[id].le) > temps(lu?.le) ? coches[id] : null);
  const estPris = (lu, id) => { const c = apresLecture(lu, id); return c ? c.pris : Boolean(lu?.pris?.includes(id)); };

  // Les points libres qu'Atlas a lus, moins ceux placés depuis. Il a coché plus que ça : on ne sait plus, donc null.
  function libresDe(lu, a) {
    const n = lu?.libres?.[a.id];
    if (!Number.isFinite(n)) return null;
    const reste = a.noeuds.reduce((r, { id }) => r - Number(estPris(lu, id)) + Number(lu.pris?.includes(id) || false), n);
    return reste < 0 ? null : reste;
  }

  return {
    // Ce que les écrans lisent : chaque arbre avec ses talents pris, ceux qui restent dans l'ordre, et les points libres (null : inconnu).
    pour(atlas) {
      if (!atlas) return null;
      const arbres = atlas.arbres.map((a) => {
        const noeuds = a.noeuds.map((n) => ({ ...n, pris: estPris(atlas.lu, n.id) }));
        const restent = noeuds.filter((n) => n.ordre != null && !n.pris).sort((x, y) => x.ordre - y.ordre);
        return { ...a, noeuds, restent, suivant: restent[0] || null, libres: libresDe(atlas.lu, a) };
      });
      return { ...atlas, arbres };
    },
    // « Je l'ai » (`noeuds`, `pris`) ou « J'en suis là » (`jusqu` : ce talent et tous ceux d'avant). Rend les talents qui ont changé.
    geste(atlas, { noeuds = '', jusqu, pris = '1' }) {
      const arbres = atlas?.arbres || [];
      const la = jusqu && arbres.find((a) => a.noeuds.some((n) => n.id === jusqu));
      const rang = la?.noeuds.find((n) => n.id === jusqu).ordre;
      const vises = jusqu
        ? (la?.noeuds || []).filter((n) => n.id === jusqu || (rang != null && n.ordre != null && n.ordre < rang)).map((n) => n.id)
        : String(noeuds).split(' ').filter((id) => arbres.some((a) => a.noeuds.some((n) => n.id === id)));
      const voulu = pris === '1';
      const changes = [...new Set(vises)].filter((id) => estPris(atlas.lu, id) !== voulu);
      // Un cran après la lecture d'Atlas, même si l'horloge du Mac avance sur celle du site.
      const le = new Date(Math.max(maintenant().getTime(), temps(atlas?.lu?.le) + 1)).toISOString();
      for (const id of changes) coches[id] = { pris: voulu, le };
      if (changes.length) sauver(coches);
      return { ids: changes, pris: voulu };
    },
    coches: () => coches,
    rejoindre(recues) {
      let n = 0;
      for (const [id, c] of Object.entries(recues)) {
        if (!ID.test(id) || typeof c?.pris !== 'boolean' || !temps(c.le) || (Object.hasOwn(coches, id) && temps(coches[id].le) >= temps(c.le))) continue;
        coches[id] = { pris: c.pris, le: new Date(c.le).toISOString() };
        n++;
      }
      if (n) sauver(coches);
      return n;
    },
  };
}

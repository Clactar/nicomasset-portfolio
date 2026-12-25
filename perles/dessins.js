/* Les dessins des Perles, repris de la maquette validée le 24/10 : formes simples, à plat. */
var SVG = {
  perle: (cl = '') => `<svg class="mascotte ${cl}" viewBox="0 0 120 120" aria-hidden="true">
    <path d="M60 4v16" stroke="#C9C5D6" stroke-width="5" stroke-linecap="round"/>
    <circle cx="60" cy="66" r="48" fill="#7146EE"/>
    <ellipse cx="38" cy="44" rx="11" ry="7" fill="#9677FF" transform="rotate(-32 38 44)"/>
    <ellipse cx="60" cy="22" rx="7" ry="3.5" fill="#5230C4"/>
    <g class="yeux-o"><ellipse cx="44" cy="64" rx="9" ry="11" fill="#FDFCFF"/><ellipse cx="76" cy="64" rx="9" ry="11" fill="#FDFCFF"/>
      <circle cx="46" cy="67" r="5" fill="#2A2540"/><circle cx="78" cy="67" r="5" fill="#2A2540"/></g>
    <g class="yeux-j" fill="none" stroke="#FDFCFF" stroke-width="5" stroke-linecap="round"><path d="M36 67q8-10 16 0"/><path d="M68 67q8-10 16 0"/></g>
    <g class="yeux-f" fill="none" stroke="#2A2540" stroke-width="4.5" stroke-linecap="round"><path d="M36 66q8 7 16 0"/><path d="M68 66q8 7 16 0"/></g>
    <circle cx="34" cy="82" r="6" fill="#FF9DBB" opacity=".7"/><circle cx="86" cy="82" r="6" fill="#FF9DBB" opacity=".7"/>
    <path d="M52 86q8 8 16 0" fill="none" stroke="#2A2540" stroke-width="4.5" stroke-linecap="round"/>
    <g class="z" fill="#8A879C" font-family="Fredoka" font-weight="600"><text x="96" y="30" font-size="20">z</text><text x="106" y="14" font-size="14">z</text></g>
  </svg>`,
  chouette: () => `<svg viewBox="0 0 120 120" aria-hidden="true">
    <path d="M28 40L24 12l22 14zM92 40l4-28-22 14z" fill="#8E5E3F"/>
    <path d="M26 44c0-18 14-26 34-26s34 8 34 26v46c0 14-14 22-34 22s-34-8-34-22z" fill="#9C6A48"/>
    <path d="M26 58c-8 14-6 30 6 40V58zM94 58c8 14 6 30-6 40V58z" fill="#7E5236"/>
    <ellipse cx="60" cy="88" rx="22" ry="20" fill="#EBCDA9"/>
    <path d="M50 82l4 4 4-4M62 82l4 4 4-4M56 92l4 4 4-4" fill="none" stroke="#C59A72" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
    <circle cx="45" cy="48" r="15" fill="#FDF8F0"/><circle cx="75" cy="48" r="15" fill="#FDF8F0"/>
    <circle cx="46" cy="50" r="7" fill="#2A2540"/><circle cx="74" cy="50" r="7" fill="#2A2540"/>
    <circle cx="48.5" cy="47.5" r="2.4" fill="#FDF8F0"/><circle cx="76.5" cy="47.5" r="2.4" fill="#FDF8F0"/>
    <path d="M54 60h12l-6 10z" fill="#F4B026"/>
  </svg>`,
  lapin: () => `<svg viewBox="0 0 120 120" aria-hidden="true">
    <rect x="34" y="4" width="18" height="54" rx="9" fill="#F6F1EA" transform="rotate(-8 43 31)"/>
    <rect x="39" y="12" width="8" height="38" rx="4" fill="#F5B4C2" transform="rotate(-8 43 31)"/>
    <rect x="68" y="4" width="18" height="54" rx="9" fill="#F6F1EA" transform="rotate(8 77 31)"/>
    <rect x="73" y="12" width="8" height="38" rx="4" fill="#F5B4C2" transform="rotate(8 77 31)"/>
    <ellipse cx="60" cy="76" rx="38" ry="34" fill="#F6F1EA"/>
    <circle cx="46" cy="70" r="5.5" fill="#2A2540"/><circle cx="74" cy="70" r="5.5" fill="#2A2540"/>
    <circle cx="47.5" cy="68.5" r="1.8" fill="#F6F1EA"/><circle cx="75.5" cy="68.5" r="1.8" fill="#F6F1EA"/>
    <circle cx="36" cy="84" r="6" fill="#F5B4C2" opacity=".75"/><circle cx="84" cy="84" r="6" fill="#F5B4C2" opacity=".75"/>
    <path d="M55 80h10l-5 6z" fill="#EE869C"/>
    <path d="M60 86q-4 6-9 3M60 86q4 6 9 3" fill="none" stroke="#2A2540" stroke-width="3" stroke-linecap="round"/>
    <rect x="56" y="89" width="8" height="7" rx="2" fill="#FDFCFF"/>
  </svg>`,
  flamme: (on = true) => `<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M24 3c3 8 14 13 14 26a14 14 0 0 1-28 0c0-7 4-11 7-14 0 5 2 8 5 9-2-8 0-15 2-21z" fill="${on ? '#FFB21C' : '#D2CFDD'}"/><path d="M24 26c4 4 7 6 7 11a7 7 0 0 1-14 0c0-4 3-7 7-11z" fill="${on ? '#FFE07A' : '#E4E2EC'}"/></svg>`,
  etoile: (on = true, cl = '') => `<svg class="${cl}${on ? ' on' : ''}" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5l2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17.3l-5.8 3.1 1.1-6.5-4.7-4.6 6.5-.9z" fill="${on ? '#FFC21C' : '#E4E2EC'}" stroke="${on ? '#E1A200' : '#D2CFDD'}" stroke-width="1.5" stroke-linejoin="round"/></svg>`,
  coche: () => `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M10 21l7 7 14-15" fill="none" stroke="currentColor" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  croix: () => `<svg viewBox="0 0 34 34" aria-hidden="true"><path d="M8 8l18 18M26 8L8 26" stroke="currentColor" stroke-width="4.5" stroke-linecap="round"/></svg>`,
  hp: () => `<svg viewBox="0 0 34 34" aria-hidden="true"><path d="M5 13h6l8-7v22l-8-7H5z" fill="currentColor"/><path d="M23 11c2.5 3 2.5 9 0 12M27 7c5 5 5 15 0 20" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg>`,
  cadenas: () => `<svg viewBox="0 0 34 34" aria-hidden="true"><rect x="7" y="15" width="20" height="15" rx="4" fill="currentColor"/><path d="M11 15v-4a6 6 0 0 1 12 0v4" fill="none" stroke="currentColor" stroke-width="3.5"/></svg>`,
  retour: () => `<svg viewBox="0 0 34 34" aria-hidden="true"><path d="M21 7L11 17l10 10" fill="none" stroke="currentColor" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  effacer: () => `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M14 9h19a3 3 0 0 1 3 3v16a3 3 0 0 1-3 3H14L4 20z" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linejoin="round"/><path d="M18 15l10 10M28 15L18 25" stroke="currentColor" stroke-width="3.5" stroke-linecap="round"/></svg>`,
  eclair: () => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13.5 2L5 13.5h6L9.5 22 19 9.5h-6z" fill="#FFC21C" stroke="#E1A200" stroke-width="1.4" stroke-linejoin="round"/></svg>`
};


// Piccole icone disegnate a linea (stile "doodle" come nei PDF).
const A = 'fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"';
const svg = (body) => `<svg viewBox="0 0 24 24" aria-hidden="true" ${A}>${body}</svg>`;

export const ICONS = {
  torta: svg(`<path d="M4 20V12.5a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1V20"/><path d="M3 20h18"/>
    <path d="M4 14.5q2 2 4 0q2 2 4 0q2 2 4 0q2 2 4 0"/><path d="M12 11.5V8"/><path d="M12 6.8c-.9-.7-.7-1.8 0-2.8.7 1 .9 2.1 0 2.8z"/>`),
  pasticcino: svg(`<path d="M6.5 12.5h11l-1.8 7.5H8.3z"/><path d="M5 12.5a7 5.5 0 0 1 14 0"/>
    <circle cx="12" cy="5.2" r="1.3"/><path d="M10 13.5l.6 6M14 13.5l-.6 6"/>`),
  base: svg(`<ellipse cx="12" cy="10" rx="8" ry="3"/><path d="M4 10v4a8 3 0 0 0 16 0v-4"/>
    <path d="M7 12.6v3M12 13v3.4M17 12.6v3"/>`),
  farcitura: svg(`<path d="M4 4.5l12.5 3.5-4.2 8.2z"/><path d="M14.5 12.3l3.7 3.7"/><path d="M18.2 16l1.6 1.6"/>
    <path d="M17 20.2q1.5-1.4 3 0"/>`),
  copertura: svg(`<rect x="4" y="5" width="16" height="14" rx="1.2"/>
    <path d="M4 5h16v4c0 1.6-2.2 1.6-2.2 0v-.5c0 3.6-3.2 3.6-3.2 0V9c0 2-2.6 2-2.6 0v-.8c0 3.2-3 3.2-3 0V9c0 1.6-2.5 1.6-2.5 0z"/>`),
  ciambella: svg(`<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="2.8"/>
    <path d="M8 7.6l.8.6M15.4 7.4l-.4.9M17.2 12.8l-.9.2M8.6 16.4l.8-.4M13.6 16.8l.3-.9M6.6 11.8l.9.4"/>`),
  cioccolato: svg(`<path d="M5.5 3.5h8.2a2.8 2.8 0 0 0 4.8 3.2v13.8h-13z"/><path d="M12 3.5v17M5.5 9h13M5.5 14.7h13"/>`),
  posate: svg(`<path d="M4.5 19.5l8.2-8.2"/><ellipse cx="15.6" cy="8.4" rx="2.4" ry="3.8" transform="rotate(45 15.6 8.4)"/>
    <path d="M19.5 19.5l-7.6-7.6"/><ellipse cx="8.6" cy="8.6" rx="2.4" ry="4.6" transform="rotate(-45 8.6 8.6)"/>
    <path d="M9.5 9.5L5.3 5.3"/>`),
  biscotto: svg(`<circle cx="12" cy="12" r="8"/><circle cx="9" cy="9.5" r=".9"/><circle cx="14.5" cy="9" r=".9"/>
    <circle cx="13" cy="14.5" r=".9"/><circle cx="8.8" cy="14" r=".9"/><circle cx="16" cy="13" r=".9"/>`),
  caramella: svg(`<ellipse cx="12" cy="12" rx="4.6" ry="3.6"/><path d="M7.6 10.8L3.5 8v8l4.1-2.8M16.4 10.8L20.5 8v8l-4.1-2.8"/>
    <path d="M10.5 9.2l-1 5.4M13.8 9.2l-1 5.4"/>`),
  gelato: svg(`<path d="M8 11.5l4 9 4-9"/><path d="M7.2 11.5a4.8 4.8 0 1 1 9.6 0z"/><path d="M10 13.5l3 3M14 13.5l-2.2 2.2"/>`),
  lecca: svg(`<circle cx="12" cy="9" r="5.5"/><path d="M12 9a2.2 2.2 0 1 1 2.2-2.2 3.6 3.6 0 0 1-3.6 3.6 5 5 0 0 1-5-5"/><path d="M12 14.5V21"/>`),
  fetta: svg(`<path d="M3.5 17.5L20.5 9v8.5z"/><path d="M3.5 17.5L18 5.5l2.5 3.5"/><path d="M20.5 13.2L8 15.3"/>`),
  coppa: svg(`<path d="M5 9h14l-1.5 5.5a5.6 5.6 0 0 1-11 0z"/><path d="M12 20v-3M8.5 20.5h7"/><path d="M7 9a5 3.4 0 0 1 10 0"/><circle cx="12" cy="4.4" r="1.2"/>`),
  cornetto: svg(`<path d="M3.5 15.5c1.5-6 6-9 8.5-9s7 3 8.5 9c-2 1.5-4 .8-5-.5-1 1.6-2.3 2.3-3.5 2.3s-2.5-.7-3.5-2.3c-1 1.3-3 2-5 .5z"/>
    <path d="M9.6 7.4l-1 7.6M14.4 7.4l1 7.6"/>`),
  cerca: svg(`<circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l5 5"/>`),
  matita: svg(`<path d="M4 20l1-4.5L16 4.5l3.5 3.5L8.5 19z"/><path d="M14 7l3 3"/>`),
  condividi: svg(`<path d="M12 15V4M8 7.5L12 3.5l4 4"/><path d="M8 11H6a1.5 1.5 0 0 0-1.5 1.5v6A1.5 1.5 0 0 0 6 20h12a1.5 1.5 0 0 0 1.5-1.5v-6A1.5 1.5 0 0 0 18 11h-2"/>`),
  cestino: svg(`<path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13M10.5 10.5v6M13.5 10.5v6"/>`),
  stampa: svg(`<path d="M7 9V4h10v5"/><rect x="4" y="9" width="16" height="7" rx="1.5"/><path d="M7 14h10v6H7z"/>`),
  indietro: svg(`<path d="M14.5 5.5L8 12l6.5 6.5"/>`),
  piu: svg(`<path d="M12 6v12M6 12h12"/>`),
  meno: svg(`<path d="M6 12h12"/>`),
  su: svg(`<path d="M6 14l6-6 6 6"/>`),
  giu: svg(`<path d="M6 10l6 6 6-6"/>`),
  x: svg(`<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>`),
  utente: svg(`<circle cx="12" cy="8.5" r="3.5"/><path d="M5 20a7 7 0 0 1 14 0"/>`),
  esci: svg(`<path d="M10 5H5.5v14H10"/><path d="M14 8l4 4-4 4M18 12H9"/>`),
};

// Icone tra cui scegliere per le categorie (la prima è quella predefinita).
export const ICONE_CATEGORIA = ["caramella", "torta", "fetta", "pasticcino", "biscotto", "ciambella",
  "cioccolato", "gelato", "lecca", "coppa", "cornetto", "base", "farcitura", "copertura"];

export function icon(name, cls = "ic") {
  return `<span class="${cls}">${ICONS[name] || ""}</span>`;
}

export function hydrateIcons(root = document) {
  root.querySelectorAll("[data-icon]").forEach((el) => {
    if (!el.innerHTML.trim()) el.innerHTML = ICONS[el.dataset.icon] || "";
  });
}

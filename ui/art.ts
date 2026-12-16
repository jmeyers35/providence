const paths: Record<string, string> = {
  town: 'M2 12l7-6 7 6v9H2zM6 21v-6h5v6M13 8l4-4 5 5v11h-6M19 12v2',
  ledger: 'M3 19h18M5 16V9m5 7V6m5 10v-5m5 5V4M3 5l7-3 5 5 6-5',
  map: 'M3 5l6-2 6 2 6-2v16l-6 2-6-2-6 2zM9 3v16M15 5v16',
  castle: 'M2 21V6h3v3h3V6h2v6h4V6h2v3h3V6h3v15H2ZM10 21v-4a2 2 0 0 1 4 0v4M12 9V2l5 2-5 2',
  sun: 'M12 1v3m0 16v3M1 12h3m16 0h3M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2M12 6l5 6-5 6-5-6Z',
  moon: 'M19 16A9 9 0 0 1 8 4a9 9 0 1 0 11 12ZM17 2l.8 3.2L21 6l-3.2.8L17 10l-.8-3.2L13 6l3.2-.8Z',
  info: 'M12 21a9 9 0 1 1 .01 0M11 11h1v5m-1 0h3M12 7v.5',
  layers: 'M2 7l10-5 10 5-10 5ZM2 12l10 5 10-5M2 17l10 5 10-5',
  down: 'M6 9l6 6 6-6',
  plus: 'M5 12h14M12 5v14',
  minus: 'M5 12h14',
  fit: 'M3 9V3h6M15 3h6v6M21 15v6h-6M9 21H3v-6',
  close: 'M5 5l14 14m0-14L5 19',
  play: 'M7 4v16l12-8Z',
  pause: 'M7 5v14m10-14v14',
  back: 'M20 12H4m7-7-7 7 7 7',
  next: 'M9 5l7 7-7 7',
  scroll:
    'M6 3h13a2 2 0 0 1 2 2v3h-4m2-5a2 2 0 0 0-2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-2h10v2a2 2 0 0 0 2 2M5 17V5a2 2 0 0 1 2-2m2 5h4m-4 4h4',
  filter: 'M3 6h10m4 0h4M3 12h4m4 0h10M3 18h10m4 0h4M13 4v4M9 10v4m6 2v4',
  pin: 'M19 10q0 5-7 12-7-7-7-12a7 7 0 1 1 14 0M12 13a3 3 0 1 1 .01 0',
  check: 'M4 12l5 5L20 6',
  book: 'M12 6Q8 3 2 4v15q6-1 10 2 4-3 10-2V4q-6-1-10 2v15',
}
export function icon(key: string) {
  return `<svg width="20" height="20" viewBox="0 0 24 24" fill="${key === 'play' ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[key]}"/></svg>`
}

const symbols: Record<string, string[]> = {
  custom: ['#e7b376', 'Local custom', paths.town],
  ambition: ['#eac48a', 'Divine ambition', paths.sun],
  evidence: ['#99d6c1', 'Temple inquiry', paths.book],
  birth: ['#ffe09c', 'Divine birth', paths.sun],
  death: ['#bfaad3', 'Divine death', paths.moon],
  miracle: ['#ffd381', 'Divine gift', paths.sun],
  fading: ['#bb9eee', 'Fading', paths.moon],
  letter: ['#9ccad4', 'Private letter', 'M2 5h20v14H2zM2 5l10 8 10-8'],
  deceit: ['#ee937d', 'Deception', 'M2 5Q12 10 22 5Q22 20 12 22Q2 20 2 5zM6 12l3 1m6 0 3-1'],
  bond: ['#ffb091', 'Mortal bond', 'M12 21 3 11Q0 3 8 3L12 6L16 3Q24 3 21 11Z'],
  prayer: ['#d7baf1', 'Prayer', paths.moon],
  church: ['#91cdb5', 'Temple', paths.book],
  command: ['#ffd37c', 'Commandment', paths.scroll],
  market: ['#eec783', 'Market', paths.ledger],
  schism: ['#e0a7ef', 'Schism', 'M5 3h14v18H5zM13 3l-4 7 6 3-4 8'],
  prophecy: ['#9cd7c8', 'Prophecy', paths.book],
  dispute: ['#e9aa8a', 'Divine claim', paths.sun],
  founding: ['#8ddac7', 'New realm', paths.castle],
  pact: ['#b3abff', 'Divine pact', 'M3 12l6-7 6 7-6 7ZM9 12l6-7 6 7-6 7Z'],
  alliance: ['#9ad4dd', 'Alliance', 'M2 12l6-7 6 7-6 7ZM10 12l6-7 6 7-6 7Z'],
  dynasty: ['#d6ad69', 'Succession', 'M12 7v5M5 16v-4h14v4M10 3h4v4h-4ZM3 16h4v5H3ZM17 16h4v5h-4Z'],
  reform: ['#e5c074', 'Reform', paths.scroll],
  crown: ['#ebbd64', 'Crown', 'M3 17 2 6l6 5 4-8 4 8 6-5-1 11ZM4 21h16M12 12v2'],
  war: [
    '#ea9178',
    'Conquest',
    'M4 3l4 1 12 16M3 3l1 5 14 11M14 20l6-6M4 20l6-7m4-5 3-4 4-1-1 5-4 3M4 14l6 6',
  ],
  revolt: ['#e99770', 'Rebellion', 'M5 22V3q4-2 8 0t8 0v10q-4 2-8 0t-8 0'],
  trade: ['#7bcaba', 'Trade', 'M2 15h20l-4 5H6ZM12 2v13M9 4l-6 8h6ZM14 4l6 8h-6Z'],
  divine: ['#d4abff', 'Divine act', paths.sun],
  faith: ['#c3a2f6', 'Faith', 'M12 2l3 7 7 3-7 3-3 7-3-7-7-3 7-3ZM4 3v3M2.5 4.5h3M20 18v3M18.5 19.5h3'],
  invention: ['#8dbce7', 'Discovery', paths.book],
  migration: ['#91c9af', 'Migration', 'M2 18h15m-5-5 5 5-5 5M6 6h15m-5-5 5 5-5 5'],
  drought: [
    '#eab578',
    'Drought',
    'M2 14h20M6 14a6 6 0 1 1 12 0M12 2v3M2 6l2 2m18-2-2 2M9 14l4 4-2 4m2-4 5-1',
  ],
  famine: ['#dcaa76', 'Famine', 'M12 22V6m0 2L9 5l3-4 3 4-3 3Zm0 5 6-6v5l-6 5-6-5V7Zm0 7-7-4m7 4 7-4'],
  plague: [
    '#b3bf82',
    'Plague',
    'M7 16a8 8 0 1 1 10 0v5H7ZM8 11a1 1 0 1 0 .1 0M16 11a1 1 0 1 0 .1 0M10 18v3m4-3v3',
  ],
}
export function seal(type: string) {
  const [color, label, d] = symbols[type] ?? ['#d9b97a', type, paths.scroll]
  return `<span class="seal" style="--ink:${color}" title="${label}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg></span>`
}
export const category = (type: string) => symbols[type]?.[1] ?? type
export function crest(r: { id: number; color: string }) {
  const d = [
    'M12 3l6 8-6 8-6-8Z',
    'M12 4v14M7 7l5 5 5-5M6 11l6 5 6-5',
    'M5 9l7-4 7 4-7 8Z',
    'M7 15l5-10 5 10M5 12h14',
    'M12 3l2 6 5 2-5 2-2 6-2-6-5-2 5-2Z',
    'M5 7l7 5 7-5M6 12l6 5 6-5',
    'M8 5v11l8-11v11',
  ][r.id % 7]
  return `<svg class="crest" viewBox="0 0 24 26" stroke="#f9db9c" stroke-linejoin="round"><path d="M2 3Q7 4 12 1Q17 4 22 3V13Q22 19 12 24Q2 19 2 13Z" fill="${r.color}"/><path d="${d}" stroke-width="1.6" fill="none"/></svg>`
}

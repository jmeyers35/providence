import type { Custom, Town } from './engine.js'

type CustomStyle = {
  name: string
  suffix: string
  greeting: string
  meaning: string
  rite: string
  memory: string
  effect: string
  colors: [string, string, string]
  glyph: string[]
  roof: string
}

export const customs = {
  scarcity: {
    name: 'Winter Tithe',
    suffix: 'eth',
    greeting: 'Sela',
    meaning: 'May your stores last',
    rite: 'Each family ties the first sheaf to a granary door.',
    memory: 'Hunger',
    effect: 'Granaries hold back 125% of a year’s rations before selling grain.',
    colors: ['#fff3a3', '#db9824', '#975325'],
    glyph: ['...#...', '.#.#.#.', '.#.#.#.', '..###..', '.#.#.#.', '..###..', '...#...'],
    roof: 'gold thatch',
  },
  invasion: {
    name: 'Night Watch',
    suffix: 'gard',
    greeting: 'Vard',
    meaning: 'I keep watch with you',
    rite: 'At dusk, families pass a lantern along the wall.',
    memory: 'Invasion',
    effect: 'The watch raises the town’s defense by 15%.',
    colors: ['#badcf6', '#597c9f', '#243958'],
    glyph: ['#..#..#', '#..#..#', '#######', '.#####.', '.##.##.', '.##.##.', '.##.##.'],
    roof: 'slate battlements',
  },
  trade: {
    name: 'Open Scales',
    suffix: 'ari',
    greeting: 'Mera',
    meaning: 'Fair measure to you',
    rite: 'The first buyer weighs a coin in each pan.',
    memory: 'Trade',
    effect: 'Merchants can sell any grain above 104% of a year’s rations.',
    colors: ['#97ffdf', '#269c90', '#13565a'],
    glyph: ['...#...', '#######', '.#.#.#.', '#.###.#', '#######', '...#...', '..###..'],
    roof: 'striped awnings',
  },
  abandonment: {
    name: 'Empty Shrine',
    suffix: 'iel',
    greeting: 'Oru',
    meaning: 'I hear you',
    rite: 'Worshippers set an empty bowl beside the altar.',
    memory: 'Divine silence',
    effect: 'Priests lose 10 points of authority in hardship instead of 7.',
    colors: ['#ffdefa', '#a271b1', '#573c78'],
    glyph: ['..####.', '.##....', '##.....', '##.....', '###...#', '.#####.', '..###..'],
    roof: 'violet spires',
  },
  revolt: {
    name: 'Voice of the Square',
    suffix: 'ora',
    greeting: 'Aven',
    meaning: 'Your voice counts',
    rite: 'Each household drops a stone into a common urn.',
    memory: 'Self-rule',
    effect:
      'In a capital, a successor risks rejection below 48 legitimacy instead of 32 unless the ruler acts to secure succession.',
    colors: ['#ffb474', '#cb4934', '#7f2933'],
    glyph: ['...#...', '..###..', '.#...#.', '#..#..#', '.#...#.', '..###..', '...#...'],
    roof: 'red stepped roofs',
  },
  isolation: {
    name: 'Guest Fire',
    suffix: 'heim',
    greeting: 'Halen',
    meaning: 'Share our fire',
    rite: 'The last fire of the night burns for a stranger.',
    memory: 'No trade',
    effect: 'Families seeking refuge count the town as 10% less crowded.',
    colors: ['#bded94', '#54894f', '#275136'],
    glyph: ['...#...', '...##..', '.#.##..', '.#####.', '###.###', '.#...#.', '..###..'],
    roof: 'green double eaves',
  },
} satisfies Record<Custom, CustomStyle>

export const localName = (town: Town, key: Custom) => town.name + customs[key].suffix

const keys = Object.keys(customs) as Custom[]

export function secondTradition(town: Town) {
  const { custom, memories } = town.culture
  const threshold = Math.max(5, memories[custom].strength / 3)
  return keys
    .filter((key) => key !== custom && memories[key]?.strength >= threshold)
    .sort((a, b) => memories[b].strength - memories[a].strength)[0]
}

export function emblem(key: Custom) {
  const { colors, glyph } = customs[key]
  let path = ''
  glyph.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) if (row[x] === '#') path += `M${x + 2} ${y + 2}h1v1h-1Z`
  })
  return `<svg aria-hidden="true" width="33" height="33" viewBox="0 0 11 11" shape-rendering="crispEdges">
    <path fill="#242637" d="M0 0h11v11H0z"/><path fill="${colors[2]}" d="M1 1h9v9H1z"/>
    <path fill="${colors[0]}" d="${path}"/></svg>`
}

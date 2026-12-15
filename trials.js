import { create, step, choices } from './public/engine.js'
import { strict as assert } from 'node:assert'
import { writeFileSync } from 'node:fs'

const count = Number(process.argv[2] || 64)
const years = Number(process.argv[3] || 1500)
assert(Number.isInteger(count) && count >= 1 && Number.isInteger(years) && years > 200)
const population = (w) => w.towns.reduce((sum, t) => sum + t.pop, 0)
const mean = (values) => values.reduce((sum, n) => sum + n, 0) / values.length
const cases = {
  full: {},
  regional: { count: 12 },
  silent: { interval: 0 },
  isolated: { trade: false },
  empire: { resistance: 0 },
  weak: { resistance: 0.35 },
  strong: { resistance: 2 },
  frequent: { interval: 2 },
}

function run(seed, variant) {
  const w = create(seed, cases[variant])
  const types = {},
    active = [],
    shares = [],
    populationSeries = [],
    routes = [],
    nations = new Set()
  let shocks = 0,
    recovered = 0,
    linked = 0,
    poor = 0,
    monopoly = 0,
    longest = 0,
    record = 0,
    quiet = 0
  const dry = []
  let lastCentury = 0,
    minRealms = 7,
    bank = 0,
    lateAdvances = 0
  const old = w.towns.map((t) => t.pop)
  const life = w.realms.map(() => 0)
  for (let y = 1; y <= years; y++) {
    step(w)
    let changes = 0
    for (let i = w.events.length - 1; i >= 0; i--) {
      const e = w.events[i]
      if (e.year !== y) break
      types[e.type] = (types[e.type] || 0) + 1
      if (e.cause) linked++
      if (e.type === 'invention' && y > years - 100) lateAdvances++
      if (e.type === 'drought' && y <= years - 15) dry.push({ year: y, site: e.site, old: old[e.site] })
      if (e.type === 'war' || e.type === 'revolt') changes++
    }
    if (y > years - 100) lastCentury += changes
    quiet = changes ? 0 : quiet + 1
    record = Math.max(record, quiet)
    while (dry[0]?.year === y - 15) {
      const { site, old } = dry.shift()
      shocks++
      recovered += Number(w.towns[site].pop >= 0.9 * old)
    }
    const sizes = w.realms.map(() => 0)
    for (const t of w.towns) {
      assert(Number.isSafeInteger(t.pop) && t.pop > 0 && t.food >= 0)
      sizes[t.realm]++
      old[t.id] = t.pop
      if (!t.food) poor++
    }
    const n = sizes.filter(Boolean).length
    sizes.forEach((size, i) => {
      if (!size) nations.add(i)
      life[i] = size ? life[i] + 1 : 0
    })
    minRealms = Math.min(minRealms, n)
    bank += w.towns.reduce((sum, t) => sum + t.food, 0) / population(w)
    monopoly = n === 1 ? monopoly + 1 : 0
    longest = Math.max(longest, monopoly)
    if (y > 200) {
      active.push(n)
      routes.push(w.routes.length)
      shares.push(Math.max(...sizes) / w.towns.length)
      populationSeries.push(population(w))
    }
  }
  const avg = mean(populationSeries)
  assert.equal(w.year, years)
  assert.equal(
    w.serial,
    Object.values(types).reduce((a, b) => a + b, 0),
  )
  return {
    seed,
    variant,
    types,
    lastCentury,
    lateAdvances,
    minRealms,
    reserves: bank / years,
    events: w.serial,
    linked,
    shocks,
    recovered,
    monopoly: longest,
    dormant: nations.size,
    unbroken: life.filter((x) => x === years).length,
    longestPeace: record,
    realms: mean(active),
    routes: mean(routes),
    dominance: mean(shares),
    population: avg,
    cv: Math.sqrt(mean(populationSeries.map((p) => (p - avg) ** 2))) / avg,
    empty: poor / years / w.towns.length,
    owners: w.towns.map((t) => t.realm).join(''),
    endPopulation: population(w),
    borders: (types.war || 0) + (types.revolt || 0),
    wars: types.war || 0,
  }
}

// Fork immediately before the first council following 100 complete years.
// Suppress only the proposed deed. All subsequent years use the normal policy.
function fork(seed) {
  const main = create(seed)
  while (main.year !== 101) step(main)
  const [{ god, actions }] = choices(main)
  const alternate = structuredClone(main)
  const wait = actions.find((a) => a.kind === 'wait')
  step(main)
  step(alternate, [{ god, ...wait, speech: 'I will listen.' }])
  const action = main.gods[god].memory.at(-1)
  const site = action.site
  const differences = () => ({
    pop: population(main) - population(alternate),
    local: main.towns[site].pop - alternate.towns[site].pop,
    faith: main.towns.filter((t, i) => t.faith !== alternate.towns[i].faith).length,
    borders: main.towns.filter((t, i) => t.realm !== alternate.towns[i].realm).length,
  })
  for (let i = 0; i < 2; i++) {
    step(main)
    step(alternate)
  }
  const short = differences()
  while (main.year < 201) {
    step(main)
    step(alternate)
  }
  return { seed, action, short, long: differences() }
}

const rows = []
const variants = Object.keys(cases)
for (let seed = 1; seed <= count; seed++) {
  for (let i = 0; i < variants.length; i++) rows.push(run(seed, variants[(seed + i) % variants.length]))
}
const forks = Array.from({ length: count }, (_, i) => fork(i + 1))
const summary = variants.map((variant) => {
  const subset = rows.filter((r) => r.variant === variant)
  const avg = (k) => mean(subset.map((r) => r[k]))
  const types = {}
  for (const row of subset)
    for (const [key, n] of Object.entries(row.types)) types[key] = (types[key] || 0) + n
  for (const key in types) types[key] = +((100 * types[key]) / count / years).toFixed(1)
  const delta = subset.map((r) => {
    const base = rows.find((x) => x.seed === r.seed && x.variant === 'full')
    return [...r.owners].filter((owner, i) => owner !== base.owners[i]).length
  })
  return {
    variant,
    realms: avg('realms'),
    unbroken: avg('unbroken'),
    dominance: avg('dominance'),
    borders: (avg('borders') * 100) / years,
    peace: avg('longestPeace'),
    monopoly: Math.max(...subset.map((r) => r.monopoly)),
    reserves: avg('reserves'),
    pop: avg('population'),
    cv: avg('cv'),
    empty: avg('empty'),
    recovery: avg('recovered') / avg('shocks'),
    events: avg('events') / years,
    linked: avg('linked') / avg('events'),
    different: variant === 'regional' ? null : mean(delta),
    routes: avg('routes'),
    types,
  }
})
console.table(
  summary.map(({ types, ...r }) =>
    Object.fromEntries(Object.entries(r).map(([k, v]) => [k, typeof v === 'number' ? +v.toFixed(3) : v])),
  ),
)
console.table(summary.map(({ variant, types }) => ({ variant, ...types })))
if (process.argv[4])
  writeFileSync(process.argv[4], JSON.stringify({ count, years, summary, rows, forks }, null, 2) + '\n')

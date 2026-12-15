import { wasm } from './load-kernel.js'
import { install } from './public/kernel.js'
import { awaken, create, step } from './public/engine.js'
import { writeFileSync } from 'node:fs'
import { cpus } from 'node:os'
import assert from 'node:assert/strict'
import { clearMarkets } from './public/economy.js'

const times = []
const ship = (_, s, b, q) => {
  s.food -= q
  b.food += q
}
function wide(source, n) {
  const w = structuredClone(source)
  w.rules.alms = false
  w.towns = Array.from({ length: n }, (_, i) => {
    const t = structuredClone(source.towns[i % 24])
    t.id = i
    t.near = t.near.map((k) => k + Math.floor(i / 24) * 24)
    t.market.debt = 0
    t.food = t.pop * (i % 3 === 0 ? 2 : 0.6)
    return t
  })
  return w
}
function bench(kind, seed, n, reps) {
  const base = awaken(create(seed))
  const initial = kind === 'markets' ? wide(base, n) : base
  let reference
  const row = { kind, seed, n, reps }
  for (const target of seed % 2 ? ['js', 'wasm'] : ['wasm', 'js']) {
    install(target === 'js' ? null : wasm)
    const w = structuredClone(initial)
    const start = performance.now()
    if (kind === 'markets') {
      for (let i = 0; i < reps; i++) {
        for (const t of w.towns) {
          const opening = initial.towns[t.id]
          t.food = opening.food
          t.market.cash = opening.market.cash
          t.market.debt = 0
          t.market.timber = opening.market.timber
          t.market.tools = opening.market.tools
        }
        clearMarkets(w, ship)
      }
    } else for (let i = 0; i < reps; i++) step(w)
    row[target] = ((performance.now() - start) * 1000) / reps
    if (reference) assert.deepEqual(w, reference)
    reference = w
  }
  if (seed) times.push(row)
}
for (let seed = 0; seed <= 8; seed++) {
  bench('years', seed, 24, 1800)
  bench('markets', seed, 24, 3000)
  bench('markets', seed, 384, 250)
}
const summary = []
for (const [kind, n] of [
  ['years', 24],
  ['markets', 24],
  ['markets', 384],
]) {
  const rows = times.filter((r) => r.kind === kind && r.n === n)
  const median = (values) => {
    values.sort((a, b) => a - b)
    return (values[3] + values[4]) / 2
  }
  summary.push({
    kind,
    n,
    js: median(rows.map((r) => r.js)),
    wasm: median(rows.map((r) => r.wasm)),
    medianRatio: median(rows.map((r) => r.js / r.wasm)),
  })
}
console.table(summary)
if (process.argv[2])
  writeFileSync(
    process.argv[2],
    JSON.stringify(
      { cpu: cpus()[0].model, node: process.version, unit: 'microseconds per iteration', summary, times },
      null,
      2,
    ) + '\n',
  )

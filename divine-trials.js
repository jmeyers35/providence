import { create, step, awaken, upgrade, industrialize } from './public/engine.js'
import { writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const runs = Number(process.argv[2] || 12),
  years = Number(process.argv[3] || 1200)
const data = []
for (let seed = 1; seed <= runs; seed++) {
  const old = create(seed)
  while (old.year < 158) {
    step(old)
    if (old.year === 128) upgrade(old)
    if (old.year === 148) industrialize(old)
  }
  for (const fading of [0, 0.8, 1, 1.2]) {
    const w = awaken(structuredClone(old))
    w.rules.fading = fading
    const stats = {
      seed,
      fading,
      years,
      min: 10,
      max: 0,
      peakBytes: 0,
      yearsAlive: 0,
      low: 0,
      events: {},
      examples: {},
      lifetimes: [],
    }
    for (let i = 0; i < years; i++) {
      step(w)
      const alive = w.gods.filter((g) => !g.died)
      stats.min = Math.min(stats.min, alive.length)
      stats.max = Math.max(stats.max, alive.length)
      stats.yearsAlive += alive.length
      if (alive.length < 3) stats.low++
      assert(alive.length <= 6 && w.gods.length <= 12)
      for (const g of w.gods) {
        assert(g.power >= 0 && g.power <= 7 && g.vitality >= 0 && g.vitality <= 100)
        if (g.died) assert.equal(g.power, 0)
        else assert.equal(w.faiths[g.name].patron, g.id)
      }
      assert.equal(
        w.towns.reduce((n, t) => n + t.market.cash, 0),
        w.economy.silver,
      )
      for (const e of w.events.filter((e) => e.year === w.year)) {
        if (e.cause) assert(e.id > e.cause)
        const k = e.kind ?? e.type
        stats.events[k] = (stats.events[k] ?? 0) + 1
        if (!stats.examples[k]) stats.examples[k] = { id: e.id, year: e.year, title: e.title }
        if (e.type === 'death')
          stats.lifetimes.push(w.year - Math.max(w.gods[e.god].born, w.oracle.since))
      }
      if (i % 100 === 0) stats.peakBytes = Math.max(stats.peakBytes, Buffer.byteLength(JSON.stringify(w)))
    }
    data.push(stats)
    console.log(seed, fading, stats.min, stats.max, stats.lifetimes.length, stats.peakBytes)
  }
}
const summary = [0, 0.8, 1, 1.2].map((fading) => {
  const group = data.filter((r) => r.fading === fading)
  const events = {}
  for (const r of group) for (const [k, v] of Object.entries(r.events)) events[k] = (events[k] ?? 0) + v
  const lifetimes = group.flatMap((r) => r.lifetimes).sort((a, b) => a - b)
  return {
    fading,
    samples: runs * years,
    events,
    meanAlive: group.reduce((n, r) => n + r.yearsAlive, 0) / runs / years,
    min: Math.min(...group.map((r) => r.min)),
    yearsUnder3: group.reduce((n, r) => n + r.low, 0),
    medianObservedLifetime: lifetimes[Math.floor(lifetimes.length / 2)] ?? null,
    peakBytes: Math.max(...group.map((r) => r.peakBytes)),
  }
})
console.log(JSON.stringify(summary))
if (process.argv[4]) writeFileSync(process.argv[4], JSON.stringify({ summary, data }, null, 2) + '\n')

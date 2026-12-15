import { create, step } from './public/engine.js'
import { writeFileSync } from 'node:fs'
import { strict as assert } from 'node:assert'

const report = []
for (const seed of [1, 2, 3, 4, 5, 6, 7, 714]) {
  const w = create(seed)
  let minRealms = 7,
    maxPeace = 0,
    quiet = 0,
    lateWars = 0,
    saturated = null
  while (w.year < 25000) {
    step(w)
    if (!saturated && w.towns.every((t) => t.tech === 5)) saturated = w.year
    minRealms = Math.min(minRealms, w.realms.filter((r) => r.capital !== null).length)
    let changes = 0
    for (let i = w.events.length - 1; i >= 0 && w.events[i].year === w.year; i--) {
      const e = w.events[i]
      if (e.type === 'war' || e.type === 'revolt') changes++
    }
    if (w.year > 24000) lateWars += changes
    quiet = changes ? 0 : quiet + 1
    maxPeace = Math.max(maxPeace, quiet)
    for (const t of w.towns) assert(Number.isSafeInteger(t.pop) && t.pop > 0)
  }
  report.push({
    seed,
    minRealms,
    maxPeace,
    saturated,
    lateWars,
    pop: w.towns.reduce((a, t) => a + t.pop, 0),
    bytes: Buffer.byteLength(JSON.stringify(w)),
  })
}
console.table(report)
if (process.argv[2]) writeFileSync(process.argv[2], JSON.stringify(report, null, 2) + '\n')

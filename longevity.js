import './load-kernel.js'
import { create, survey } from './public/engine.js'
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
    for (const { year, towns, events } of survey(w, 500)) {
      if (!saturated && towns.every((t) => t.tech === 5)) saturated = year
      minRealms = Math.min(minRealms, towns.filter((t) => t.capital).length)
      const changes = events.filter((e) => e.type === 'war' || e.type === 'revolt').length
      if (year > 24000) lateWars += changes
      quiet = changes ? 0 : quiet + 1
      maxPeace = Math.max(maxPeace, quiet)
      for (const t of towns) assert(Number.isSafeInteger(t.pop) && t.pop > 0)
    }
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

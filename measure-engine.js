import './load-kernel.js'
// Warm Node estimate. Includes the JSON boundary of one normal tick, excludes SQL.
import { create, step, advance } from './public/engine.js'
import { performance } from 'node:perf_hooks'
import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import { cpus } from 'node:os'

const iterations = 1000
function batch(seed, count, restore) {
  let w = advance(create(seed, { count }), 200)
  let str = JSON.stringify(w)
  const t0 = performance.now()
  if (restore) {
    for (let i = 0; i < iterations; i++) {
      w = step(JSON.parse(str))
      str = JSON.stringify(w)
    }
  } else advance(w, iterations)
  const ms = performance.now() - t0
  assert.equal(w.year, 200 + iterations)
  return { msPerYear: ms / iterations, events: w.serial, bytes: Buffer.byteLength(JSON.stringify(w)), w }
}
const rows = []
for (let seed = 0; seed <= 7; seed++) {
  for (const count of seed % 2 ? [12, 24] : [24, 12]) {
    const arms = {}
    for (const restore of seed % 2 ? [true, false] : [false, true]) {
      const { w, ...metrics } = batch(seed, count, restore)
      arms[String(restore)] = w
      if (seed) rows.push({ seed, count, restore, ...metrics })
    }
    assert.deepEqual(arms.true, arms.false)
  }
}
const result = { node: process.version, cpu: cpus()[0].model, iterations, rows }
console.table(rows)
if (process.argv[2]) writeFileSync(process.argv[2], JSON.stringify(result, null, 2) + '\n')

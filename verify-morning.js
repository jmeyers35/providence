import './load-kernel.js'
import { Archive } from './archive.js'
import { database } from './database.js'
import { localDecide } from './local-model.js'
import { create, step, enableCultures } from './public/engine.js'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const tape = JSON.parse(readFileSync('docs/inkling.json'))
assert.deepEqual(JSON.parse(readFileSync('research/inkling.json')), tape)
const db = database(':memory:')
const archive = new Archive(db, 300000, null, 0)
const read = async (path) => (await archive.read(new Request('http://localhost/api/' + path))).json()
const initial = await read('world')
await archive.advance(8 * 60 * 60 * 1000)
const final = await read('world')
assert.equal(final.year, initial.year + 96)
const baseline = create(initial.seed, initial.rules)
while (baseline.year < initial.year) step(baseline)
enableCultures(baseline)
while (baseline.year < final.year) step(baseline)
assert.deepEqual(final, baseline)
const events = await read('events?since=' + initial.year)
const past = await read('events?since=-1')
assert.equal(events.length, final.serial - initial.serial)
for (const e of events) {
  if (e.cause) assert(past.some((a) => a.id === e.cause && a.year === e.causeYear && a.id < e.id))
}
console.log('Morning', initial.year, final.year, events.length, 'events')
console.log(events.filter((e) => e.cause && ['war', 'revolt', 'faith'].includes(e.type)).slice(0, 3))
db.close()
if (process.env.PROV_LOCAL_MODEL) {
  const local = database(':memory:')
  const live = new Archive(local, 1000, localDecide, 0)
  for (let i = 1; i <= 4; i++) await live.advance(i * 1000)
  const w = JSON.parse(live.replay(132))
  const decision = w.gods.flatMap((g) => g.memory).find((m) => m.year === 132)
  console.log('Local live decision', decision)
  assert.equal(decision.source, 'model')
  local.close()
}

import assert from 'node:assert/strict'
import { replay } from './public/engine.js'
import './load-kernel.js'
const origin = process.env.ATLAS_URL ?? 'https://providence-atlas.jacobmeyers065.workers.dev'
const get = async (path) => {
  const r = await fetch(origin + '/api/' + path, { signal: AbortSignal.timeout(15000) })
  assert.equal(r.status, 200, path + ' failed')
  return r
}
const response = await get('world')
const w = await response.json()
assert.equal(response.headers.get('x-providence-engine'), 'rust-wasm')
const status = await (await get('status')).json()
assert.ok(status.clock.year >= w.year)
assert.equal(status.gazette.through, status.clock.year)
assert.ok(status.recent.length <= 64)
console.log('Clock lag in ms', status.clock.lagMs, 'Lorebook', status.lorebook)
console.log(
  'Hosted year',
  w.year,
  'events',
  w.serial,
  'reported usage',
  response.headers.get('x-providence-tokens'),
)
const start = Math.max(w.oracle.since, w.year - 60)
const packet = await (await get('ledger?start=' + start + '&until=' + w.year)).json()
const { initial, tape } = packet
assert.deepEqual(replay(initial, tape, packet), w)
const log = await (await get('events?since=' + start + '&until=' + w.year)).json()
assert.deepEqual(
  log.slice(-Math.min(log.length, w.events.length)),
  w.events.filter((e) => e.year > start),
)
console.log(
  'Rust agrees with the live state over',
  tape.length,
  'years.',
  tape.filter((d) => d.length).length,
  'recorded model decisions.',
)
console.log('Latest Oracle', w.gods.filter((g) => g.source !== 'founder').at(-1)?.name ?? 'pending')
const local = process.env.COMPARE_LOCAL
if (local) {
  const copy = await (
    await fetch(local + '/api/world?year=' + w.year, { signal: AbortSignal.timeout(10000) })
  ).json()
  assert.deepEqual(copy, w)
  console.log('Local mirror agrees')
}

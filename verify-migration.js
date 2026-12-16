import './load-kernel.js'
import { choices, enableCultures, step } from './public/engine.js'
import { Archive } from './archive.js'
import { database } from './database.js'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const [, , reference, origin] = process.argv
assert(reference, 'Usage: node verify-migration.js <previous checkout> [public origin]')
const previous = (path) => import(pathToFileURL(resolve(reference, path)))
await previous('load-kernel.js')
const { Archive: Previous } = await previous('archive.js')
const old = await previous('public/engine.js')

async function get(path) {
  const response = await fetch(new URL('/api/' + path, origin), { signal: AbortSignal.timeout(15000) })
  assert.equal(response.status, 200, path)
  return response.json()
}

async function capture() {
  if (!origin) {
    const tape = JSON.parse(readFileSync(new URL('./research/oracle-tape.json', import.meta.url)))
    return {
      seed: 714,
      epoch: 128,
      markets: 128,
      divine: 128,
      diplomacy: 128 + tape.length,
      pantheon: 148 + tape.length,
      tape: [...Array(128).fill([]), ...tape, ...Array(180).fill([])],
    }
  }
  const head = await get('world')
  const tape = []
  const events = []
  for (let start = 0; start < head.year; start += 160) {
    const until = Math.min(start + 160, head.year)
    const packet = await get(`ledger?start=${start}&until=${until}`)
    assert.equal(packet.tape.length, until - start)
    tape.push(...packet.tape)
    events.push(...(await get(`events?since=${start}&until=${until}`)))
  }
  return {
    seed: head.seed,
    epoch: head.epoch,
    markets: head.economy.since,
    divine: head.oracle.since,
    diplomacy: head.diplomacy,
    pantheon: head.pantheon,
    tape,
    head,
    events,
  }
}

const { seed, epoch, markets, divine, diplomacy, pantheon, tape, head, events } = await capture()
const world = old.create(seed)
const history = []
const snapshots = []
for (let year = 0; year <= tape.length; year++) {
  const decisions = tape[year - 1] ?? []
  if (year) old.step(world, decisions)
  if (year === epoch) old.upgrade(world)
  if (year === markets) old.industrialize(world)
  if (year === divine) old.awaken(world)
  if (year === diplomacy) old.enableDiplomacy(world)
  if (year === pantheon) old.enablePantheon(world)
  history.push({ year, events: world.events.filter((e) => e.year === year), decisions })
  if (year % 32 === 0 || [epoch, markets, divine, diplomacy, pantheon, tape.length].includes(year)) {
    snapshots.push({ year, state: JSON.stringify(world) })
  }
}
if (head) {
  assert.deepEqual(world, head)
  assert.deepEqual(
    history.flatMap((row) => row.events),
    events,
  )
}

const db = database(':memory:')
const interval = 300000
const genesis = { history: JSON.stringify(history), snapshots: JSON.stringify(snapshots) }
const prior = new Previous({ ...db, genesis }, interval, null, 0)
const due = prior.due()
db.sql('UPDATE budget SET year=?, day=0, used=7', world.year)
const budget = () => ({ ...db.sql('SELECT year, day, used FROM budget')[0] })
const stored = () => ({
  head: db.sql('SELECT * FROM head'),
  history: db.sql('SELECT * FROM history ORDER BY year'),
  snapshots: db.sql('SELECT * FROM snapshots ORDER BY year'),
})
const before = stored()
let calls = 0
const decide = () => {
  calls++
  return null
}
const migrated = new Archive(db, interval, decide, 1)
const after = stored()
assert.deepEqual(after.history, before.history)
assert.deepEqual(after.snapshots.slice(0, -1), before.snapshots.slice(0, -1))
assert.equal(migrated.due(), due)
const upgraded = enableCultures(structuredClone(world))
assert.deepEqual(JSON.parse(after.head[0].state), upgraded)
assert.equal(upgraded.cultures, world.year)
assert.equal(upgraded.pantheon, world.pantheon)
assert.deepEqual(upgraded.events, world.events)
assert.equal(upgraded.serial, world.serial)
assert.deepEqual(
  upgraded.towns.map(({ culture, ...town }) => town),
  world.towns,
)
assert.deepEqual(after.snapshots.at(-1).state, after.head[0].state)
assert.deepEqual(budget(), { year: world.year, day: 0, used: 7 })
for (let year = 0; year < world.year; year++) {
  assert.deepEqual(JSON.parse(migrated.replay(year)), JSON.parse(prior.replay(year)), 'year ' + year)
}
assert.equal(calls, 0)
console.log('Replayed', world.year, 'years,', world.serial, 'events and', tape.flat().length, 'decisions')

enableCultures(world)
while (!choices(world).length) {
  await migrated.advance(migrated.due())
  step(world)
  assert(world.year - tape.length <= world.rules.interval)
}
assert.equal(migrated.due(), due + (world.year - tape.length) * interval)
const checkpoint = stored()
const now = migrated.due()
const interrupted = new Archive(
  {
    ...db,
    atomic: (fn) =>
      db.atomic(() => {
        const result = fn()
        if (calls) throw Error('Interrupted before commit')
        return result
      }),
  },
  interval,
  decide,
  now,
)
await assert.rejects(interrupted.advance(now), /Interrupted before commit/)
assert.deepEqual(stored(), checkpoint)
const reservation = { year: world.year + 1, day: 0, used: 8 }
assert.deepEqual(budget(), reservation)

const recovered = new Archive(db, interval, decide, now)
await recovered.advance(now)
await recovered.advance(now)
step(world)
assert.equal(calls, 1)
assert.equal(recovered.due(), now + interval)
assert.deepEqual(JSON.parse(recovered.replay(world.year)), world)
await recovered.advance(now + 8 * interval)
for (let i = 0; i < 8; i++) step(world)
const restored = new Archive(db, interval, decide, now)
assert.equal(restored.due(), now + 9 * interval)
assert.deepEqual(JSON.parse(restored.replay(world.year)), world)
assert.deepEqual(JSON.parse(db.sql('SELECT state FROM head')[0].state), world)
assert.equal(db.sql('SELECT COUNT(*) AS n FROM history')[0].n, world.year + 1)
assert.deepEqual(stored().history.slice(0, before.history.length), before.history)
assert.deepEqual(budget(), reservation)
assert.equal(calls, 1)
db.close()
console.log('Recovered year', reservation.year, 'with one mock call. Restart matched year', world.year)

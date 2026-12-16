import '../load-kernel.js'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { compare } from '../public/compare.js'
import { Archive } from '../archive.js'
import { database } from '../database.js'
import {
  create,
  choices,
  step,
  upgrade,
  awaken,
  advance,
  enableDiplomacy,
  enablePantheon,
  enableCultures,
  replay,
  readLedger,
} from '../public/engine.js'

test('A mid-cycle upgrade preserves the old archive, decisions, head, budget and deadline across a restart', async (t) => {
  const db = database(':memory:')
  t.after(() => db.close())
  const temp = new Archive(db, 1000, null, 0)
  const before = create(714)
  const expected = []
  // Reconstruct the original archive, including a model decision after the year 128 snapshot.
  db.sql('DELETE FROM snapshots')
  db.sql('DELETE FROM history')
  for (let y = 0; y <= 133; y++) {
    let decisions = []
    if (y === 132) {
      const [c] = choices(before)
      decisions = [{ god: c.god, ...c.actions[1], speech: 'Keep the rivers open.' }]
    }
    if (y) step(before, decisions)
    temp.record(before, decisions)
    expected.push(structuredClone(before))
  }
  db.sql('UPDATE head SET year=133, state=?, due=91000', JSON.stringify(before))
  db.sql('UPDATE budget SET year=132,day=0,used=1')
  const history = db.sql('SELECT * FROM history ORDER BY year')
  const a = new Archive(db, 1000, null, 1000)
  for (let y = 0; y < 133; y++) assert.deepEqual(JSON.parse(a.replay(y)), expected[y])
  const now = JSON.parse(a.replay(133))
  assert.equal(now.epoch, 133)
  assert.equal(now.diplomacy, 133)
  assert.equal(now.pantheon, 133)
  assert.equal(now.version, 2)
  assert.deepEqual(now.events, before.events)
  assert.deepEqual(
    now.towns.map((t) => [t.name, t.pop, t.faith, t.realm]),
    before.towns.map((t) => [t.name, t.pop, t.faith, t.realm]),
  )
  assert.deepEqual(db.sql('SELECT * FROM history ORDER BY year'), history)
  assert.equal(a.due(), 91000)
  assert.equal(db.sql('SELECT used FROM budget')[0].used, 1)
  const again = new Archive(db, 1000, null, 5000)
  assert.deepEqual(JSON.parse(again.replay(133)), now)
  const direct = enableCultures(before)
  await again.advance(150000)
  for (let y = 134; y <= 193; y++) {
    step(direct)
    assert.deepEqual(JSON.parse(again.replay(y)), direct)
  }
  assert.deepEqual(JSON.parse(db.sql('SELECT state FROM head')[0].state), direct)
})

test('Version two records can be restored between every model turn', () => {
  let w = upgrade(create(27))
  let loaded = structuredClone(w)
  for (let y = 1; y <= 300; y++) {
    const tape = choices(w).map((c) => ({
      god: c.god,
      ...c.actions[y % c.actions.length],
      speech: 'Let the court remember this.',
    }))
    step(w, tape)
    step(loaded, JSON.parse(JSON.stringify(tape)))
    if (y % 10 === 0) assert.deepEqual(loaded, w)
    loaded = JSON.parse(JSON.stringify(loaded))
  }
  assert.deepEqual(loaded, w)
})

test('Ledger and counterfactual replay cross successive diplomacy, Pantheon and culture upgrades after an old council', async (t) => {
  const db = database(':memory:')
  t.after(db.close)
  const old = new Archive(db, 1000, null, 0)
  const w = awaken(advance(create(714), 128))
  db.sql('UPDATE snapshots SET state=? WHERE year=128', JSON.stringify(w))
  old.append(w, 9, [])
  enableDiplomacy(w)
  db.sql('INSERT INTO snapshots VALUES(137,?)', JSON.stringify(w))
  old.append(w, 1, [])
  enablePantheon(w)
  db.sql('INSERT INTO snapshots VALUES(138,?)', JSON.stringify(w))
  old.append(w, 2, [])
  db.sql('UPDATE head SET state=?,year=?', JSON.stringify(w), w.year)
  const archive = new Archive(db, 1000, null, 0)
  await archive.advance(12000)
  const get = (path) => archive.read(new Request('http://test/api/' + path))
  assert.equal(get('world?year=136').headers.get('etag'), '"714-136-v4"')
  assert.equal(get('world?year=137').headers.get('etag'), '"714-137-v5"')
  assert.equal(get('world?year=138').headers.get('etag'), '"714-138-v6"')
  assert.equal(get('world?year=139').headers.get('etag'), '"714-139-v6"')
  assert.equal(get('world?year=140').headers.get('etag'), '"714-140-v7"')
  const earlier = await get('ledger?start=136&until=150').json()
  const packet = await get('ledger?start=137&until=150').json()
  const events = await get('events?since=137&until=150').json()
  const end = await get('world?year=150').json()
  assert.deepEqual(replay(earlier.initial, earlier.tape, earlier), end)
  assert.equal(packet.diplomacy, 137)
  assert.equal(packet.pantheon, 138)
  assert.equal(packet.cultures, 140)
  assert.equal(packet.initial.pantheon, undefined)
  const act = events.find((e) => e.year === 138 && e.speech)
  assert.equal(compare(packet, events, end, act.id).eventId, act.id)
  assert.deepEqual(
    readLedger(packet)
      .slice(1)
      .flatMap((r) => r.events),
    events,
  )
})

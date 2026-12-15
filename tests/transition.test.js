import '../load-kernel.js'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Archive } from '../archive.js'
import { database } from '../database.js'
import { create, choices, step, upgrade, awaken } from '../public/engine.js'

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
  const direct = awaken(before)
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

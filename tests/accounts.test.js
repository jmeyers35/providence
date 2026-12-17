import '../load-kernel.js'
import { studyArchive } from '../research/study.js'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Archive } from '../archive.js'
import { database } from '../database.js'
import { create, upgrade, step } from '../public/engine.js'
import { readLedger } from '../public/accounts.js'

test('An old court joins the market without rewriting its history and the ledger matches every year', async (t) => {
  const db = database(':memory:')
  t.after(() => db.close())
  const previous = new Archive({ ...db, rules: {} }, 1000, null, 0)
  const w = create(714)
  while (w.year < 128) step(w)
  upgrade(w)
  db.sql('UPDATE snapshots SET state=? WHERE year=128', JSON.stringify(w))
  while (w.year < 149) {
    step(w)
    previous.record(w, [])
  }
  db.sql('UPDATE head SET year=?,state=?', w.year, JSON.stringify(w))
  const a = new Archive(
    db,
    1000,
    (c) => ({ ...c.actions.at(-1), god: c.god, speech: 'Carry the seed.' }),
    0,
  )
  assert.equal(a.markets, 149)
  assert.equal(a.epoch, 128)
  assert.equal(JSON.parse(a.replay(148)).economy, undefined)
  assert.deepEqual(JSON.parse(a.replay(149)).events, w.events)
  for (let y = 1; y <= 62; y++) await a.advance(1000 * y)
  const get = (path) => a.read(new Request('http://local/api/ledger' + path))
  const packet = await get('').json()
  assert.ok(packet.tape.some((d) => d.length))
  const rows = readLedger(packet)
  assert.equal(rows.length, 161)
  assert.equal(rows[0].year, 51)
  for (const r of rows) {
    const actual = JSON.parse(a.replay(r.year))
    assert.deepEqual(
      r.events,
      actual.events.filter((e) => e.year === r.year),
    )
    assert.equal(
      r.all.pop,
      actual.towns.reduce((n, t) => n + t.pop, 0),
    )
    assert.deepEqual(r.shipments, actual.economy?.shipments ?? [])
    assert.equal(r.all.trade, r.year > 149 ? r.shipments.reduce((n, s) => n + s.value, 0) : undefined)
    for (const town of r.towns) {
      const t = actual.towns[town.id]
      assert.equal(town.cash, t.market?.cash)
      assert.equal(town.food, t.food)
      assert.equal(town.price, r.year > 149 ? t.market.price : undefined)
    }
  }
  const b = new Archive(db, 1000, null, 0)
  assert.equal(b.markets, 149)
  assert.deepEqual(JSON.parse(b.replay(211)), JSON.parse(a.replay(211)))
  for (const query of ['?start=-1', '?until=212', '?until=3&start=4', '?start=1', '?until=1.1'])
    assert.equal(get(query).status, 400)
})

test('Two sample winters replay without new credit while keeping the public history intact', () => {
  for (const [seed, year, site, ending] of [
    [2, 249, 7, 255],
    [7, 239, 1, 245],
  ]) {
    const w = studyArchive(true, seed)
    const source = {
      initial: w.year(140),
      epoch: 128,
      markets: 148,
      tape: Array.from({ length: 160 }, () => []),
    }
    const rows = readLedger(source)
    const entry = rows.find((r) => r.year === year)
    const replay = readLedger(source, year).at(-1)
    assert.ok(entry.shipments.some((s) => s.credit > 0 && s.to === site))
    assert.ok(!replay.shipments.some((s) => s.credit > 0))
    assert.ok(replay.events.some((e) => e.type === 'famine' && e.site === site))
    assert.ok(replay.towns[site].pop < entry.towns[site].pop)
    assert.equal(source.initial.year, 140)
    assert.deepEqual(
      entry.events,
      w.year(year).events.filter((e) => e.year === year),
    )
    const verdict = rows
      .find((r) => r.year === ending)
      .events.find((e) => e.type === 'market' && e.site === site)
    assert.equal(verdict.kind, seed === 2 ? 'repaid' : 'default')
    assert.equal(verdict.causeYear, year)
  }
})

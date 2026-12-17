import '../load-kernel.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { create, industrialize, readLedger, replay, step } from '../public/engine.js'
import { freshGenesis } from '../archive.js'

test('New timelines replay forge stocks and shipments through the Ledger', () => {
  const initial = JSON.parse(JSON.parse(freshGenesis().snapshots)[0].state)
  assert.equal(initial.rules.production, 1)
  const tape = Array.from({ length: 20 }, () => [])
  const rows = readLedger({ initial, tape })
  const w = structuredClone(initial)
  const traded = new Set()
  for (const row of rows.slice(1)) {
    step(w)
    assert.deepEqual(row.shipments, w.economy.shipments)
    for (const shipment of row.shipments) traded.add(shipment.good)
    for (const t of row.towns) assert.deepEqual(t.forge, w.towns[t.id].market.forge)
  }
  for (const good of ['ore', 'iron', 'charcoal']) assert(traded.has(good), good)
  assert.deepEqual(replay(initial, tape), w)
})

test('An iron shortage costs harvests even when timber repairs save worn tools', () => {
  const poor = industrialize(create(714, { production: 1, trade: false }))
  const t = poor.towns[0]
  Object.assign(t.market, { grove: 1, skill: 1, tools: Math.round(t.pop * 0.06) })
  const rich = structuredClone(poor)
  rich.towns[0].market.forge.iron = t.pop
  step(poor)
  step(rich)
  const a = poor.towns[0].market
  const b = rich.towns[0].market
  assert.equal(a.forge.limit, 'Ore')
  assert(a.forge.repaired > 0)
  assert.equal(b.forge.repaired, 0)
  assert.equal(b.timber - a.timber, a.forge.repaired)
  assert(b.tools > a.tools)
  assert(b.harvest > a.harvest)
})

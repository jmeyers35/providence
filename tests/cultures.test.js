import '../load-kernel.js'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { advance, batch, create, enableCultures, enablePantheon, replay, step } from '../public/engine.js'

function world(custom, options = {}) {
  const w = enableCultures(create(714, options))
  const c = w.towns[0].culture
  c.custom = custom
  c.memories[custom] = { strength: 60, site: 0, year: 0, id: null }
  return w
}

test('The same grain seller protects a larger winter reserve after famine than after trade', () => {
  function exports(custom) {
    const w = world(custom, { alms: false })
    const [seller, buyer] = w.towns
    for (const t of w.towns) t.near = []
    buyer.near = [seller.id]
    buyer.market.cash = 100000
    buyer.food = 0
    buyer.stress = 3
    buyer.pop = 4 * seller.pop
    seller.food = Math.round(seller.pop * 0.6)
    seller.ward = 2
    step(w)
    const sale = w.economy.shipments.find((s) => s.from === 0 && s.to === 1 && s.good === 'grain')
    assert.ok(sale)
    return sale.units
  }
  assert.ok(exports('scarcity') < exports('invasion'))
  assert.ok(exports('invasion') < exports('trade'))
})

test('A capital that remembers revolt can reject an heir the same court would have accepted', () => {
  function inherits(custom) {
    const w = world(custom)
    const court = w.realms[w.towns[0].realm]
    assert.equal(court.capital, 0)
    const heir = court.heir
    court.legitimacy = 42
    w.people[court.leader].born = -85
    w.people[court.leader].ambition = 'Defend the old rites'
    w.people[heir].born = -26
    step(w)
    return w.realms[court.id].leader === heir
  }
  assert.equal(inherits('trade'), true)
  assert.equal(inherits('revolt'), false)
})

test('A priest loses more authority in the same drought after divine abandonment', () => {
  function authority(custom) {
    const w = world(custom)
    w.towns[0].stress = 3
    step(w)
    return w.towns[0].priest.authority
  }
  assert.ok(authority('abandonment') < authority('invasion'))
})

test('Cultural change keeps dated evidence, past names and identical replay through a restart', () => {
  const w = enablePantheon(advance(create(714), 128))
  const latest = w.events.slice()
  enableCultures(w)
  const lorn = w.towns.find((t) => t.name === 'Lorn')
  const fall = latest.find((e) => e.title === 'Lorn falls to Kelmar')
  assert.equal(lorn.culture.memories.invasion.id, fall.id)
  assert.deepEqual(w.events, latest)
  const rows = batch(w, 200, [], 32)
  const snapshot = rows.find((r) => r.snapshot).snapshot
  assert.deepEqual(replay(snapshot, Array(w.year - snapshot.year).fill([])), w)
  const changes = rows.flatMap((r) => r.events).filter((e) => e.type === 'custom')
  assert.ok(changes.some((e) => e.cause))
  const history = [...latest, ...rows.flatMap((r) => r.events)]
  for (const e of changes.filter((e) => e.cause)) {
    assert.ok(history.some((a) => a.id === e.cause && a.year === e.causeYear && a.id < e.id))
  }
  assert.ok(w.towns.some((t) => t.culture.past.some((key) => key !== t.culture.custom)))
  assert.ok(w.towns.some((t) => Object.values(t.culture.memories).some((m) => m.site !== t.id)))
})

test('Guests carry memories and pick a slightly busier refuge with a Guest Fire', () => {
  function flight(custom) {
    const w = world(custom, { trade: false })
    const [host, alternative, home] = w.towns
    host.pop = Math.round(0.51 * host.base)
    alternative.pop = Math.round(0.49 * alternative.base)
    home.near = [host.id, alternative.id]
    home.food = 0
    home.pop = 2 * home.base
    home.stress = 3
    home.culture.memories.revolt = { strength: 75, site: 2, year: 0, id: null }
    step(w)
    return w
  }
  const open = flight('isolation')
  const ordinary = flight('trade')
  assert.ok(open.towns[0].pop > ordinary.towns[0].pop)
  assert.equal(open.towns[0].culture.memories.revolt.site, 2)
  assert.equal(ordinary.towns[1].culture.memories.revolt.site, 2)
})

test('An autonomous world develops all six customs and keeps earlier names', () => {
  const seen = new Set()
  const w = enableCultures(create(714))
  for (const { events } of batch(w, 400, [], 0)) {
    for (const event of events) if (event.type === 'custom') seen.add(event.kind)
  }
  assert.deepEqual(seen, new Set(['trade', 'isolation', 'abandonment', 'scarcity', 'invasion', 'revolt']))
  assert.ok(w.towns.some((t) => t.culture.past.length >= 3))
})

test('The Night Watch changes the fate of Mares in the second year', () => {
  const w = step(enableCultures(create(714, { trade: false })))
  const town = w.towns.find((t) => t.name === 'Mares')
  const ordinary = step(structuredClone(w))
  assert.notEqual(ordinary.towns[town.id].realm, town.realm)
  const prior = town.realm
  town.culture.custom = 'invasion'
  town.culture.memories.invasion = { strength: 60, site: town.id, year: 1, id: null }
  step(w)
  assert.equal(w.towns[town.id].realm, prior)
})

test('A single early revolt can fade even when its local name survives', () => {
  const w = world('revolt', { trade: false })
  advance(w, 64)
  assert.ok(w.towns[0].culture.past.includes('revolt'))
  assert.equal(w.towns[0].culture.memories.revolt, undefined)
  assert.notEqual(w.towns[0].culture.custom, 'revolt')
})

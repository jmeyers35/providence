import '../load-kernel.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { create, enableCultures, replay, step } from '../public/engine.js'
import { freshGenesis } from '../archive.js'

test('Group accounts close against town cash and temple silver after replay', () => {
  const initial = JSON.parse(JSON.parse(freshGenesis().snapshots)[0].state)
  const w = structuredClone(initial)
  const tape = Array.from({ length: 20 }, () => [])
  let reforms = 0
  for (const decisions of tape) {
    const before = w.towns.map((t) => t.market.cash - t.temple.treasury)
    step(w, decisions)
    for (const { id, market, temple, pop, society: s } of w.towns) {
      assert.deepEqual(Object.keys(s.groups).sort(), [
        'artisans',
        'clergy',
        'merchants',
        'nobility',
        'peasants',
      ])
      const groups = Object.values(s.groups)
      const sum = (field) => groups.reduce((total, g) => total + g[field], 0)
      assert.equal(sum('pop'), pop)
      assert.equal(sum('opening'), market.cash - temple.treasury)
      if (w.year > 1) assert.equal(s.net, sum('opening') - before[id])
      assert.equal(sum('wealth') + temple.treasury, market.cash)
      assert.equal(sum('spending'), sum('income'))
      assert.equal(sum('taxes'), sum('benefit'))
      for (const g of groups) {
        assert.equal(g.wealth, g.opening - g.spending + g.income - g.taxes + g.benefit)
        assert(g.wealth >= 0 && g.grievance >= 0 && g.grievance <= 100)
      }
      if (s.last?.year === w.year) {
        const event = w.events.find((e) => e.id === s.last.id)
        assert.equal(event.site, id)
        assert.equal(event.policy, s.policy)
        assert.equal(event.legitimacy, s.legitimacy)
        if (event.kind === 'reform') {
          assert.notEqual(event.previous, s.coalition)
          reforms++
        }
      }
    }
  }
  assert(reforms > 0)
  assert.deepEqual(replay(initial, tape), w)
  const legacy = enableCultures(create(714, { production: 1 }))
  step(legacy)
  assert(legacy.towns.every((t) => !t.society))
})

test('Foreign merchant wealth can swing an importing town toward workshop contracts', () => {
  const w = enableCultures(create(714, { production: 1, classes: 1, representation: 'property' }))
  for (let year = 1; year < 5; year++) step(w)
  function election(owner) {
    const copy = structuredClone(w)
    const g = copy.towns[12].society.groups
    const purse = g.merchants.wealth + g.nobility.wealth
    g.merchants.wealth = g.nobility.wealth = 0
    g[owner].wealth = purse
    return step(copy)
  }
  const poor = election('nobility')
  const rich = election('merchants')
  assert.deepEqual(poor.economy.shipments, rich.economy.shipments)
  assert(rich.economy.shipments.some((s) => s.from === 12 && s.to === 21))
  assert.notEqual(rich.towns[12].realm, rich.towns[21].realm)
  const a = poor.towns[21].society
  const b = rich.towns[21].society
  assert(b.foreign > a.foreign)
  assert.equal(a.policy, 'grain relief')
  assert.equal(b.policy, 'workshop contracts')
  assert(b.groups.merchants.benefit > a.groups.merchants.benefit)
})

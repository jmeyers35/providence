import '../load-kernel.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { create, step, upgrade } from '../public/engine.js'
import {
  record,
  initFaith,
  interpret,
  spread,
  migrateFaith,
  faithYear,
  claimFaith,
} from '../research/rules.js'

function congregation() {
  const w = create(714)
  initFaith(w)
  for (const r of w.realms) r.legitimacy = 55
  return w
}

test('The new calendar preserves recorded miracles, existing rites and the archive', () => {
  const w = create(714)
  while (w.year < 114) step(w)
  const prior = structuredClone(w.events)
  const rites = w.towns.map((t) => t.faith)
  initFaith(w)
  assert.deepEqual(w.events, prior)
  for (const t of w.towns) assert.deepEqual(t.beliefs, { [rites[t.id]]: 1 })
  const rill = w.towns.find((t) => t.name === 'Rill')
  assert.equal(rill.claim.credit, 'Mother of Wells')
  assert.equal(w.gods[rill.claim.god].name, 'Eira')
  assert.equal(rill.claim.id, 140)
  const challenge = record(w, rill, 'dispute', 'Eira claims the rain', 'The god spoke.', rill.claim)
  claimFaith(w, rill, w.gods[0], challenge)
  assert(rill.beliefs.Eira > 0 && rill.beliefs['Mother of Wells'] > 0)
  assert.equal(rill.claim.disputed, true)
  assert.equal(rill.claim.id, 140)
})

test('Trade and migration carry minority faiths without replacing the whole town', () => {
  const w = congregation()
  const [donor, target, refuge] = w.towns
  const existing = target.faith
  spread(w, donor, target, Math.ceil(target.pop * 0.25))
  assert.equal(target.faith, existing)
  assert(target.beliefs[donor.faith] > 0)
  const leaving = Math.round(refuge.pop * 0.12)
  refuge.incoming = leaving
  migrateFaith(w, target, refuge, leaving)
  refuge.pop += leaving
  refuge.incoming = 0
  faithYear(w)
  assert(refuge.beliefs[donor.faith] > 0 && refuge.beliefs[target.faith] > 0)
  assert(refuge.beliefs[refuge.faith] > 0.8)
})

test('A challenged interpretation can survive as scripture or fail against the same harvest deadline', () => {
  const w = congregation()
  const god = w.gods[0]
  for (const t of w.towns) {
    const omen = record(w, t, 'divine', 'Rain in ' + t.name, 'The fields drank.', null, { god: god.id })
    t.omen = { ...omen, kind: 'rain', god: god.id }
    interpret(w, t, god, omen)
    if (t.prophecy) break
  }
  const town = w.towns.find((t) => t.prophecy)
  assert(town)
  const prophecy = town.prophecy
  assert.equal(w.events.find((e) => e.id === prophecy.id).cause, town.omen.id)
  for (const success of [true, false]) {
    const branch = JSON.parse(JSON.stringify(w))
    const t = branch.towns[town.id]
    t.food = success === prophecy.full ? t.pop : 0
    while (branch.year < prophecy.due) {
      branch.year++
      faithYear(branch)
    }
    const result = branch.events.find(
      (e) => e.cause === prophecy.id && ['schism', 'prophecy'].includes(e.type),
    )
    assert.equal(t.prophecy, null)
    if (success) {
      assert.equal(result.type, 'schism')
      const order = branch.faiths[result.faith]
      assert.equal(order.founder, prophecy.name)
      assert.equal(order.origin.id, result.id)
      assert.notEqual(order.doctrine, branch.faiths[order.parent].doctrine)
      assert(order.book.includes(prophecy.name))
      assert(order.verse.includes(t.name))
      assert(t.beliefs[result.faith] > 0 && t.beliefs[order.parent] > 0)
      assert.equal(t.priest.name, prophecy.name)
      assert.equal(t.priest.office, 'Prophet')
    } else {
      assert.equal(result.type, 'prophecy')
      assert.equal(Object.values(branch.faiths).filter((f) => f.parent !== null).length, 0)
    }
  }
})

test('Doctrine changes conversion, soil recovery and priestly tenure', () => {
  const w = congregation()
  const [donor, target] = w.towns
  donor.soil = 0.75
  const copy = structuredClone(w)
  copy.faiths[donor.faith].doctrine = 'Hospitality'
  spread(w, donor, target, 400)
  spread(copy, copy.towns[0], copy.towns[1], 400)
  assert(copy.towns[1].beliefs[donor.faith] > target.beliefs[donor.faith])
  w.year = copy.year = 5
  w.towns[2].priest.authority = copy.towns[2].priest.authority = 30
  copy.faiths[w.towns[2].faith].doctrine = 'Covenant'
  faithYear(w)
  faithYear(copy)
  assert(donor.soil > copy.towns[0].soil)
  assert.equal(w.towns[2].priest.since, 5)
  assert.equal(copy.towns[2].priest.since, 0)
})

test('A millennium of disagreeing priests preserves total believers and unique branches', () => {
  const w = create(714)
  while (w.year < 128) step(w)
  upgrade(w)
  const names = new Set()
  for (let i = 0; i < 1000; i++) {
    step(w)
    for (const e of w.events)
      if (e.year === w.year && e.type === 'schism') {
        assert(!names.has(e.faith))
        names.add(e.faith)
        assert.equal(w.faiths[e.faith].origin.id, e.id)
      }
    for (const t of w.towns) {
      const shares = Object.values(t.beliefs)
      assert(shares.length <= 6)
      assert(shares.every((s) => s > 0 && s <= 1))
      assert(Math.abs(1 - shares.reduce((sum, s) => sum + s, 0)) < 1e-9)
      assert.equal(t.beliefs[t.faith], Math.max(...shares))
      for (const name of Object.keys(t.beliefs)) assert(w.faiths[name])
      assert(w.faiths[t.priest.faith])
      if (t.claim) assert(w.faiths[t.claim.credit])
    }
  }
  assert(names.size > 0)
})

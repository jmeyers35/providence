import '../load-kernel.js'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  create,
  enableDiplomacy,
  enablePantheon,
  step,
  choices,
  cleanDecision,
  replay,
  batch,
} from '../public/engine.js'
import { consult, divineYear } from '../research/rules.js'

test('The Oracle can still name a god when every generated name belongs to an old church', () => {
  const w = enablePantheon(create(71))
  for (let round = 0; round < 4; round++) {
    for (const name of consult(w).oracle.name) {
      assert.ok(!w.faiths[name])
      w.faiths[name] = { name, relic: { uid: round } }
    }
  }
  const [fresh] = consult(w).oracle.name
  assert.ok(fresh && !w.faiths[fresh])
})

test('The Oracle ranks pressure over 24 years without scheduling a birth', () => {
  const w = enablePantheon(create(71))
  const due = w.oracle.next
  w.towns[0].plague = 1
  for (let i = 0; i < 12; i++) {
    w.year++
    divineYear(w)
  }
  assert.equal(w.oracle.next, due)
  assert.equal(w.oracle.pressure.Hearth, 12)
  w.events.push({ title: 'A secret accusation', private: true })
  const first = consult(w)
  assert.doesNotMatch(first.prompt, /secret accusation/)
  assert.equal(first.oracle.domain[0], 'Hearth')
  w.towns[0].plague = 0
  w.economy.shipments = Array.from({ length: w.towns.length }, () => ({}))
  for (let i = 0; i < 24; i++) {
    w.year++
    divineYear(w)
  }
  assert.equal(w.oracle.pressure.Hearth, 0)
  assert.equal(w.oracle.pressure.Tides, 24)
  assert.equal(consult(w).oracle.domain[0], 'Tides')
})

function decline(enable = enablePantheon) {
  const w = enable(create(31, { fading: 3 }))
  w.year = 40
  w.oracle.next = 42
  const eira = w.gods[0]
  eira.vitality = 0.01
  const shrine = w.towns[eira.plan.site]
  shrine.beliefs = { Eira: 0.6, Vael: 0.4 }
  shrine.faith = 'Eira'
  return w
}

test('Death leaves a dormant gift and a church, then a rival disputes the succession', () => {
  const w = decline()
  const prior = structuredClone(w)
  step(w)
  const death = w.events.find((e) => e.type === 'death' && e.uid === 0)
  assert.equal(death.relic, 'First fruits')
  assert.equal(w.oracle.vacancies.Harvest, 'Eira')
  assert.equal(w.faiths.Eira.patron, null)
  assert.equal(w.faiths.Eira.relic.id, death.id)
  assert.equal(w.faiths.Eira.relic.uid, 0)
  const vacant = JSON.parse(JSON.stringify(w))
  for (let i = 0; i < 5; i++) {
    assert.equal(choices(w)[0]?.oracle, undefined)
    step(w)
    assert.equal(w.gods[0].power, 0)
    assert.equal(w.oracle.vacancies.Harvest, 'Eira')
  }
  const [c] = choices(w)
  assert.ok(c.oracle.domain.includes('Harvest'))
  assert.match(c.prompt, /Eira left [1-9]/)
  const proposal = {
    god: -1,
    kind: 'birth',
    name: c.oracle.name[0],
    drive: c.oracle.drive[0],
    temper: c.oracle.temper[0],
    domain: 'Harvest',
    target: c.actions[0].target,
    power: 900,
    signature: 'Invented',
  }
  assert.equal(cleanDecision(c, { ...proposal, domain: 'Dominion' }), null)
  assert.equal(cleanDecision(c, { ...proposal, domain: 'Chaos' }), null)
  const decision = cleanDecision(c, proposal)
  assert.ok(decision)
  const fallback = structuredClone(w)
  step(fallback, [{ ...proposal, domain: 'Chaos' }])
  assert.deepEqual(fallback, step(structuredClone(w)))
  assert.equal(fallback.events.find((e) => e.type === 'birth').source, 'instinct')
  const unopposed = structuredClone(w)
  const relicTown = unopposed.towns[unopposed.faiths.Eira.relic.site]
  relicTown.beliefs = { Eira: 0.99, Vael: 0.01 }
  relicTown.faith = 'Eira'
  step(unopposed, [decision])
  const peaceful = unopposed.events.find((e) => e.type === 'birth')
  assert.equal(peaceful.predecessor, 'Eira')
  assert.equal(peaceful.claimant, undefined)
  assert.equal(unopposed.gods[peaceful.god].relations[1], 0)
  step(w, [decision])
  const birth = w.events.find((e) => e.type === 'birth')
  assert.equal(birth.predecessor, 'Eira')
  assert.equal(birth.claimant, 'Vael')
  assert.equal(birth.cause, death.id)
  assert.equal(birth.source, 'model')
  const child = w.gods[birth.god]
  assert.notEqual(child.uid, 0)
  assert.equal(child.signature, 'First fruits')
  assert.equal(child.relations[1], -2)
  assert.equal(w.gods[1].relations[child.id], -2)
  assert.equal(child.power, 5)
  assert.equal(w.faiths.Eira.lostPatron, 'Eira')
  assert.equal(w.faiths.Eira.relic.birth.id, birth.id)
  assert.equal(w.faiths.Eira.relic.successor, child.name)
  assert.ok(w.towns.some((t) => t.beliefs.Eira > 0))
  assert.equal(w.oracle.vacancies.Harvest, undefined)
  const tape = [...Array(6).fill([]), [decision]]
  assert.deepEqual(replay(prior, tape), w)
  assert.deepEqual(replay(vacant, tape.slice(1)), w)
})

test('A pre-existing vacancy carries its original death reference through the upgrade', () => {
  const w = decline(enableDiplomacy)
  step(w)
  const events = structuredClone(w.events)
  enablePantheon(w)
  assert.deepEqual(w.events, events)
  assert.equal(w.oracle.vacancies.Harvest, 'Eira')
  assert.equal(w.faiths.Eira.relic.id, events.find((e) => e.type === 'death').id)
})

test('Relics retain their owners when a god slot and the rolling obituary list turn over', () => {
  const w = enablePantheon(create(714, { fading: 3 }))
  const events = batch(w, 1300, [], 0).flatMap((r) => r.events)
  const deaths = events.filter((e) => e.type === 'death')
  assert.ok(deaths.length > 12)
  for (const death of deaths) {
    const relic = w.faiths[death.faith].relic
    assert.equal(relic.uid, death.uid)
    assert.equal(relic.id, death.id)
    if (relic.birth) {
      const birth = events.find((e) => e.id === relic.birth.id)
      assert.equal(birth.cause, death.id)
      assert.equal(birth.faith, relic.successor)
      assert.ok(birth.year - death.year >= 6)
    }
  }
  assert.ok(w.gods.every((g) => g.power >= 0 && g.power <= 7))
  assert.ok(w.gods.length <= 12 && w.oracle.departed.length <= 12)
})

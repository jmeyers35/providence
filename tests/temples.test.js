import test from 'node:test'
import assert from 'node:assert/strict'
import { awaken, create, step } from '../public/engine.js'
import { record } from '../public/chronicle.js'
import { templeYear, templeAct, answer, templeBids, templePrompt } from '../public/temples.js'

function drought() {
  const w = awaken(create(714))
  w.year = 12
  for (const t of w.towns) {
    t.tech = 5
    t.might = 1
  }
  const t = w.towns[0]
  t.stress = 2
  t.disaster = record(w, t, 'drought', 'Dry wells', 'The river fell.')
  templeYear(w)
  return { w, t, p: t.temple.prayer }
}

test('Families ask for rain and only the requested deity and aid count as an answer', () => {
  const { w, t, p } = drought()
  assert.equal(p.kind, 'rain')
  assert.match(p.speaker, /families/)
  const g = w.gods[p.god]
  assert.ok(templePrompt(w, g).includes(t.name))
  const rain = { kind: 'rain', target: t.id, score: 0, effect: 'Rain' }
  templeBids(w, g, [rain])
  assert.ok(rain.score > 0)
  w.year++
  const ref = record(w, t, 'divine', 'A sign', 'Rain')
  answer(w, g, t, { kind: 'teach' }, ref)
  answer(
    w,
    w.gods.find((x) => x !== g),
    t,
    rain,
    ref,
  )
  assert.equal(t.temple.prayer, p)
  answer(w, g, t, rain, ref)
  assert.equal(t.temple.prayer, null)
  assert.ok(t.beliefs[g.name] > 0)
  const result = w.events.find((e) => e.kind === 'answer')
  assert.equal(result.cause, p.id)
  assert.equal(result.act, ref.id)
  assert.equal(w.events.find((e) => e.id === p.id).cause, t.disaster.id)
})

test('A deceased deity cannot answer, even if the Oracle later reuses the seat', () => {
  const { w, t, p } = drought()
  const old = w.gods[p.god]
  w.gods[p.god] = { ...old, name: 'The stranger', uid: old.uid + 500 }
  const influence = t.temple.influence
  w.year++
  answer(w, w.gods[p.god], t, { kind: 'rain' }, p)
  assert.equal(t.temple.prayer, p)
  templeYear(w)
  assert.equal(t.temple.prayer, null)
  assert.ok(t.temple.influence < influence)
  const silence = w.events.find((e) => e.kind === 'silence')
  assert.equal(silence.cause, p.id)
  assert.equal(silence.god, undefined)
})

test('Courts can obey, defy or reinterpret the same command under different political conditions', () => {
  const outcomes = new Set()
  for (let seed = 1; seed <= 120 && outcomes.size < 3; seed++) {
    const w = awaken(create(seed)),
      t = w.towns[0],
      g = w.gods[0]
    t.soil = 0.7
    const ref = templeAct(w, g, t, { kind: 'command' }, 'Remember the earth.', 'instinct')
    const food = t.food,
      legitimacy = w.realms[t.realm].legitimacy
    w.year = 5
    templeYear(w)
    assert.ok(t.temple.law)
    w.year++
    templeYear(w)
    assert.equal(t.temple.law, null)
    const result = w.events.find((e) => e.type === 'command' && e.cause === ref.id)
    outcomes.add(result.kind)
    if (result.kind === 'obedience') {
      assert.ok(t.food < food)
      assert.ok(t.soil > 0.7)
      assert.ok(w.realms[t.realm].legitimacy > legitimacy)
    } else {
      assert.equal(t.food, food)
      if (result.kind === 'defiance') assert.ok(w.realms[t.realm].legitimacy < legitimacy)
    }
  }
  assert.deepEqual(outcomes, new Set(['obedience', 'defiance', 'interpretation']))
})

test('Shrines move existing silver to a poor neighbor and leave a public entry', () => {
  const w = awaken(create(9)),
    source = w.towns[0],
    dest = w.towns[source.near[0]]
  for (const t of w.towns) t.temple.influence = 0
  source.priest.faith = source.temple.faith = 'Mother of Wells'
  source.temple.influence = 99
  source.temple.treasury = Math.floor(source.market.cash / 4)
  source.market.cash += dest.market.cash
  dest.market.cash = 0
  const total = w.economy.silver
  const before = source.market.cash
  w.year = 9
  templeYear(w)
  const gift = w.economy.gifts[0]
  assert.equal(gift.from, source.id)
  assert.equal(gift.to, dest.id)
  assert.equal(gift.value, before - source.market.cash)
  assert.equal(gift.value, dest.market.cash)
  assert.equal(gift.value, dest.market.alms)
  assert.equal(
    w.towns.reduce((n, t) => n + t.market.cash, 0),
    total,
  )
  assert.ok(w.events.some((e) => e.type === 'church' && e.kind === 'relief' && e.other === dest.id))
})

test('All church wealth stays inside town accounts over centuries of trade and conversion', () => {
  const w = awaken(create(2))
  for (let y = 0; y < 500; y++) {
    step(w)
    assert.equal(
      w.towns.reduce((n, t) => n + t.market.cash, 0),
      w.economy.silver,
    )
    for (const t of w.towns) {
      assert.ok(t.temple.treasury >= 0 && t.temple.treasury <= t.market.cash)
      assert.ok(w.faiths[t.temple.faith])
      assert.ok(t.temple.influence >= 0 && t.temple.influence <= 100)
      const received = w.economy.gifts.reduce(
        (n, g) => n + g.value * (Number(g.to === t.id) - Number(g.from === t.id)),
        0,
      )
      assert.equal(received, t.market.alms)
    }
  }
})

test('A church can oppose its sovereign after the death of its patron', () => {
  const w = awaken(create(9))
  const t = w.towns.find((t) => !t.capital)
  const realm = w.realms[t.realm]
  for (const town of w.towns) town.temple.influence = 0
  t.priest.faith = t.temple.faith = 'Vael'
  t.temple.influence = 90
  t.temple.treasury = Math.floor(t.market.cash / 4)
  w.gods[1].died = 8
  const originalCash = t.market.cash
  const originalLegitimacy = realm.legitimacy
  w.year = 9
  templeYear(w)
  assert.ok(realm.legitimacy < originalLegitimacy)
  assert.equal(t.market.cash, originalCash)
  assert.ok(t.temple.treasury < Math.floor(originalCash / 4))
  assert.equal(t.temple.faith, 'Vael')
  assert.ok(w.events.some((e) => e.kind === 'court' && e.faith === 'Vael' && e.text.includes('condemn')))
})

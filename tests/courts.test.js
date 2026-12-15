import '../load-kernel.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { create, step, upgrade } from '../public/engine.js'
import { courtTrade, politics } from '../research/rules.js'

function world() {
  const w = create(714)
  while (w.year < 128) step(w)
  return upgrade(w)
}
test('A court remembers its predecessor and a grown child inherits a family debt', () => {
  const w = world(),
    r = w.realms[0],
    p = w.people[r.leader],
    child = w.people[r.heir]
  const old = r.ruler
  assert.equal(p.name, old)
  assert.equal(child.parent, p.id)
  p.born = w.year - 83
  child.born = w.year - 54
  const loss = w.events.findLast((e) => e.type === 'war')
  p.grudge = { id: loss.id, year: loss.year, realm: loss.to }
  w.year++
  for (const t of w.towns) t.scar = 2
  politics(w)
  assert.equal(r.leader, child.id)
  assert.equal(p.died, w.year)
  assert.equal(child.grudge.realm, loss.to)
  assert.equal(r.lineage.at(-1).person, p.id)
  assert.equal(r.decree.id, w.events.find((e) => e.person === child.id && e.type === 'crown').id)
})
test('A relief pact binds both courts and creates a personal friendship', () => {
  const w = world(),
    a = w.realms[0],
    b = w.realms[1]
  a.ties[1] = b.ties[0] = 2
  const donor = w.towns[a.capital],
    t = w.towns[b.capital]
  courtTrade(w, donor, t, t.pop * 0.2)
  assert.deepEqual(a.allies, [b.id])
  assert.deepEqual(b.allies, [a.id])
  assert.equal(w.people[a.leader].friend, b.leader)
  assert.equal(w.people[b.leader].memory.at(-1).id, w.events.at(-1).id)
  courtTrade(w, donor, t, t.pop * 0.2)
  assert.equal(a.allies.length, 1)
})
test('Low legitimacy shifts succession to the assembly, whose delegates replace their leaders', () => {
  const w = world(),
    r = w.realms[0]
  r.legitimacy = 10
  r.reformed = w.year - 20
  const p = w.people[r.leader]
  p.born = w.year - 25
  for (const t of w.towns) {
    t.scar = 50
    t.plague = 0
  }
  for (let i = 0; i < 13; i++) {
    w.year++
    politics(w)
  }
  assert.equal(r.government, 'Assembly')
  assert.notEqual(r.leader, p.id)
  assert.equal(p.died, null)
  assert.equal(w.people[r.leader].parent, null)
})
test('A contested town can found a persistent state and gains its own diplomatic ties', () => {
  const w = world()
  for (const t of w.towns) t.scar = 2
  const t = w.towns.find((t) => t.id >= 7 && !t.capital)
  const parent = t.realm,
    old = w.realms[parent]
  old.legitimacy = 20
  t.faith = 'Minority'
  t.scar = 0
  t.identity = 90
  w.rules.resistance = 200
  w.year++
  politics(w)
  const court = w.realms[t.realm]
  assert.equal(court.parent, parent)
  assert.equal(court.capital, t.id)
  assert.equal(t.origin, court.id)
  assert(!old.allies.includes(court.id))
  assert(w.people[court.leader])
  for (const r of w.realms) {
    assert.equal(r.ties.length, w.realms.length)
    assert.equal(r.ties[court.id], court.ties[r.id])
  }
})
test('Popular delegates survive the same vote that removes a distrusted incumbent', () => {
  const w = world(),
    r = w.realms[0],
    p = w.people[r.leader]
  for (const t of w.towns) {
    t.scar = 8
    t.plague = 0
  }
  r.government = 'Assembly'
  r.reformed = r.accession = w.year - 11
  p.born = w.year - 32
  w.year++
  const other = structuredClone(w)
  r.legitimacy = 100
  other.realms[0].legitimacy = 15
  politics(w)
  politics(other)
  assert.equal(w.realms[0].leader, p.id)
  assert.notEqual(other.realms[0].leader, p.id)
})

test('Century-scale changes preserve capitals, family identities and mutual alliances', () => {
  const w = world()
  let exiles = 0
  let elections = 0
  for (let i = 0; i < 600; i++) {
    step(w)
    for (const r of w.realms) {
      assert(r.legitimacy >= 0 && r.legitimacy <= 100)
      const seats = w.towns.filter((t) => t.realm === r.id && t.capital)
      assert.equal(seats.length, Number(r.capital !== null))
      if (r.capital === null) {
        exiles++
        assert.equal(r.leader, null)
        assert.equal(r.heir, null)
        assert.deepEqual(r.allies, [])
        continue
      }
      assert.equal(seats[0].id, r.capital)
      const p = w.people[r.leader],
        heir = w.people[r.heir]
      assert.equal(p.name, r.ruler)
      assert.equal(p.house, r.dynasty)
      assert.equal(p.died, null)
      assert.equal(heir.died, null)
      if (r.government === 'Monarchy') assert.equal(heir.parent, r.leader)
      else elections++
      for (const a of r.allies) assert(w.realms[a].allies.includes(r.id))
      for (const other of w.realms) assert.equal(r.ties[other.id], other.ties[r.id])
    }
    for (const t of w.towns) assert(w.realms[t.realm].capital !== null)
  }
  assert(exiles > 0 && elections > 0 && w.realms.length > 7)
})

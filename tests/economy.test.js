import test from 'node:test'
import assert from 'node:assert/strict'
import { create, industrialize, step, upgrade } from '../public/engine.js'
import { clearMarkets, produce } from '../public/economy.js'

function ship(w, from, to, amount) {
  from.food -= amount
  to.food += amount
}

function shortage() {
  const w = industrialize(create(714))
  w.rules.alms = false
  for (const t of w.towns) {
    t.pop = 1000
    t.food = 1000
    t.near = []
    Object.assign(t.market, { cash: 560, tools: 90, timber: 100 })
  }
  const [t, n] = w.towns
  t.near = [n.id]
  t.food = 540
  n.food = 1660
  t.market.cash = 0
  n.market.cash = 1120
  w.economy.silver = w.towns.length * 560
  return w
}

test('A market starts at the observed year and cannot mint a second endowment', () => {
  const w = upgrade(create(714))
  for (let y = 0; y < 35; y++) step(w)
  const history = structuredClone(w.events)
  industrialize(w)
  assert.equal(w.economy.since, 35)
  assert.deepEqual(w.events, history)
  step(w)
  const now = structuredClone(w)
  industrialize(w)
  assert.deepEqual(w, now)
})

test('A ration shipment on credit moves grain but no silver and can avert a famine', () => {
  const w = shortage()
  const noLoan = structuredClone(w)
  noLoan.rules.credit = false
  clearMarkets(noLoan, ship)
  assert.equal(noLoan.towns[0].food, 540)
  clearMarkets(w, ship)
  const [t, n] = w.towns
  const [sale] = w.economy.shipments
  assert.equal(sale.good, 'grain')
  assert.equal(t.food + n.food, 2200)
  assert(t.food > 710)
  assert.equal(t.food - 540, sale.units)
  assert.equal(t.market.debt, sale.value)
  assert.equal(t.market.imports, n.market.exports)
  assert.equal(t.market.cash, 0)
  assert.equal(n.market.cash, 1120)
  assert(t.market.price > n.market.price)
  assert.equal(t.market.creditor, n.id)
  assert.equal(t.market.due, w.year + 6)
  assert.equal(t.market.note.id, w.events.at(-1).id)
})

test('Default weakens the occupying court, closes credit temporarily, and cites the bond', () => {
  const w = shortage()
  clearMarkets(w, ship)
  const [t, n] = w.towns
  const origin = t.market.note
  t.realm = 2
  const court = w.realms[t.realm]
  const support = court.legitimacy
  const terms = court.ties[n.realm]
  w.year = t.market.due
  clearMarkets(w, ship)
  const e = w.events.at(-1)
  assert.equal(e.kind, 'default')
  assert.equal(e.cause, origin.id)
  assert.equal(e.causeYear, origin.year)
  assert.equal(t.market.debt, 0)
  assert.equal(t.market.creditor, null)
  assert(court.legitimacy < support)
  assert(court.ties[n.realm] < terms)
  assert.equal(court.ties[n.realm], w.realms[n.realm].ties[t.realm])
  court.ties[n.realm] = w.realms[n.realm].ties[t.realm] = 0
  n.food = 1700
  t.food = 540
  w.year++
  clearMarkets(w, ship)
  assert.equal(t.food, 540)
  w.year = t.market.embargo
  clearMarkets(w, ship)
  assert(t.food > 540)
})

test('Alms shared across a border can save a grain bond without printing silver', () => {
  const w = shortage()
  clearMarkets(w, ship)
  const [t, n, h] = w.towns
  const loan = t.market.note
  const debt = t.market.debt
  const support = w.realms[t.realm].legitimacy
  w.rules.alms = true
  h.beliefs = { [t.faith]: 1 }
  h.faith = t.faith
  for (const donor of w.towns.slice(3)) {
    donor.market.cash -= 180
    h.market.cash += 180
  }
  t.food = n.food = 1000
  w.year = t.market.due
  clearMarkets(w, ship)
  assert.equal(t.market.debt, 0)
  assert.equal(w.events.at(-1).kind, 'repaid')
  assert.equal(w.events.at(-1).cause, loan.id)
  assert(t.market.alms >= debt)
  assert(h.market.alms < 0)
  assert(
    w.economy.gifts.some((g) => g.from === h.id && g.to === t.id && g.faith === t.faith && g.value > 0),
  )
  assert(w.realms[t.realm].legitimacy > support)
  assert.equal(
    w.towns.reduce((n, t) => n + t.market.alms, 0),
    0,
  )
  assert.equal(
    w.towns.reduce((n, t) => n + t.market.cash, 0),
    w.economy.silver,
  )
})

test('Wood limits workshops and tools improve the harvest', () => {
  const w = shortage()
  const t = w.towns[0]
  Object.assign(t.market, { grove: 0, skill: 1, timber: 0, tools: 0 })
  const stocked = structuredClone(t)
  const equipped = structuredClone(t)
  stocked.market.timber = 100
  equipped.market.tools = 180
  const poor = produce(w, t)
  produce(w, stocked)
  const rich = produce(w, equipped)
  assert(stocked.market.forged > t.market.forged)
  assert(t.market.forged * 2 <= t.market.logged)
  assert(rich > poor)
})

test('All three goods circulate, accounts close and JSON replay remains exact over 300 years', () => {
  const w = industrialize(create(2))
  let copy = structuredClone(w)
  const goods = new Set()
  const sum = (key) => w.towns.reduce((a, t) => a + t.market[key], 0)
  const silver = sum('cash')
  for (let i = 0; i < 300; i++) {
    step(w)
    step(copy)
    if (i % 32 === 0) copy = JSON.parse(JSON.stringify(copy))
    let value = 0,
      grain = 0
    for (const s of w.economy.shipments) {
      assert(s.units > 0 && s.value > 0 && s.credit >= 0 && s.credit <= s.value)
      goods.add(s.good)
      value += s.value
      if (s.good === 'grain') grain += s.units
    }
    assert.equal(sum('imports'), value)
    assert.equal(sum('exports'), value)
    assert.equal(sum('sold'), grain)
    assert.equal(sum('bought'), grain)
    const gifts = new Array(w.towns.length).fill(0)
    for (const g of w.economy.gifts) {
      gifts[g.from] -= g.value
      gifts[g.to] += g.value
    }
    assert.deepEqual(w.towns.map((t) => t.market.alms), gifts)
    assert.equal(sum('alms'), 0)
    assert.equal(sum('cash'), silver)
    for (const { market: m } of w.towns) {
      assert(
        [m.cash, m.debt, m.tools, m.timber, m.harvest].every((x) => Number.isSafeInteger(x) && x >= 0),
      )
      assert([m.price, m.toolPrice, m.woodPrice].every((x) => Number.isFinite(x) && x > 0))
    }
  }
  assert.deepEqual(goods, new Set(['grain', 'timber', 'tools']))
  assert.deepEqual(copy, w)
})

test('Rival courts reject an otherwise affordable purchase and isolation closes every route', () => {
  const w = shortage()
  const [t, n] = w.towns
  t.market.cash = 1120
  n.market.cash = 0
  const open = structuredClone(w)
  clearMarkets(open, ship)
  assert.equal(open.towns[0].food, 1000)
  assert.equal(open.towns[1].food, 1200)
  assert.equal(open.towns[1].market.cash, open.towns[0].market.imports)
  w.realms[t.realm].ties[n.realm] = -1
  clearMarkets(w, ship)
  assert.equal(t.food, 540)
  assert.equal(t.market.cash, 1120)
  open.rules.trade = false
  step(open)
  assert.deepEqual(open.economy.shipments, [])
  assert.deepEqual(open.economy.gifts, [])
})

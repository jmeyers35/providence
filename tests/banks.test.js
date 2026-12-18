import '../load-kernel.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { create, enableCultures, industrialize, replay, step } from '../public/engine.js'
import { clearMarkets } from '../research/rules.js'
import { closeBooks } from '../bank-trials.js'

function shock(connected, currency = 'silver') {
  const w = create(714, { banks: 1, alms: false, currency })
  for (const t of w.towns) {
    t.pop = 1000
    t.food = 1000
    t.near = []
  }
  industrialize(w)
  const [buyer, seller, neighbor] = w.towns
  buyer.realm = 0
  seller.realm = 1
  neighbor.realm = 2
  w.realms[0].ties[1] = w.realms[1].ties[2] = 0
  buyer.food = 540
  buyer.near = [1]
  seller.food = 1660
  seller.near = connected ? [2] : []
  seller.market.cash += buyer.market.cash
  buyer.market.cash = 0
  clearMarkets(w)
  closeBooks(w)
  assert.equal(buyer.market.funding.length, connected ? 2 : 1)
  assert.deepEqual(w.events.find((e) => e.kind === 'loan').funding, buyer.market.funding)
  w.rules.trade = false
  return w
}

test('A grain default reaches the second bank only along an open route', () => {
  for (const connected of [true, false]) {
    const w = shock(connected)
    const { note, due, debt } = w.towns[0].market
    w.year = due
    const copy = JSON.parse(JSON.stringify(w))
    clearMarkets(w)
    clearMarkets(copy)
    assert.deepEqual(w, copy)
    closeBooks(w)
    const losses = w.events.filter((e) => e.kind === 'bankLoss')
    assert.deepEqual(losses.map((e) => e.site), connected ? [1, 2] : [1])
    const supplier = w.events.find((e) => e.kind === 'default')
    let lost = supplier.supplierLoss
    for (const e of losses) {
      assert.equal(e.cause, note.id)
      assert.equal(e.causeYear, note.year)
      assert.equal(e.loss, e.equityLoss + e.depositLoss)
      assert.equal(e.loss, w.towns[e.site].market.bank.loss)
      assert(e.insolvent && e.depositLoss > 0)
      lost += e.loss
    }
    assert.equal(lost, debt)
    assert.equal(w.towns[2].market.bank.loss > 0, connected)
    assert(w.towns.every((t) => t.market.bank.rate === 1))
  }
})

test('Installments restore bank reserves and leave no claim after repayment', () => {
  const w = shock(true)
  const [buyer, seller] = w.towns
  const debt = buyer.market.debt
  seller.market.cash -= debt
  buyer.market.cash += debt
  w.year++
  clearMarkets(w)
  closeBooks(w)
  assert(buyer.market.debt > 0 && buyer.market.debt < debt)
  w.year = buyer.market.due
  clearMarkets(w)
  closeBooks(w)
  assert.equal(buyer.market.debt, 0)
  assert(w.towns.every((t) => !t.market.bank.loans && !t.market.bank.loss))
})

test('Unbacked local notes raise the silver exchange rate across a realm', () => {
  const w = shock(true, 'local')
  w.year = w.towns[0].market.due
  clearMarkets(w)
  closeBooks(w)
  const rate = w.towns[1].market.bank.rate
  assert(rate > 1)
  assert(w.towns.filter((t) => t.realm === 1).every((t) => t.market.bank.rate === rate))
  assert.equal(w.towns[0].market.bank.rate, 1)
  for (let i = 0; i < 24; i++) {
    w.year++
    clearMarkets(w)
    closeBooks(w)
    assert(w.towns.every((t) => t.market.bank.issued >= t.market.bank.deposits))
  }
  assert(w.towns.every((t) => t.market.bank.rate === 1))
})

test('Banked worlds reconcile at each close and replay from their opening books', () => {
  const legacy = industrialize(create(714))
  step(legacy)
  assert(legacy.towns.every((t) => !t.market.bank && !t.market.funding))
  for (const currency of ['silver', 'local']) {
    const initial = enableCultures(create(714, { banks: 1, production: 1, currency, classes: 1 }))
    const w = structuredClone(initial)
    const tape = Array.from({ length: 80 }, () => [])
    for (const decisions of tape) {
      step(w, decisions)
      closeBooks(w)
      for (const { market, temple } of w.towns) {
        assert(temple.treasury >= 0 && temple.treasury <= market.cash)
        assert(market.bank.reserves >= Math.ceil(market.bank.deposits / 4))
      }
    }
    assert.deepEqual(w, replay(initial, tape))
  }
})

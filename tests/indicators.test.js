import '../load-kernel.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { create, enableCultures, readLedger, replay } from '../public/engine.js'
import { balances } from '../public/indicators.js'

function close(actual, expected) {
  assert.ok(Math.abs(actual - expected) < 1e-7, `${actual} differs from ${expected}`)
}

test('The Ledger leaves gaps before markets, temples, class accounts and realm formation', () => {
  const packet = { initial: create(714), markets: 2, divine: 4, tape: [[], [], [], [], []] }
  const rows = readLedger(packet)
  const history = rows.map((row) => balances(row, -1))
  assert.equal(history[1].cash, undefined)
  assert.ok(history[2].cash > 0)
  assert.equal(history[2].gdp, undefined)
  assert.equal(history[2].netTrade, undefined)
  assert.equal(history[3].temple, undefined)
  assert.equal(history[4].temple, 0)
  assert.equal(history[5].gini, undefined)
  assert.equal(history[5].deposits, undefined)
  assert.equal(history[5].realWage, undefined)
  assert.equal(balances(rows[5], -999), undefined)
  const { harvest, logged, forged } = rows[3].all
  close(history[3].realGdp, harvest + 1.3 * logged + 1.4 * forged)
})

test('Town, realm and world values agree with the recorded year and its boundaries', () => {
  const initial = enableCultures(create(714, { production: 1, classes: 1, banks: 1 }))
  const tape = Array.from({ length: 12 }, () => [])
  const rows = readLedger({ initial, tape })
  assert.equal(balances(rows[0], -1).wage, undefined)
  const opening = balances(rows[0], -1)
  assert.equal(opening.cash + opening.reserves, initial.economy.silver)
  for (const year of [1, 5, 12]) {
    const row = rows[year]
    const w = replay(structuredClone(initial), tape.slice(0, year))
    const town = w.towns[0]
    const realm = w.towns.filter((t) => t.realm === town.realm)
    for (const [scope, towns] of [
      [0, [town]],
      [-2 - town.realm, realm],
      [-1, w.towns],
    ]) {
      const b = balances(row, scope)
      const sum = (fn) => towns.reduce((n, t) => n + fn(t), 0)
      assert.equal(
        b.pop,
        sum((t) => t.pop),
      )
      assert.equal(
        b.temple,
        sum((t) => t.temple.treasury),
      )
      for (const key of ['deposits', 'reserves', 'loans', 'loss'])
        assert.equal(
          b[key],
          sum((t) => t.market.bank[key]),
        )
      close(b.price, sum((t) => t.market.price) / towns.length)
      close(b.unrest, sum((t) => t.society.unrest * t.pop) / b.pop)
      const workers = sum(({ society: { groups: g } }) => g.peasants.pop + g.artisans.pop)
      const pay = ({ society: { groups: g } }) => g.peasants.income + g.artisans.income
      close(b.wage, sum(pay) / workers)
      close(b.realWage, sum((t) => pay(t) / t.market.price) / workers)
      const groups = towns.flatMap((t) => Object.values(t.society.groups))
      let differences = 0
      for (const a of groups)
        for (const c of groups) differences += Math.abs(a.wealth * c.pop - c.wealth * a.pop)
      close(b.gini, differences / (2 * b.pop * (b.cash - b.temple)))
      const ids = new Set(towns.map((t) => t.id))
      let balance = 0,
        trade = 0
      for (const { from, to, value } of w.economy.shipments) {
        if (ids.has(from) || ids.has(to)) trade += value
        if (ids.has(from)) balance += value
        if (ids.has(to)) balance -= value
      }
      assert.equal(b.trade, trade)
      assert.equal(b.netTrade, balance)
      close(
        b.gdp,
        sum(({ market: m }) => {
          const f = m.forge
          const output =
            m.harvest * m.price +
            m.logged * m.woodPrice +
            f.mined * f.orePrice +
            f.burned * f.charcoalPrice +
            f.smelted * f.ironPrice +
            (m.forged + f.repaired) * m.toolPrice
          const inputs =
            (2 * f.burned + f.repaired) * m.woodPrice +
            f.smelted * (f.orePrice + f.charcoalPrice) +
            m.forged * f.ironPrice
          return output - inputs
        }),
      )
      close(
        b.realGdp,
        sum(
          ({ market: m }) =>
            m.harvest + 1.3 * m.logged + m.forge.mined + 0.4 * m.forged + 2.7 * m.forge.repaired,
        ),
      )
    }
  }
})

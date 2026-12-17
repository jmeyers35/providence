import './load-kernel.js'
import assert from 'node:assert/strict'
import { create, enableCultures } from './public/engine.js'
import { tick } from './public/kernel.js'

function compare(tax, representation) {
  let towns = 0,
    inequality = 0,
    moves = 0,
    residents = 0,
    turnovers = 0,
    crises = 0
  for (const seed of [714, 43, 99, 1234, 7128, 9123]) {
    let w = enableCultures(create(seed, { production: 1, classes: 1, tax, representation }))
    let state = JSON.stringify(w)
    for (let year = 1; year <= 40; year++) {
      const before = w.towns
      state = tick(state, 1, [], 32).state
      w = JSON.parse(state)
      assert.equal(w.year, year)
      for (const { id, society: s, pop, market, temple } of w.towns) {
        const groups = Object.values(s.groups)
        const wealth = market.cash - temple.treasury
        assert.equal(
          groups.reduce((sum, g) => sum + g.wealth, 0),
          wealth,
        )
        if (wealth) {
          for (const a of groups)
            for (const b of groups)
              inequality += Math.abs(a.wealth * b.pop - b.wealth * a.pop) / (2 * pop * wealth)
        }
        towns++
        moves += Math.abs(s.mobility)
        residents += pop
        const old = before[id].society
        if (old && s.coalition !== old.coalition) turnovers++
        if (s.unrest >= 45) crises++
      }
    }
  }
  return {
    tax,
    representation,
    meanTownGini: +(inequality / towns).toFixed(4),
    movesPerThousand: +((1000 * moves) / residents).toFixed(3),
    turnovers,
    crisisTownYears: crises,
    towns,
  }
}

const results = []
for (const tax of ['flat', 'progressive'])
  for (const representation of ['popular', 'property']) results.push(compare(tax, representation))
console.table(results)

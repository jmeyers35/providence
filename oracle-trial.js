import './load-kernel.js'
import { create, step, advance, replay, choices, validDecision } from './public/engine.js'
import { openOracle } from './local-model.js'
import { writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'

const summary = (w) => ({
  people: w.towns.reduce((n, t) => n + t.pop, 0),
  realms: w.realms.filter((r) => r.capital != null).length,
  events: w.serial,
})
const oracle = await openOracle()
const results = []
try {
  for (const seed of [714, 57, 926]) {
    const w = create(seed),
      base = advance(create(seed), 100),
      turns = []
    for (let i = 1; i <= 100; i++) {
      const [choice] = choices(w)
      const decisions = []
      if (choice) {
        let d
        try {
          d = await oracle.decide(choice)
        } catch (e) {
          console.error(e.message)
        }
        if (validDecision(choice, d)) decisions.push(d)
        const { kind, target } = choice.actions[0]
        turns.push({ year: i, instinct: { kind, target }, decision: decisions[0] ?? null })
        console.log(seed, i, kind, target, JSON.stringify(d))
      }
      step(w, decisions)
    }
    const tape = JSON.parse(JSON.stringify(turns))
    const decisions = Array.from({ length: 100 }, (_, i) => {
      const d = tape.find((t) => t.year === i + 1)?.decision
      return d ? [d] : []
    })
    assert.deepEqual(w, replay(create(seed), decisions))
    results.push({
      seed,
      base: summary(base),
      model: summary(w),
      accepted: turns.filter((t) => t.decision).length,
      deviations: turns.filter(
        (t) =>
          t.decision && (t.decision.kind !== t.instinct.kind || t.decision.target !== t.instinct.target),
      ).length,
      changedOwners: w.towns.filter((t) => t.realm !== base.towns[t.id].realm).length,
      turns,
    })
    writeFileSync('docs/oracle.json', JSON.stringify(results, null, 2) + '\n')
  }
} finally {
  await oracle.close()
}

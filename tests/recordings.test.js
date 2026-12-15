import test from 'node:test'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { create, step, choices, validDecision } from '../public/engine.js'

const load = (name) => JSON.parse(readFileSync(new URL(name, import.meta.url)))
const inkling = load('../docs/inkling.json')
test('The recorded Inkling century has three distinct political outcomes at year 100', () => {
  assert.deepEqual(inkling, load('../public/inkling.json'))
  const model = replay(714, inkling)
  const base = replay(714, [])
  assert.equal(inkling.filter((c) => c.decision).length, 14)
  assert.deepEqual(
    model.towns.filter((t) => t.realm !== base.towns[t.id].realm).map((t) => t.name),
    ['Dorin', 'Edra', 'Nera'],
  )
  assert.equal(
    model.towns.reduce((n, t) => n + t.pop, 0),
    103068,
  )
})
function replay(seed, tape) {
  const w = create(seed)
  for (let year = 1; year <= 100; year++) {
    const d = tape.find((c) => c.year === year)?.decision
    if (d) assert(validDecision(choices(w)[0], d))
    step(w, d ? [d] : [])
  }
  return w
}
test('All three local model tapes reproduce their populations and event counts', () => {
  const trials = load('../docs/oracle.json')
  assert.equal(trials.length, 3)
  for (const trial of trials) {
    const w = replay(trial.seed, trial.turns)
    assert.equal(
      w.towns.reduce((n, t) => n + t.pop, 0),
      trial.model.people,
    )
    assert.equal(w.serial, trial.model.events)
  }
})

import '../load-kernel.js'
import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import { advance, batch, choices, create, enablePantheon } from '../public/engine.js'

const runs = Number(process.argv[2] ?? 12)
const years = Number(process.argv[3] ?? 600)
assert(Number.isSafeInteger(runs) && runs > 0)
assert(Number.isSafeInteger(years) && years > 0 && years % 6 === 0)
const arms = {
  vows: { ambitions: false },
  ambitions: { saving: false },
  saving: {},
}

function petitionForks(w, totals) {
  const pleas = w.towns.filter((t) => t.temple.prayer?.kind === 'rain')
  if (!pleas.length) return
  const [turn] = choices(w)
  if (!turn || turn.oracle) return
  const actual = turn.actions[0]
  for (const town of pleas) {
    if (town.temple.prayer.uid !== w.gods[turn.god].uid) continue
    const without = structuredClone(w)
    without.towns[town.id].temple.prayer = null
    const alternative = choices(without)[0].actions[0]
    totals.pleas++
    if (actual.kind !== alternative.kind || actual.target !== alternative.target) totals.changedDeeds++
    if (!!actual.spendVow !== !!alternative.spendVow) totals.changedVowCosts++
  }
}

function run(opening, arm) {
  const snapshot = structuredClone(opening)
  Object.assign(snapshot.rules, arms[arm])
  const w = enablePantheon(snapshot)
  assert.equal(w.pantheon, 128)
  assert.equal(!!w.gods[0].ambition, arm !== 'vows')
  advance(w, 3)
  const start = w.year
  const totals = {
    vows: 0,
    kept: 0,
    completed: 0,
    abandoned: 0,
    unfinishedAtDeath: 0,
    saved: 0,
    interventions: 0,
    topShare: 0,
    samples: 0,
    pleas: 0,
    changedDeeds: 0,
    changedVowCosts: 0,
    sacrifices: 0,
  }
  while (w.year < start + years) {
    petitionForks(w, totals)
    const rows = batch(w, 6, [], 0)
    for (const { events } of rows) {
      for (const e of events) {
        if (e.kind === 'vow') {
          totals.vows++
          if (e.success) totals.kept++
        }
        if (e.type === 'death' && arm !== 'vows') totals.unfinishedAtDeath++
        if (e.type === 'ambition') {
          if (e.kind === 'miracle') totals.completed++
          if (e.kind === 'abandon') totals.abandoned++
          if (e.kind === 'wait') totals.saved++
          if (e.prayer) totals.sacrifices++
        }
        if (e.speech && !e.private && !['wait', 'abandon'].includes(e.kind)) totals.interventions++
      }
    }
    const powers = w.gods.filter((g) => !g.died).map((g) => g.power)
    assert.ok(powers.every((p) => p >= 0 && p <= 7))
    const total = powers.reduce((a, b) => a + b, 0)
    if (total) {
      totals.topShare += Math.max(...powers) / total
      totals.samples++
    }
  }
  assert.equal(w.year, start + years)
  assert.ok(totals.vows && totals.samples)
  if (arm !== 'saving') assert.equal(totals.saved, 0)
  if (arm === 'vows') assert.equal(totals.completed + totals.sacrifices + totals.abandoned, 0)
  return { seed: w.seed, arm, totals }
}

const observations = []
for (let seed = 1; seed <= runs; seed++) {
  const opening = advance(create(seed), 128)
  for (const arm of Object.keys(arms)) observations.push(run(opening, arm))
}
const summary = Object.keys(arms).map((arm) => {
  const rows = observations.filter((r) => r.arm === arm)
  const total = (key) => rows.reduce((n, r) => n + r.totals[key], 0)
  const completed = total('completed')
  const resolved = completed + total('abandoned') + total('unfinishedAtDeath')
  return {
    arm,
    years: runs * years,
    vowsKept: total('kept'),
    vows: total('vows'),
    completed,
    resolved,
    saved: total('saved'),
    meanTopShare: total('topShare') / total('samples'),
    interventionsPerCentury: (100 * total('interventions')) / (runs * years),
    pleas: total('pleas'),
    changedDeeds: total('changedDeeds'),
    changedVowCosts: total('changedVowCosts'),
    sacrifices: total('sacrifices'),
  }
})
console.log(JSON.stringify(summary, null, 2))
if (process.argv[4])
  writeFileSync(process.argv[4], JSON.stringify({ runs, years, summary, observations }, null, 2) + '\n')

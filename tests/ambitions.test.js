import '../load-kernel.js'
import assert from 'node:assert/strict'
import test from 'node:test'
import {
  advance,
  choices,
  cleanDecision,
  create,
  enablePantheon,
  recovery,
  replay,
  step,
} from '../public/engine.js'
import { record, templeYear } from '../research/rules.js'

function council(power, progress) {
  const w = enablePantheon(create(714))
  w.year = 5
  const g = w.gods[0]
  g.power = power
  g.ambition.progress = progress
  return w
}

function decision(turn, kind) {
  const deed = turn.actions.find((a) => a.kind === kind)
  assert.ok(deed, kind)
  const proposal = cleanDecision(turn, { god: turn.god, ...deed, speech: 'Remember this winter.' })
  assert.ok(proposal)
  return [proposal]
}

test('Vow verdicts advance or reverse a sanctuary without rewriting its founding date', () => {
  const w = council(5, 0)
  const goal = structuredClone(w.gods[0].ambition)
  for (const success of [true, false]) {
    const g = w.gods[0]
    Object.assign(g.plan, { kind: 'harvest', progress: 2, target: success ? 2 : 4, until: w.year + 1 })
    step(w)
    const mark = w.gods[0].milestones.at(-1)
    assert.equal(mark.kind, success ? 'milestone' : 'setback')
    const change = w.events.find((e) => e.id === mark.id)
    const verdict = w.events.find((e) => e.id === change.cause)
    assert.equal(verdict.kind, 'vow')
    assert.equal(verdict.success, success)
    assert.deepEqual(w.gods[0].ambition, { ...goal, progress: success ? 1 : 0 })
  }
})

test('Only a funded miracle can finish the sanctuary, even on replay', () => {
  const w = council(5, 2)
  const start = structuredClone(w)
  const [turn] = choices(w)
  assert.equal(turn.god, 0)
  assert.ok(!turn.actions.some((a) => a.kind === 'miracle'))
  assert.equal(
    cleanDecision(turn, { kind: 'miracle', target: w.gods[0].ambition.site, god: 0, speech: 'At once.' }),
    null,
  )
  assert.equal(turn.actions.filter((a) => a.kind === 'wait').length, 1)
  const tape = [decision(turn, 'wait')]
  step(w, tape[0])
  assert.equal(w.gods[0].power, 7)
  assert.equal(w.gods[0].milestones.at(-1).kind, 'wait')
  while (w.year < 60 && choices(w)[0]?.god !== 0) {
    step(w)
    tape.push([])
  }
  const [next] = choices(w)
  assert.equal(next.god, 0)
  const miracle = next.actions.find((a) => a.kind === 'miracle')
  assert.equal(miracle.cost, 7)
  assert.equal(miracle.target, w.gods[0].ambition.site)
  const gain = recovery(w, w.gods[0])
  const spend = decision(next, 'miracle')
  tape.push(spend)
  step(w, spend)
  assert.equal(w.gods[0].power, gain)
  assert.equal(w.towns[miracle.target].ward, 23)
  assert.equal(w.gods[0].milestones.at(-1).kind, 'miracle')
  assert.equal(w.gods[0].ambition.progress, 0)
  assert.notEqual(w.gods[0].ambition.site, miracle.target)
  assert.deepEqual(replay(start, JSON.parse(JSON.stringify(tape))), w)
})

test('A sanctuary answers a matching rain petition without spending a third vow', () => {
  const w = council(7, 2)
  const god = w.gods[0]
  const town = w.towns[god.ambition.site]
  const request = record(w, town, 'prayer', 'Dry wells', 'We need rain.')
  town.temple.prayer = {
    ...request,
    uid: god.uid,
    god: god.id,
    kind: 'rain',
    speaker: 'Farmers',
    until: 12,
  }
  const [turn] = choices(w)
  step(w, decision(turn, 'miracle'))
  const prayer = w.events.find((e) => e.kind === 'answer' && e.cause === request.id)
  assert.equal(prayer.act, w.gods[0].milestones.at(-1).id)
  assert.equal(w.gods[0].ambition.progress, 0)
  assert.equal(w.towns[town.id].temple.prayer, null)
})

test('Changing priorities forfeits progress and names the next town', () => {
  const w = council(3, 1)
  assert.ok(!choices(w)[0].actions.some((a) => a.kind === 'abandon'))
  w.year = 77
  w.oracle.next = 300
  const [turn] = choices(w)
  const oldSite = w.gods[turn.god].ambition.site
  const deed = turn.actions.find((a) => a.kind === 'abandon')
  assert.equal(deed.cost, 1)
  step(w, decision(turn, 'abandon'))
  const g = w.gods[turn.god]
  assert.equal(g.ambition.since, w.year)
  assert.notEqual(g.ambition.site, oldSite)
  assert.equal(g.ambition.progress, 0)
  assert.match(g.milestones.at(-1).text, new RegExp(w.towns[g.ambition.site].name))
})

test('A mortal plea can spend a vow without giving the model control over the cost', () => {
  const w = council(5, 1)
  w.year = 12
  for (const t of w.towns) {
    t.tech = 5
    t.might = 1
  }
  const town = w.towns[0]
  town.stress = 2
  town.disaster = record(w, town, 'drought', 'Dry wells', 'The river fell.')
  templeYear(w)
  const prayer = town.temple.prayer
  assert.equal(prayer.kind, 'rain')
  const g = w.gods[prayer.god]
  g.ambition.progress = 1
  w.year = 17
  w.oracle.next = 300
  w.oracle.last = (g.id + w.gods.length - 1) % w.gods.length
  const [turn] = choices(w)
  const rain = turn.actions.find((a) => a.kind === 'rain')
  assert.equal(rain.target, town.id)
  assert.equal(rain.spendVow, true)
  step(w, [{ ...rain, god: g.id, spendVow: false, cost: 0, speech: 'The wells will fill.' }])
  const answer = w.events.find((e) => e.kind === 'answer' && e.cause === prayer.id)
  const loss = w.events.find((e) => e.type === 'ambition' && e.cause === answer.act)
  assert.equal(loss.kind, 'setback')
  assert.equal(w.gods[g.id].ambition.progress, 0)
  assert.ok(w.towns[town.id].ward > 0)
})

test('New generations keep bounded records and finish the same way after restore', () => {
  const start = enablePantheon(advance(create(714), 128))
  const split = advance(structuredClone(start), 240)
  const ending = advance(JSON.parse(JSON.stringify(split)), 360)
  assert.deepEqual(ending, advance(start, 600))
  for (const g of ending.gods) {
    assert.ok(g.power >= 0 && g.power <= 7)
    assert.ok(g.milestones.length <= 6)
    assert.ok(g.ambition.progress >= 0 && g.ambition.progress <= g.ambition.target)
  }
})

test('Saving changes the ranked choice without reserving a second turn', () => {
  const w = council(5, 2)
  const [turn] = choices(w)
  assert.equal(turn.actions[0].kind, 'wait')
  assert.equal(turn.actions[0].cost, 0)
  w.rules.saving = false
  const [ordinary] = choices(w)
  assert.equal(ordinary.god, turn.god)
  assert.notEqual(ordinary.actions[0].kind, 'wait')
  const control = enablePantheon(create(714, { ambitions: false }))
  advance(control, 180)
  assert.ok(control.gods.every((g) => !g.ambition))
  assert.ok(!control.events.some((e) => e.type === 'ambition'))
})

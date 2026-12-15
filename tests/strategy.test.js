import '../load-kernel.js'
import assert from 'node:assert/strict'
import test from 'node:test'
import { create, step, choices, upgrade } from '../public/engine.js'
import { strategyPrompt } from '../research/rules.js'

function next(w, god) {
  const deadline = w.year + w.gods.length * w.rules.interval
  while (choices(w)[0]?.god !== god) {
    assert(w.year < deadline)
    const [turn] = choices(w)
    step(
      w,
      turn
        ? [{ god: turn.god, ...turn.actions.find((a) => a.kind === 'wait'), speech: 'I shall listen.' }]
        : [],
    )
  }
  return choices(w)[0]
}

function decide(w, god, kind) {
  const turn = next(w, god)
  const action = turn.actions.find((a) => a.kind === kind)
  assert(action, 'missing ' + kind + ' in ' + turn.actions.map((a) => a.kind).join(', '))
  const before = w.gods[god].power
  const proposal = { ...action, god, speech: 'Hear the petition.' }
  step(w, [proposal])
  assert.equal(w.gods[god].memory.at(-1).kind, kind)
  assert.equal(w.gods[god].power, Math.min(7, before + 3 - action.cost))
  return action
}

function start(seed = 714) {
  const w = create(seed)
  upgrade(w)
  return w
}

test('A counteroffer can redirect a negotiated granary, but cannot trigger indefinite negotiations', () => {
  const w = start(57)
  const { peer } = decide(w, 0, 'offer')
  const offer = w.pacts[0]
  assert.equal(offer.status, 'offered')
  const offeredYear = offer.year,
    originalSite = offer.site
  const counter = decide(w, peer, 'counter')
  assert.notEqual(counter.target, originalSite)
  assert.equal(w.pacts[0].site, counter.target)
  assert.equal(w.pacts[0].to, 0)
  assert.equal(w.events.find((e) => e.kind === 'counter').causeYear, offeredYear)
  const menu = next(w, 0)
  assert(!menu.actions.some((a) => a.kind === 'counter'))
  decide(w, 0, 'accept')
  assert.equal(w.pacts[0].status, 'sworn')
  assert(w.pacts[0].grain > 0)
  assert(w.gods[0].relations[peer] > 0)
  const t = w.towns[counter.target]
  const before = w.pacts[0].grain
  t.stress = 3
  step(w)
  assert(w.pacts[0].grain < before)
  assert(w.events.some((e) => e.kind === 'relief' && e.cause === w.pacts[0].id))
})

test('Refusal leaves no shared reserve and worsens relations', () => {
  const w = start()
  const { peer } = decide(w, 0, 'offer')
  decide(w, peer, 'refuse')
  assert.equal(w.pacts.length, 0)
  assert.equal(w.gods[0].relations[peer], -1)
  assert.equal(w.gods[peer].relations[0], -1)
})

test('A false attribution can be challenged once, with an archival link and changed worship', () => {
  const w = create(714)
  while (w.year < 132) step(w)
  upgrade(w)
  const t = w.towns.find((t) => t.claim?.god === 0 && t.claim.credit !== 'Eira' && t.claim.year >= 60)
  assert(t)
  const turn = next(w, 0)
  const action = turn.actions.find((a) => a.kind === 'claim')
  assert(action)
  const town = w.towns[action.target]
  const cause = town.claim.id
  const previous = town.beliefs.Eira ?? 0
  decide(w, 0, 'claim')
  assert.equal(town.claim.credit, 'Eira')
  assert((town.beliefs.Eira ?? 0) > previous)
  assert(w.events.some((e) => e.type === 'dispute' && e.cause === cause))
  assert(!next(w, 0).actions.some((a) => a.kind === 'claim' && a.target === town.id))
})

test('Long plans survive save and restore, spend only available power, and settle on their deadlines', () => {
  const w = start()
  const deadlines = w.gods.map((g) => g.plan.until)
  let saved = structuredClone(w)
  for (let year = 1; year <= 240; year++) {
    for (const turn of choices(w)) {
      assert(turn.actions.every((a) => a.cost <= w.gods[turn.god].power))
      assert(strategyPrompt(w, w.gods[turn.god]).length <= 450)
    }
    step(w)
    step(saved)
    if (year % 16 === 0) saved = JSON.parse(JSON.stringify(saved))
    for (const g of w.gods) {
      if (year === deadlines[g.id]) {
        assert(w.events.some((e) => e.year === year && e.kind === 'vow' && e.god === g.id))
        assert.equal(g.plan.since, year)
      }
      assert(g.vows.length <= 5)
    }
  }
  assert.deepEqual(saved, w)
})

test('A silent council generates no vows or interventions', () => {
  const w = upgrade(create(714, { interval: 0 }))
  for (let i = 0; i < 60; i++) {
    step(w)
    assert(!w.events.some((e) => ['divine', 'pact', 'dispute'].includes(e.type)))
  }
})

test('Breaking a sworn pact destroys its reserve, charges the traitor and links both events', () => {
  const w = start()
  const { peer } = decide(w, 0, 'offer')
  decide(w, peer, 'accept')
  const pact = w.pacts[0]
  const turn = next(w, peer)
  const t = w.towns[pact.site]
  // Simulate a change of loyalties and a conquest without relying on a particular invasion date.
  w.gods[peer].favorite = (t.realm + 1) % 7
  pact.realm = w.gods[peer].favorite
  t.stress = 0
  const order = choices(w)[0].actions.find((a) => a.kind === 'curse' && a.target === t.id)
  assert(order)
  const before = w.gods[peer].power
  const previous = w.gods[peer].relations[0]
  step(w, [{ god: turn.god, ...order, speech: 'The granary is forfeit.' }])
  const breach = w.events.find((e) => e.kind === 'breach')
  assert.equal(breach.oath, pact.id)
  assert.equal(breach.cause, t.omen.id)
  assert.equal(w.pacts.length, 0)
  assert(w.gods[peer].relations[0] < previous)
  assert.equal(w.gods[peer].power, before - order.cost + 3 - 1)
})

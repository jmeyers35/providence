import '../load-kernel.js'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  create,
  advance,
  awaken,
  enableDiplomacy,
  choices,
  cleanDecision,
  step,
  replay,
  batch,
} from '../public/engine.js'
import { consult } from '../research/rules.js'
import { inkling } from '../inference.js'

function council() {
  return advance(enableDiplomacy(advance(create(714), 128)), 39)
}

function decide(w, kind, speech) {
  const [turn] = choices(w)
  const action = turn.actions.find((a) => a.kind === kind)
  assert.ok(action, kind + ' missing in year ' + (w.year + 1))
  const decision = cleanDecision(turn, { god: turn.god, ...action, speech })
  assert.ok(decision)
  step(w, [decision])
  return [decision]
}

const appeal = 'Will you send rain before the next harvest?'
const answer = 'I give you my word.'

test('Only the correspondents know the terms and trust governs the answer', async () => {
  const w = council()
  const [sender] = choices(w)
  const offer = sender.actions[0]
  assert.equal(offer.kind, 'whisper')
  assert.equal(offer.rival, 'Vael')
  const rival = w.gods.find((g) => g.name === offer.rival)
  for (const id of [sender.god, offer.peer]) assert.ok(rival.followers > w.gods[id].followers)
  decide(w, 'whisper', appeal)
  const proposal = w.events.find((e) => e.pact === 'proposed')
  assert.equal(proposal.private, true)
  assert.deepEqual(
    w.gods.filter((g) => g.letters.some((l) => l.id === proposal.id)).map((g) => g.name),
    ['Eira', 'Ione'],
  )
  const outsider = structuredClone(w)
  outsider.events = [proposal]
  outsider.rules.interval = 1
  outsider.oracle.last = 0
  const [other] = choices(outsider)
  assert.equal(other.god, rival.id)
  for (const prompt of [other.prompt, consult(outsider).prompt]) {
    assert.ok(!prompt.includes(appeal))
    assert.ok(!prompt.includes(proposal.title))
    assert.ok(!prompt.includes('Ione whisper'))
  }
  advance(w, 11)
  const [turn] = choices(w)
  assert.ok(turn.prompt.includes(appeal))
  assert.equal(turn.actions[0].kind, 'promise')
  const forged = { god: turn.god, kind: 'promise', target: offer.target + 1, speech: answer }
  assert.equal(cleanDecision(turn, forged), null)
  let sent = false
  const provider = inkling({ PROV_LLM: 'inkling', PROV_TINKER_KEY: 'mock' }, async (_, request) => {
    sent = true
    assert.ok(request.body.includes(appeal))
    return Response.json({
      choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(forged) } }],
    })
  })
  await provider(turn)
  assert.ok(sent, 'The reply menu must fit the model request budget')
  w.gods[turn.god].relations[sender.god] = -3
  assert.equal(choices(w)[0].actions[0].kind, 'decline')
  decide(w, 'decline', answer)
  const refusal = w.events.find((e) => e.pact === 'refused')
  assert.equal(refusal.cause, proposal.id)
  assert.equal(refusal.private, true)
  advance(w, 24)
  assert.ok(!w.events.some((e) => e.cause === refusal.id))
})

for (const [kind, verdict] of [
  ['rain', 'kept'],
  ['anoint', 'broken'],
  ['wait', 'broken'],
]) {
  test('Recorded ' + kind + ' leaves a ' + verdict + ' promise even after restoring the archive', () => {
    const initial = council()
    const w = structuredClone(initial)
    const tape = []
    const skip = (n) => {
      advance(w, n)
      tape.push(...Array(n).fill([]))
    }
    tape.push(decide(w, 'whisper', appeal))
    skip(11)
    tape.push(decide(w, 'promise', answer))
    const promise = w.events.find((e) => e.pact === 'promised')
    assert.equal(w.events.find((e) => e.id === promise.cause).pact, 'proposed')
    const checkpoint = JSON.parse(JSON.stringify(w))
    skip(23)
    const [turn] = choices(w)
    assert.match(turn.prompt, /promised Ione rain at Rill/)
    assert.equal(turn.actions.find((a) => a.kind === 'rain').cost, 0)
    const trust = () => w.gods[promise.peer].relations[promise.god]
    const before = trust()
    tape.push(decide(w, kind, 'Let the town remember my choice.'))
    const outcome = w.events.find((e) => e.cause === promise.id)
    assert.equal(outcome.pact, verdict)
    assert.equal(outcome.rival, 'Vael')
    assert.equal(outcome.private, true)
    assert.equal(outcome.site, promise.site)
    assert.ok(verdict === 'kept' ? trust() > before : trust() < before)
    if (kind === 'wait') assert.equal(outcome.actionId, undefined)
    else {
      const act = w.events.find((e) => e.id === outcome.actionId)
      assert.equal(act.kind, kind)
      assert.equal(act.year, outcome.year)
      assert.ok(!act.text.includes('Ione'))
    }
    assert.deepEqual(replay(checkpoint, tape.slice(-24)), w)
    skip(36)
    assert.deepEqual(replay(initial, JSON.parse(JSON.stringify(tape))), w)
    assert.equal(w.events.filter((e) => e.cause === promise.id).length, 1)
  })
}

test('A convincing reply without a formal promise creates no obligation', () => {
  const w = advance(council(), 12)
  decide(w, 'whisper', 'I promise rain at Rill on my next turn.')
  const reply = w.events.find((e) => e.year === 180 && e.type === 'letter')
  assert.equal(reply.pact, undefined)
  advance(w, 23)
  assert.ok(!choices(w)[0].actions.some((a) => a.kind === 'rain' && a.cost === 0))
  decide(w, 'wait', 'I will wait.')
  assert.ok(!w.events.some((e) => e.cause === reply.id))
})

test('A successor cannot inherit a private bargain', () => {
  const w = advance(council(), 36)
  const promise = w.events.find((e) => e.pact === 'promised')
  w.gods[promise.peer].uid = 999
  assert.ok(!choices(w)[0].actions.some((a) => a.kind === 'rain' && a.cost === 0))
  step(w)
  assert.ok(!w.events.some((e) => e.cause === promise.id))
})

test('Autonomous councils form coalitions with bounded mail and no new turns', () => {
  const base = awaken(advance(create(714), 128))
  const modern = enableDiplomacy(structuredClone(base))
  const legacy = batch(base, 600, [], 0).flatMap((r) => r.events)
  assert.ok(!legacy.some((e) => e.type === 'letter' && e.pact))
  const rows = batch(modern, 600, [], 32)
  const deals = rows.flatMap((r) => r.events).filter((e) => e.type === 'letter' && e.pact)
  for (const status of ['proposed', 'promised', 'kept', 'broken'])
    assert.ok(deals.some((e) => e.rival && e.pact === status))
  for (const { year, events, snapshot } of rows) {
    assert.ok(events.filter((e) => e.speech).length <= 1, 'one decision per year ' + year)
    for (const god of snapshot?.gods ?? [])
      assert.ok(god.letters.length <= 6 && god.recollections.length <= 8)
  }
})

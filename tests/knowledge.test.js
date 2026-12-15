import '../load-kernel.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { advance, choices, create, enablePantheon, replay, step } from '../public/engine.js'
import { consult, interpret, record, voiceAct, voiceBids } from '../research/rules.js'

function scene() {
  const w = enablePantheon(create(714))
  w.year = 1
  return w
}

function council(w, god) {
  const view = structuredClone(w)
  view.rules.interval = 1
  view.oracle.last = (god + view.gods.length - 1) % view.gods.length
  const [choice] = choices(view)
  assert.equal(choice.god, god)
  return choice
}

test('A false attribution can be contested, corrected or sealed without changing the original record', () => {
  const w = scene()
  const giver = w.gods[0]
  for (const town of w.towns) {
    town.priest.faith = 'Vael'
    town.priest.authority = 90
    const act = record(w, town, 'divine', 'Rain at ' + town.name, 'The crops recovered.', null, {
      god: giver.id,
    })
    town.omen = { ...act, god: giver.id, kind: 'rain' }
    interpret(w, town, giver, act)
    if (town.claim.credit === 'Vael') break
  }
  const t = w.towns.find((t) => t.claim?.credit === 'Vael')
  assert.ok(t)
  const original = structuredClone(w.events.find((e) => e.id === t.claim.id))
  assert.equal(original.god, giver.id)
  assert.equal(original.credit, 'Vael')
  const { prompt } = council(w, 2)
  assert.match(prompt, /Attribution: .* credits Vael/)
  assert.match(prompt, /Observed:/)
  assert.match(prompt, /Rumor:/)
  assert.match(prompt, /Hidden:/)
  advance(w, 2)
  const challenge = w.towns[t.id].evidence
  assert.equal(challenge.status, 'contested')
  assert.equal(w.events.find((e) => e.id === challenge.id).cause, original.id)
  step(w)
  for (const policy of ['Witness', 'Covenant']) {
    const branch = structuredClone(w)
    const town = branch.towns[t.id]
    town.priest.faith = 'Vael'
    town.priest.authority = 95
    branch.faiths.Vael.doctrine = policy
    branch.realms[town.realm].government = 'Theocracy'
    step(branch)
    const end = branch.towns[t.id]
    assert.equal(end.evidence.status, policy === 'Witness' ? 'accepted' : 'suppressed')
    assert.equal(end.claim.credit, policy === 'Witness' ? giver.name : 'Vael')
    assert.equal(branch.events.find((e) => e.id === end.evidence.id).cause, challenge.id)
    assert.deepEqual(
      branch.events.find((e) => e.id === original.id),
      original,
    )
  }
})

test('A thief sees the public attribution, while the original seal identifies the actual author', () => {
  const w = scene()
  const [author, patron, thief] = w.gods
  const town = w.towns[0]
  town.priest.faith = 'Ione'
  const act = record(w, town, 'divine', 'Rain', 'Grain survived.', null, {
    god: author.id,
    credit: patron.name,
  })
  town.claim = { ...act, god: author.id, credit: patron.name }
  const bids = []
  voiceBids(w, thief, bids)
  const theft = bids.find((a) => a.kind === 'usurp')
  assert.equal(theft.peer, patron.id)
  voiceAct(w, thief, town, theft, 'I sent that rain.', 'model')
  assert.equal(w.towns[0].claim.credit, thief.name)
  advance(w, 4)
  assert.equal(w.towns[0].claim.credit, author.name)
  assert.equal(w.towns[0].claim.original, thief.name)
  assert.equal(w.events.find((e) => e.id === act.id).credit, patron.name)
})

test('A disguise hides the culprit until mortals publish the well records', () => {
  const w = scene()
  const [liar, victim, observer] = w.gods
  const t = w.towns[0]
  t.priest.faith = 'Ione'
  t.disaster = record(w, t, 'drought', 'Wells failed', 'The spring ran dry.')
  t.stress = 3
  const confession = 'I dried those wells in secret.'
  const ref = voiceAct(w, liar, t, { kind: 'mask', peer: victim.id }, confession, 'model')
  const snapshot = structuredClone(w)
  const rumor = council(w, observer.id)
  assert.ok(rumor.prompt.includes('Rumor: Vael blamed for drought'))
  for (const view of [rumor, council(w, victim.id), consult(w)]) {
    assert.ok(!JSON.stringify(view).includes(confession))
    assert.doesNotMatch(view.prompt, /Eira (spoke in my name|borrows the voice|mask at)/)
  }
  const before = w.gods[liar.id].relations[victim.id]
  advance(w, 3)
  assert.equal(w.gods[liar.id].relations[victim.id], before)
  const share = w.towns[0].beliefs.Vael ?? 0
  step(w)
  const evidence = w.towns[0].evidence
  assert.equal(evidence.status, 'accepted')
  assert.match(evidence.title, /unmasks Eira/)
  const source = w.events.find((e) => e.id === evidence.id)
  assert.equal(w.events.find((e) => e.id === source.cause).cause, ref.id)
  assert.ok(w.towns[0].beliefs.Vael > share)
  assert.equal(w.gods[liar.id].relations[victim.id], before - 2)
  assert.ok(council(w, observer.id).prompt.includes(evidence.title))
  assert.deepEqual(replay(snapshot, [[], [], [], []]), w)
})

test('Private mail never enters a third god’s reports or an Oracle consultation', () => {
  const w = scene()
  const message = 'Only the river knows my plan.'
  const [sender, recipient, outsider] = w.gods
  voiceAct(w, sender, w.towns[0], { kind: 'whisper', peer: recipient.id }, message, 'model')
  const letter = w.events.at(-1)
  assert.ok(council(w, recipient.id).prompt.includes(message))
  for (const context of [council(w, outsider.id), consult(w)]) {
    assert.ok(!JSON.stringify(context).includes(message))
    assert.ok(!context.prompt.includes(letter.title))
  }
})

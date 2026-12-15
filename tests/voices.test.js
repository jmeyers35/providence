import '../load-kernel.js'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { create, step, choices, awaken } from '../public/engine.js'
import { hear, voiceAct, voiceBids, voicesYear, voicePrompt, voiceLine } from '../research/rules.js'

function scene() {
  const w = awaken(create(57))
  w.year = 5
  return w
}
function act(w, g, a, text) {
  const t = w.towns[a.target]
  const ref = voiceAct(w, g, t, a, text, 'model')
  hear(w, g, t, a, ref)
  return ref
}
function bid(w, g, kind) {
  const bids = []
  voiceBids(w, g, bids)
  return bids.find((b) => b.kind === kind)
}

test('A god receives a private appeal on its own turn and answers with causal history', () => {
  const w = scene()
  const c = choices(w)[0]
  const letter = c.actions.find((a) => a.kind === 'whisper')
  const appeal = 'Please remember the winter of empty granaries.'
  step(w, [{ god: c.god, ...letter, speech: appeal }])
  const sender = w.gods[c.god],
    receiver = w.gods[letter.peer]
  const first = receiver.letters[0]
  assert.equal(first.text, appeal)
  assert.ok(w.gods.some((d) => !d.letters.length))
  for (let i = 0; i < 50; i++) {
    const turn = choices(w)[0]
    if (turn?.god === receiver.id) {
      assert.ok(turn.prompt.includes(appeal))
      const reply = turn.actions.find((a) => a.kind === 'whisper')
      assert.equal(reply.peer, c.god)
      const text = 'Your people have not gone unheard.'
      step(w, [{ god: turn.god, ...reply, speech: text }])
      assert.equal(sender.letters.at(-1).text, text)
      assert.equal(w.events.find((e) => e.id === sender.letters.at(-1).id).cause, first.id)
      assert.ok(sender.relations[receiver.id] > 0)
      return
    }
    step(w)
  }
  assert.fail('The recipient got no turn')
})

test('A grave warning changes which towns the receiver would help and cannot bind a replacement god', () => {
  const w = scene(),
    [a, b] = w.gods
  a.temper = 'Jealous'
  const offer = { kind: 'whisper', target: 2, peer: b.id }
  act(w, a, offer, voiceLine(w, a, w.towns[2], offer))
  assert.ok(a.relations[b.id] < 0)
  const bids = [{ kind: 'curse', target: 2, score: 1 }]
  voiceBids(w, b, bids)
  assert.ok(bids[0].score > 1)
  a.uid = 999
  const after = [{ kind: 'curse', target: 2, score: 1 }]
  voiceBids(w, b, after)
  assert.equal(after[0].score, 1)
})

test('A mortal chosen in public raises the legitimacy of the court and their death can embitter a deity', () => {
  const w = scene(),
    g = w.gods[0]
  const choice = bid(w, g, 'anoint')
  const t = w.towns[choice.target],
    r = w.realms[t.realm],
    p = w.people[r.leader]
  const before = r.legitimacy
  const ref = act(w, g, choice, 'Wear this crown upon your brow.')
  assert.ok(r.legitimacy > before && p.reputation > 0)
  assert.equal(g.chosen.person, p.id)
  p.died = ++w.year
  r.leader = null
  voicesYear(w)
  assert.equal(g.chosen, null)
  assert.equal(g.temper, 'Jealous')
  assert.ok(voicePrompt(w, g).includes(p.name))
  assert.equal(w.events.find((e) => e.id === g.grief.id).cause, ref.id)
})

test('A chosen prophet retains the seal only for their tenure', () => {
  const w = scene(),
    g = w.gods[0],
    t = w.towns[8]
  t.priest.office = 'Prophet'
  t.priest.faith = g.name
  const a = bid(w, g, 'anoint')
  assert.equal(a.target, t.id)
  const prior = t.priest.authority
  act(w, g, a, 'Carry my voice to the people.')
  assert.ok(t.priest.authority > prior)
  assert.equal(g.chosen.name, t.priest.name)
  t.priest.since = ++w.year
  voicesYear(w)
  assert.equal(g.chosen, null)
  assert.equal(g.grief, null)
  assert.equal(w.events.at(-1).kind, 'departure')
})

test('Stealing a sign converts households, invites exposure and leaves the actual patron on record', () => {
  const outcomes = new Set()
  for (let seed = 1; seed <= 32; seed++) {
    const w = scene()
    w.seed = seed
    const [a, b] = w.gods,
      t = w.towns[1]
    t.claim = { id: 1, year: 4, god: b.id, credit: b.name, disputed: false }
    w.serial = 1
    const a1 = bid(w, a, 'usurp')
    assert.equal(a1.target, t.id)
    const fake = act(w, a, a1, 'It was I who made the rain.')
    assert.equal(t.claim.god, b.id)
    assert.equal(t.claim.credit, a.name)
    assert.ok(t.beliefs[a.name] > 0)
    assert.ok(b.relations[a.id] < 0)
    assert.ok(voicePrompt(w, b).includes('stole'))
    w.year += 4
    voicesYear(w)
    outcomes.add(t.claim.credit)
    if (t.claim.credit === b.name) {
      assert.equal(w.events.find((e) => e.kind === 'exposed').cause, fake.id)
      assert.equal(a.power, 3)
    }
  }
  assert.equal(outcomes.size, 2)
})

test('Retired or missing patrons cannot have their signs stolen', () => {
  const w = scene(),
    a = w.gods[0],
    b = w.gods[1]
  const t = w.towns[0]
  t.claim = { year: 2, god: null, credit: b.name, godName: b.name }
  assert.equal(bid(w, a, 'usurp'), undefined)
  t.claim.god = b.id
  b.died = 3
  assert.equal(bid(w, a, 'usurp'), undefined)
  b.died = null
  b.born = 4
  assert.equal(bid(w, a, 'usurp'), undefined)
})

test('Private messages, fraud and grief survive replay through generations of gods', () => {
  const w = awaken(create(1))
  let replica = structuredClone(w)
  const counts = new Set(),
    ids = new Map()
  for (let i = 0; i < 600; i++) {
    step(w)
    step(replica)
    for (const e of w.events.filter((e) => e.year === w.year)) {
      ids.set(e.id, e.year)
      if (!['letter', 'bond', 'deceit'].includes(e.type)) continue
      if (e.cause) assert.equal(ids.get(e.cause), e.causeYear)
      counts.add(e.type)
    }
    for (const g of w.gods.filter((d) => !d.died)) {
      assert.ok(g.letters.length <= 6 && g.recollections.length <= 8)
      for (const r of [...g.letters, ...g.recollections]) assert.equal(ids.get(r.id), r.year)
      if (g.chosen && !g.chosen.office) assert.equal(w.people[g.chosen.person].died, null)
    }
    if (i % 24 === 0) {
      assert.deepEqual(replica, w)
      replica = JSON.parse(JSON.stringify(replica))
    }
  }
  assert.deepEqual(counts, new Set(['letter', 'bond', 'deceit']))
  assert.deepEqual(replica, w)
})

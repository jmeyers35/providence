import '../load-kernel.js'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Archive } from '../archive.js'
import { database } from '../database.js'
import { inkling } from '../inference.js'
import {
  create,
  step,
  awaken,
  validDecision,
  choices,
  industrialize,
  upgrade,
  cleanBirth,
  recovery,
} from '../public/engine.js'
import { divineYear, consult, birth, signatureBid, gift } from '../research/rules.js'
import { studyArchive } from '../research/study.js'
import { readLedger } from '../public/accounts.js'
const tape = JSON.parse(readFileSync(new URL('../research/oracle-tape.json', import.meta.url)))
function proposal(c) {
  return {
    god: -1,
    kind: 'birth',
    target: c.actions.at(-1).target,
    ...Object.fromEntries(Object.entries(c.oracle).map(([k, v]) => [k, v.at(-1)])),
    portrait: 'She brings the promise of an honest spring.',
  }
}
test('Oracle selects bounded traits and birthplace. Foreign powers, injection and duplicate domains stay out', async () => {
  const w = awaken(create(1))
  const c = consult(w)
  const d = proposal(c)
  assert.ok(validDecision(c, d))
  for (const patch of [
    { target: 999 },
    { god: 0 },
    { kind: 'curse' },
    { domain: 'Harvest' },
    { name: '<script>' },
    { temper: 'Malicious' },
    { drive: 'Free silver' },
  ])
    assert.equal(validDecision(c, { ...d, ...patch }), false)
  assert.equal(cleanBirth({ ...d, portrait: '<script>', power: 70 }).portrait, '')
  const decide = inkling({ PROV_LLM: 'inkling', PROV_TINKER_KEY: 'mock' }, async (_, opts) => {
    assert.match(JSON.parse(opts.body).messages[0].content, /Oracle/)
    return Response.json({
      choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(d) } }],
    })
  })
  const g = birth(w, c, await decide(c))
  assert.equal(g.name, d.name)
  assert.equal(g.temper, d.temper)
  assert.equal(g.power, 5)
  assert.equal(g.source, 'model')
  assert.ok(w.towns[d.target].beliefs[g.name] > 0)
  assert(!consult(w).oracle.domain.includes(g.domain))
})

test('A market-era world restarts across two Oracle births without rewriting a year or charging replay', async (t) => {
  const db = database(':memory:')
  t.after(() => db.close())
  const first = new Archive({ ...db, rules: {} }, 1000, null, 0)
  const prior = create(714)
  while (prior.year < 128) step(prior)
  upgrade(prior)
  db.sql('UPDATE snapshots SET state=? WHERE year=128', JSON.stringify(prior))
  while (prior.year < 159) {
    step(prior)
    if (prior.year === 149) {
      industrialize(prior)
      db.sql('INSERT INTO snapshots VALUES(?,?)', 149, JSON.stringify(prior))
    }
    first.record(prior, [])
  }
  db.sql('UPDATE head SET state=?,year=159', JSON.stringify(prior))
  let calls = 0
  const live = new Archive(
    db,
    1000,
    async (c) => {
      calls++
      return c.oracle ? proposal(c) : null
    },
    0,
  )
  for (let i = 1; i <= 78; i++) await live.advance(i * 1000)
  const budget = db.sql('SELECT * FROM budget')
  const state = JSON.parse(db.sql('SELECT state FROM head')[0].state)
  assert.equal(state.oracle.births, 2)
  assert.equal(state.gods[3].source, 'model')
  const n = calls
  const a = new Archive(
    db,
    1000,
    () => {
      calls++
    },
    10000,
  )
  assert.deepEqual(JSON.parse(a.replay(237)), state)
  assert.equal(JSON.parse(a.replay(158)).oracle, undefined)
  const packet = await a.read(new Request('http://local/api/ledger?start=110')).json()
  for (const r of readLedger(packet)) {
    const actual = JSON.parse(a.replay(r.year))
    assert.deepEqual(
      r.events,
      actual.events.filter((e) => e.year === r.year),
    )
    assert.deepEqual(r.shipments, actual.economy?.shipments ?? [])
  }
  assert.equal(calls, n)
  assert.deepEqual(db.sql('SELECT * FROM budget'), budget)
})

test('Faith sustains power and life. Death ends promises, leaves a religion and bars future turns', () => {
  const w = awaken(create(19))
  const g = w.gods[1]
  g.followers = 0
  assert.equal(recovery(w, g), 2)
  g.followers = 10000
  assert.equal(recovery(w, g), 4)
  w.year = 370
  g.vitality = 0.1
  w.pacts = [{ from: 1, to: 0, site: 2, grain: 350, status: 'sworn', until: 450 }]
  const f = w.towns[2].food
  divineYear(w)
  assert.equal(w.pacts.length, 0)
  assert.equal(w.towns[2].food, f + 350)
  assert.equal(g.died, 370)
  assert.ok(w.faiths[g.name])
  for (let i = 0; i < 160; i++) {
    assert.notEqual(choices(w)[0]?.god, 1)
    step(w)
  }
  assert.equal(g.power, 0)
})
test('Each domain changes its signature target and every surviving patron is distinct', () => {
  const w = awaken(create(41))
  for (let i = 0; i < 3; i++) birth(w, consult(w))
  assert.equal(new Set(w.gods.map((g) => g.domain)).size, 6)
  for (const g of w.gods) {
    const t = w.towns[g.id]
    t.identity = 55
    t.scar = 2
    t.plague = 2
    t.soil = 0.6
    const bids = []
    signatureBid(w, g, bids)
    const action = bids.find((b) => b.target === t.id)
    assert.equal(action.cost, 4)
    const food = t.food
    gift(w, g, t, action, 'I hear you.', 'instinct')
    assert.ok(
      {
        Harvest: t.soil > 0.6,
        Dominion: t.might === 4,
        Wisdom: t.study === 1,
        Tides: t.food > food,
        Hearth: t.plague === 0,
        Night: t.scar === 0,
      }[g.domain],
    )
  }
})
test('Recorded birth and orders reproduce, a stolen miracle is exposed, and mourners outlive the god', () => {
  const sample = studyArchive(false, 714, tape)
  const lysava = sample.year(133).gods[3]
  assert.equal(lysava.name, 'Lysava')
  assert.equal(lysava.source, 'model')
  const at = (year, kind) => sample.records.find((e) => e.year === year && e.kind === kind)
  assert.equal(at(156, 'obedience').cause, at(150, 'command').id)
  assert.equal(at(178, 'exposed').cause, at(174, 'usurp').id)
  assert.equal(at(206, 'grief').cause, at(198, 'anoint').id)
  const after = sample.year(529)
  assert.equal(after.gods[3].died, 523)
  assert.equal(after.gods[6].domain, lysava.domain)
  assert.ok(after.towns.some((t) => t.beliefs.Lysava > 0))
  assert.deepEqual(sample.year(900), sample.head)
})

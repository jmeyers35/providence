import './load-kernel.js'
import assert from 'node:assert/strict'
import { create, step, advance, batch, upgrade, choices, validDecision } from './public/engine.js'
import { writeFileSync } from 'node:fs'

const runs = Number(process.argv[2] ?? 16)
const years = Number(process.argv[3] ?? 600)
const results = []
for (let seed = 1; seed <= runs; seed++) {
  const w = advance(create(seed), 128)
  const baseline = structuredClone(w)
  upgrade(w)
  const events = {},
    witness = {},
    history = new Map()
  let contested = 0,
    divided = 0,
    alliances = 0,
    peakBytes = 0,
    changes = 0,
    baselineChanges = 0,
    plans = 0,
    modelOffers = 0
  let minRealms = 24
  for (let y = 1; y <= years; y++) {
    const [c] = choices(w)
    if (c) {
      modelOffers++
      assert(c.actions.length > 0)
      for (const a of c.actions) {
        assert(a.cost <= w.gods[c.god].power && a.cost >= 0)
        assert(validDecision(c, { god: c.god, ...a, speech: 'A sign.' }))
      }
    }
    step(w)
    const seats = new Set()
    for (const t of w.towns) {
      const shares = Object.values(t.beliefs)
      assert(t.pop > 0 && Number.isInteger(t.pop) && t.food >= 0)
      assert(shares.every((f) => f >= 0 && Number.isFinite(f)))
      assert(Math.abs(shares.reduce((a, b) => a + b, 0) - 1) < 1e-6, 'belief shares')
      assert(t.beliefs[t.faith] >= Math.max(...shares) - 1e-6)
      assert(Object.keys(t.beliefs).every((name) => w.faiths[name]))
      if (Math.max(...shares) <= 0.9) divided++
      if (t.claim?.disputed) contested++
      if (t.capital) {
        assert(!seats.has(t.realm))
        seats.add(t.realm)
        assert.equal(w.realms[t.realm].capital, t.id)
      }
      assert(w.realms[t.realm].capital !== null)
    }
    minRealms = Math.min(minRealms, seats.size)
    for (const r of w.realms) {
      assert.equal(seats.has(r.id), r.capital !== null)
      if (r.capital !== null) assert(w.people[r.leader] && w.people[r.leader].died === null)
      assert(r.legitimacy >= 0 && r.legitimacy <= 100)
      for (const i of r.allies) {
        assert(w.realms[i].allies.includes(r.id))
        alliances++
      }
    }
    for (const g of w.gods) {
      assert(g.power >= 0 && g.power <= 7)
      if (g.plan) plans++
    }
    for (const e of w.events.filter((e) => e.year === w.year)) {
      assert(!history.has(e.id))
      if (e.cause && e.causeYear > 128) assert.equal(history.get(e.cause), e.causeYear)
      history.set(e.id, e.year)
      if (e.type === 'pact') events[e.kind] = (events[e.kind] ?? 0) + 1
      if (e.type === 'divine' && e.kind === 'vow')
        events[e.success ? 'kept' : 'missed'] = (events[e.success ? 'kept' : 'missed'] ?? 0) + 1
      if (e.type === 'crown' && e.text.includes('family debt'))
        events.inherited = (events.inherited ?? 0) + 1
      events[e.type] = (events[e.type] ?? 0) + 1
      if (['founding', 'revolt', 'war'].includes(e.type)) changes++
      if (!witness[e.type]) witness[e.type] = { year: e.year, id: e.id, title: e.title }
    }
    if (y % 50 === 0) {
      peakBytes = Math.max(peakBytes, Buffer.byteLength(JSON.stringify(w)))
      assert(peakBytes < 1900000)
    }
  }
  for (const { events } of batch(baseline, years, [], baseline.year + years + 1))
    baselineChanges += events.filter((e) => ['war', 'revolt'].includes(e.type)).length
  const stats = {
    seed,
    years,
    events,
    changes,
    baselineChanges,
    minRealms,
    divided: divided / (years * 24),
    contested,
    alliances: alliances / 2,
    plans,
    modelOffers,
    peakBytes,
    people: Object.keys(w.people).length,
    faiths: Object.keys(w.faiths).length,
    realms: w.realms.length,
    witness,
  }
  results.push(stats)
  console.log(seed, w.year, events.schism ?? 0, events.founding ?? 0, events.pact ?? 0, peakBytes)
}
const summary = { runs, years, events: {}, totalYears: runs * years }
for (const s of results) {
  for (const [k, v] of Object.entries(s.events)) summary.events[k] = (summary.events[k] ?? 0) + v
}
for (const k of ['divided', 'alliances', 'changes', 'baselineChanges', 'people', 'faiths', 'realms'])
  summary[k] = results.reduce((n, r) => n + r[k], 0) / runs
summary.minRealms = Math.min(...results.map((r) => r.minRealms))
summary.peakBytes = Math.max(...results.map((r) => r.peakBytes))
console.log(summary)
if (process.argv[4]) writeFileSync(process.argv[4], JSON.stringify({ summary, results }, null, 2) + '\n')

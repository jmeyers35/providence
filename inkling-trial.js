import './load-kernel.js'
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { create, step, advance, replay, choices, validDecision } from './public/engine.js'
import { inkling } from './inference.js'

const seed = 714,
  tape = 'docs/inkling.json'
const calls = existsSync(tape) ? JSON.parse(readFileSync(tape)) : []
const live = process.argv.includes('--paid')
let usage
const decide =
  live &&
  inkling(
    { PROV_LLM: 'inkling', PROV_TINKER_KEY: readFileSync('data/tinker.key', 'utf8').trim() },
    async (url, init) => {
      const r = await fetch(url, init)
      console.log('HTTP', r.status)
      if (!r.ok) {
        const error = await r.json().catch(() => null)
        console.log(
          String(error?.error?.message ?? error?.detail ?? 'Request rejected')
            .replaceAll(init.headers.Authorization.slice(7), '[redacted]')
            .replace(/[a-zA-Z0-9_-]{24,}/g, '[id]')
            .split('(organization')[0]
            .slice(0, 350),
        )
        throw Error('Tinker returned HTTP ' + r.status)
      }
      const { usage: u } = await r.clone().json()
      usage = { input: u?.prompt_tokens, output: u?.completion_tokens }
      return r
    },
  )
const w = create(seed),
  base = advance(create(seed), 100)
while (w.year < 100) {
  const [choice] = choices(w)
  const year = w.year + 1
  let d
  if (choice) {
    let row = calls.find((c) => c.year === year)
    if (!row) {
      if (!live || calls.length >= 16) throw Error('Missing recorded turn')
      usage = null
      try {
        d = await decide(choice)
      } catch (err) {
        console.warn(err.name)
      }
      const { kind, target } = choice.actions[0]
      row = { year, instinct: { kind, target }, decision: validDecision(choice, d) ? d : null, usage }
      calls.push(row)
      writeFileSync(tape, JSON.stringify(calls, null, 2) + '\n')
      if (!row.decision && (!usage || calls.length === 1)) throw Error('Provider unavailable, stopped')
      console.log(row)
    }
    assert(!row.decision || validDecision(choice, row.decision))
    d = row.decision
  }
  step(w, d ? [d] : [])
}
const recorded = JSON.parse(readFileSync(tape))
const decisions = Array.from({ length: 100 }, (_, i) => {
  const d = recorded.find((t) => t.year === i + 1)?.decision
  return d ? [d] : []
})
assert.deepEqual(w, replay(create(seed), decisions))
const stats = (w) => ({
  people: w.towns.reduce((n, t) => n + t.pop, 0),
  realms: w.realms.filter((r) => r.capital != null).length,
  events: w.serial,
})
const sum = (key) => calls.reduce((n, t) => n + (t.usage?.[key] || 0), 0)
console.log({
  base: stats(base),
  inkling: stats(w),
  accepted: calls.filter((t) => t.decision).length,
  changed: calls.filter(
    (t) => t.decision && (t.decision.kind !== t.instinct.kind || t.decision.target !== t.instinct.target),
  ).length,
  changedOwners: w.towns.filter((t) => t.realm !== base.towns[t.id].realm).length,
  input: sum('input'),
  output: sum('output'),
})

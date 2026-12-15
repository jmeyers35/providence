import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { hash } from 'node:crypto'
import '../load-kernel.js'
import { install, run } from '../public/kernel.js'
import { create, step, advance, batch, replay, awaken, upgrade, industrialize } from '../public/engine.js'
import { inkling } from '../inference.js'

const tape = JSON.parse(readFileSync(new URL('../research/oracle-tape.json', import.meta.url)))
function history(seed, count) {
  const w = create(seed, { count })
  const upgrades = seed === 714 ? { 128: awaken } : { 135: upgrade, 149: industrialize, 159: awaken }
  const trace = []
  for (let year = 0; year <= 640; year++) {
    const decisions = seed === 714 ? (tape[year - 129] ?? []) : []
    if (year) step(w, decisions)
    upgrades[year]?.(w)
    const draws = run({ op: 'draws', seed, year, count })
    trace.push(hash('sha256', JSON.stringify([decisions, draws, w])))
  }
  return trace
}

for (const [seed, count, expected] of [
  [714, 24, 'c1d266dc9c79ed5c09751e46b5721749c40382099f7217435302b7f9355df541'],
  [1, 12, 'cc18bb73231ed99ac0466a5102921ebed868edf73eb7b7b9c5a84e5d7ba1ed4f'],
  [42, 24, '30b06892e8548e1c7e0c496c7df23f03a822ae086910d34b89d8a984e5f2c84a'],
]) {
  test(`seed ${seed} matches the pre-port trace through year 640`, () => {
    assert.equal(hash('sha256', history(seed, count).join('')), expected)
  })
}

test('Truncated paid replies count toward usage but never become actions', async () => {
  const reports = []
  const provider = inkling(
    { PROV_LLM: 'inkling', PROV_TINKER_KEY: 'mock' },
    async () =>
      Response.json({
        usage: { prompt_tokens: 774, completion_tokens: 1536 },
        choices: [{ finish_reason: 'length', message: { content: 'unfinished' } }],
      }),
    (a, b) => reports.push([a, b]),
  )
  assert.equal(await provider({ prompt: 'test', actions: [], god: 1 }), null)
  assert.deepEqual(reports, [[774, 1536]])
})

test('Snapshots and recorded decisions stay isolated across interleaved worlds', () => {
  const a = awaken(advance(create(714), 128))
  const b = create(42)
  const saved = structuredClone(a)
  const rows = batch(b, 65)
  replay(a, tape.slice(0, 32))
  for (const decisions of tape.slice(0, 32)) step(saved, decisions)
  assert.deepEqual(a, saved)
  assert.deepEqual(
    rows.filter((r) => r.snapshot).map((r) => r.year),
    [32, 64],
  )
  assert.deepEqual(rows[31].snapshot, advance(create(42), 32))
  assert.deepEqual(replay(rows[63].snapshot, [[]]), b)
})

test('Invalid bytes and an incompatible module leave the installed engine usable', () => {
  const empty = new WebAssembly.Module(Uint8Array.of(0, 97, 115, 109, 1, 0, 0, 0))
  assert.throws(() => install(empty), /Incompatible world/)
  assert.throws(() => run({ op: 'cleanBirth', decision: { portrait: '\ud800' } }), /malformed Unicode/)
  assert.equal(create(714).year, 0)
})

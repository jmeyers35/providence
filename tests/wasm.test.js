import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { hash } from 'node:crypto'
import { roll } from '../public/chronicle.js'
import { wasm } from '../load-kernel.js'
import { install } from '../public/kernel.js'
import { create, step, awaken, upgrade, industrialize } from '../public/engine.js'
import { inkling } from '../inference.js'

const tape = JSON.parse(readFileSync(new URL('../research/oracle-tape.json', import.meta.url)))
function history(seed, count, module) {
  install(module)
  const w = create(seed, { count })
  const trace = []
  for (let year = 0; year <= 640; year++) {
    const decisions = seed === 714 ? tape[year - 129] ?? [] : []
    if (year) step(w, decisions)
    if (seed === 714) {
      if (year === 128) awaken(w)
    } else {
      if (year === 135) upgrade(w)
      if (year === 149) industrialize(w)
      if (year === 159) awaken(w)
    }
    const draws = w.towns.map((t) => roll(w, t.id, 2))
    trace.push(hash('sha256', JSON.stringify([decisions, draws, w])))
  }
  return trace
}

for (const [seed, count, expected] of [
  [714, 24, 'c1d266dc9c79ed5c09751e46b5721749c40382099f7217435302b7f9355df541'],
  [1, 12, 'cc18bb73231ed99ac0466a5102921ebed868edf73eb7b7b9c5a84e5d7ba1ed4f'],
  [42, 24, '30b06892e8548e1c7e0c496c7df23f03a822ae086910d34b89d8a984e5f2c84a'],
]) {
  test(`seed ${seed} matches the recorded history and Rust agrees every year`, (t) => {
    t.after(() => install(wasm))
    const js = history(seed, count, null)
    const rust = history(seed, count, wasm)
    for (const [year, digest] of js.entries()) assert.equal(rust[year], digest, `year ${year}`)
    assert.equal(hash('sha256', js.join('')), expected)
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

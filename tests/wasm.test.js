import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { wasm } from '../load-kernel.js'
import { install } from '../public/kernel.js'
import { create, step, awaken, upgrade, industrialize } from '../public/engine.js'
import { inkling } from '../inference.js'

const tape = JSON.parse(readFileSync(new URL('../research/oracle-tape.json', import.meta.url)))
function history(seed, module, count) {
  install(module)
  const w = create(seed, { count })
  const states = []
  for (let year = 1; year <= 640; year++) {
    step(w, seed === 714 ? tape[year - 129] : [])
    if (seed === 714 && year === 128) awaken(w)
    if (year === 135) upgrade(w)
    if (year === 149) industrialize(w)
    if (year === 159) awaken(w)
    if (year % 40 === 0) states.push(structuredClone(w))
  }
  return states
}
test('Rust and JS agree on each forty-year checkpoint through Oracle births, harvests, loans and grief', () => {
  try {
    for (const [seed, count] of [
      [714, 24],
      [1, 12],
      [42, 24],
    ]) {
      const js = history(seed, null, count)
      const rust = history(seed, wasm, count)
      assert.deepEqual(rust, js)
    }
  } finally {
    install(wasm)
  }
})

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

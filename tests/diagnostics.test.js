import '../load-kernel.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { Archive, freshGenesis } from '../archive.js'
import { database } from '../database.js'
import { openrouter } from '../openrouter.js'

test('The clock reports skipped chapters, failed inference and recovery without disclosing provider data', async (t) => {
  const db = database(':memory:')
  t.after(db.close)
  const log = []
  const responses = [
    () => new Response('PRIVATE rate limit', { status: 429 }),
    () =>
      Response.json({
        usage: { prompt_tokens: 25, completion_tokens: 16 },
        choices: [{ finish_reason: 'length' }],
      }),
    () => Response.json({ choices: [{ finish_reason: 'stop', message: { content: 'PRIVATE' } }] }),
    () => {
      throw new DOMException('PRIVATE', 'TimeoutError')
    },
    () =>
      Response.json({
        choices: [{ finish_reason: 'stop', message: { content: '{"title":"PRIVATE"}' } }],
      }),
  ]
  const editor = openrouter('PRIVATE', async () => responses.shift()(), 'neon')
  const start = () =>
    new Archive({ ...db, genesis: freshGenesis(), editor, log: (e) => log.push(e) }, 1000, null, 0)
  const a = start()
  await a.advance(108000)
  assert.ok(log.some((e) => e.job === 'lore' && e.outcome === 'catchup' && e.year === 103))
  for (const year of [109, 115, 121, 127, 133]) {
    await a.advance((year - 1) * 1000)
    await a.advance(year * 1000)
  }
  const b = start()
  assert.ok(log.some((e) => e.job === 'lore' && e.outcome === 'format' && e.year === 133))
  const drafts = log.filter((e) => e.job === 'lore.draft' && e.outcome !== 'started').reverse()
  assert.equal(log.filter((e) => e.job === 'lore.draft' && e.outcome === 'started').length, 5)
  assert.deepEqual(
    drafts.map((e) => e.outcome),
    ['returned', 'timeout', 'invalid_json', 'truncated', 'http_error'],
  )
  assert.equal(drafts.at(-1).status, 429)
  assert.ok(
    drafts.every((e) => e.until === 100 && e.elapsedMs >= 0 && e.model === 'google/gemini-4-neon'),
  )
  const usage = drafts.find((e) => e.outcome === 'truncated')
  assert.deepEqual([usage.input, usage.output], [25, 16])
  assert.doesNotMatch(JSON.stringify(log), /PRIVATE/)
  assert.equal(responses.length, 0)
  assert.equal(b.read(new Request('http://test/api/status')).status, 404)
  const before = log.length
  b.replay(101)
  assert.equal(log.length, before)
})

test('A failed logger cannot stop the clock', async (t) => {
  const db = database(':memory:')
  t.after(db.close)
  const a = new Archive(
    {
      ...db,
      log: () => {
        throw Error('offline')
      },
    },
    1000,
    null,
    0,
  )
  await a.advance(10000)
  assert.equal((await a.read(new Request('http://test/api/world')).json()).year, 138)
})

test('Only committed batches contribute samples, with phase timings only when measurable', async (t) => {
  const db = database(':memory:')
  t.after(db.close)
  let fail = false
  const atomic = (fn) =>
    db.atomic(() => {
      const result = fn()
      if (fail) throw Error('rollback')
      return result
    })
  const batches = []
  const log = (e) => batches.push(e)
  const a = new Archive({ ...db, atomic, log, genesis: freshGenesis() }, 1000, null, 0)
  fail = true
  await assert.rejects(a.advance(33000), /rollback/)
  assert.deepEqual(batches, [])
  fail = false
  await a.advance(33000)
  const history = await a.read(new Request('http://test/api/events?since=0')).json()
  const [sample] = batches
  const world = a.read(new Request('http://test/api/world'))
  assert.equal(sample.year, 33)
  assert.equal(sample.at, 33000)
  assert.equal(sample.years, 33)
  assert.equal(sample.lagMs, 32000)
  assert.equal(sample.snapshots, 1)
  assert.equal(sample.events, history.length)
  assert.equal(sample.stateBytes, (await world.arrayBuffer()).byteLength)
  assert.ok(sample.wasmBytes > 0)
  for (const key of ['engineMs', 'writeMs', 'indexMs'])
    assert.ok(Number.isFinite(sample[key]) && sample[key] >= 0)
  const b = new Archive({ ...db, log, phaseClock: null }, 1000, null, 0)
  b.replay(20)
  await b.advance(33000)
  assert.equal(batches.length, 1)
  await b.advance(34000)
  const cloud = batches[1]
  assert.deepEqual([cloud.engineMs, cloud.writeMs, cloud.indexMs], [null, null, null])
})

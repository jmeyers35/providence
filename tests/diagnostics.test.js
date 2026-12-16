import '../load-kernel.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { Archive, freshGenesis } from '../archive.js'
import { database } from '../database.js'
import { openrouter } from '../openrouter.js'

const status = (a) => a.read(new Request('http://test/api/status')).json()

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
  const skipped = await status(a)
  assert.equal(skipped.clock.year, 108)
  assert.equal(skipped.gazette.through, 108)
  assert.equal(skipped.gazette.edition, 100)
  assert.equal(skipped.lorebook.nextEligible, 109)
  assert.equal(skipped.recent[0].outcome, 'catchup')
  assert.equal(skipped.recent[0].year, 103)
  assert.equal(skipped.recent[0].job, 'lore')
  for (const year of [109, 115, 121, 127, 133]) {
    await a.advance((year - 1) * 1000)
    await a.advance(year * 1000)
  }
  const b = start()
  const report = await status(b)
  assert.equal(report.lorebook.nextEligible, 139)
  assert.deepEqual(report.lorebook.pending.lastAttempt, { year: 133, reason: 'format' })
  const drafts = report.recent.filter((e) => e.job === 'lore.draft' && e.outcome !== 'started')
  assert.equal(report.totals.find((e) => e.job === 'lore.draft' && e.outcome === 'started').count, 5)
  assert.deepEqual(
    drafts.map((e) => e.outcome),
    ['returned', 'timeout', 'invalid_json', 'truncated', 'http_error'],
  )
  assert.equal(drafts.at(-1).status, 429)
  assert.ok(
    drafts.every((e) => e.until === 100 && e.elapsedMs >= 0 && e.model === 'google/gemini-4-neon'),
  )
  const usage = report.totals.find((e) => e.outcome === 'truncated')
  assert.deepEqual([usage.input, usage.output, usage.reported], [25, 16, 1])
  assert.doesNotMatch(JSON.stringify([report, log]), /PRIVATE/)
  assert.equal(responses.length, 0)
  assert.equal(b.read(new Request('http://test/api/status', { method: 'POST' })).status, 405)
  b.replay(101)
  assert.deepEqual((await status(b)).recent, report.recent)
})

test('Decision outcomes survive activity rotation and a failed logger cannot stop the clock', async (t) => {
  const db = database(':memory:')
  t.after(db.close)
  const a = new Archive(db, 1000, () => null, 0)
  for (let i = 1; i <= 220; i++) await a.advance(i * 1000)
  const { recent, totals } = await status(a)
  assert.equal(recent.length, 64)
  assert.ok(totals.find((e) => e.job === 'decision' && e.outcome === 'fallback').count > 32)
  const b = new Archive(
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
  await b.advance(230000)
  assert.equal((await status(b)).clock.year, 358)
})

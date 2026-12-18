import '../load-kernel.js'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Archive, freshGenesis } from '../archive.js'
import { database } from '../database.js'
import { inkling } from '../inference.js'

const request = (path) => new Request('http://localhost/api/' + path)
const read = (archive, path = 'world') => archive.read(request(path)).json()
const oracle = (content, reason = 'stop') =>
  Response.json({
    choices: [{ finish_reason: reason, message: { content: JSON.stringify(content) } }],
  })
const fake = { PROV_LLM: 'inkling', PROV_TINKER_KEY: 'mock' }

test('New hosted worlds start at zero with current rules and resume their own clock', async (t) => {
  const db = database(':memory:')
  t.after(() => db.close())
  const start = () => new Archive({ ...db, genesis: freshGenesis() }, 1000, null, 0)
  const a = start()
  const initial = await read(a)
  assert.equal(initial.year, 0)
  assert.equal(initial.seed, 714)
  assert.equal(initial.epoch, 0)
  assert.equal(initial.economy.since, 0)
  assert.equal(initial.rules.banks, 1)
  assert.equal(initial.oracle.since, 0)
  assert.equal(initial.diplomacy, 0)
  assert.equal(initial.pantheon, 0)
  assert.equal(initial.cultures, 0)
  assert.ok(initial.gods.every((g) => g.ambition.since === 0))
  assert.deepEqual(JSON.parse(JSON.parse(freshGenesis().snapshots)[0].state), initial)
  assert.deepEqual(initial.events, [])
  assert.deepEqual((await read(a, 'ledger')).tape, [])
  assert.deepEqual((await read(a, 'gazette')).editions, [])
  assert.deepEqual((await read(a, 'lorebook')).contents, [])
  assert.equal(a.due(), 1000)
  await a.advance(1000)
  assert.equal((await read(a)).year, 1)
  await a.advance(10000)
  assert.equal((await read(a, 'gazette?edition=latest')).until, 10)
  await a.advance(101000)
  const saved = await read(a)
  const b = start()
  assert.equal(saved.year, 101)
  assert.deepEqual(await read(b), saved)
  assert.deepEqual(await read(b, 'world?year=0'), initial)
  assert.deepEqual(JSON.parse(b.replay(101)), saved)
  assert.equal(b.due(), 102000)
  assert.deepEqual((await read(b, 'lorebook')).contents, [])
  assert.equal(b.sql('SELECT count(*) AS n FROM history')[0].n, 102)
})

test('SQLite restart retains accepted actions, replays between snapshots and catches up once', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'providence-'))
  const file = join(dir, 'test.sqlite')
  let db = database(file)
  t.after(() => {
    db.close()
    rmSync(dir, { recursive: true })
  })
  let calls = 0
  const decide = inkling(fake, async (_, options) => {
    calls++
    const payload = JSON.parse(options.body)
    assert.equal(options.redirect, 'manual')
    assert.equal(payload.max_tokens, 1536)
    const actions = JSON.parse(payload.messages[1].content.split('Legal actions: ')[1])
    return oracle({
      ...actions[0],
      speech: 'Raise the embankment before dusk.',
      god: 1000,
      extra: 'unsafe',
    })
  })
  let a = new Archive(db, 1000, decide, 0)
  assert.equal((await read(a)).year, 128)
  for (let i = 1; i <= 4; i++) await a.advance(i * 1000)
  const saved = await read(a)
  assert.equal(saved.year, 132)
  assert.ok(saved.gods.some((g) => g.memory.at(-1).speech === 'Raise the embankment before dusk.'))
  db.close()
  db = database(file)
  a = new Archive(db, 1000, decide, 48000)
  assert.deepEqual(await read(a), saved)
  await a.advance(48000)
  await a.advance(48000)
  assert.equal((await read(a)).year, 176)
  assert.deepEqual(await read(a, 'world?year=132'), saved)
  assert.deepEqual(
    await read(a, 'events?since=128&until=132'),
    saved.events.filter((e) => e.year > 128),
  )
  assert.equal(calls, 1)
})

test('Failed decisions use local policy without cutting off later councils', async (t) => {
  const db = database(':memory:')
  t.after(() => db.close())
  let calls = 0
  const a = new Archive(
    db,
    1000,
    inkling(fake, async () => {
      calls++
      if (calls === 1) return new Response(null, { status: 429 })
      return oracle({ kind: 'conquer', target: -1, speech: '<script>' })
    }),
    0,
  )
  for (let i = 1; i <= 350; i++) await a.advance(i * 1000)
  assert(calls > 52)
  const beforeCatchup = calls
  const state = await read(a)
  assert.equal(state.year, 478)
  assert.ok(state.gods.every((g) => g.memory.every((m) => m.source === 'instinct')))
  assert.equal(inkling({ PROV_TINKER_KEY: 'mock' }), null)
  assert.equal(inkling({ PROV_LLM: 'inkling' }), null)
  await a.advance(86400000)
  await a.advance(86400000)
  assert.equal(calls, beforeCatchup)
})

test('Spectators cannot mutate time or request unbounded replay', async (t) => {
  const db = database(':memory:')
  t.after(() => db.close())
  const a = new Archive(db, 1000, null, 0)
  const latest = a.read(request('world'))
  assert.equal(latest.status, 200)
  const cached = request('world')
  cached.headers.set('if-none-match', latest.headers.get('etag'))
  assert.equal(a.read(cached).status, 304)
  assert.equal(a.read(new Request(cached, { method: 'POST' })).status, 405)
  assert.equal(a.read(request('tick')).status, 404)
  for (const path of ['world?year=-1', 'world?year=129', 'world?year=2.4', 'events?since=5&until=4']) {
    assert.equal(a.read(request(path)).status, 400)
  }
  for (let i = 1; i <= 3; i++) await a.advance(400000)
  assert.equal(a.read(request('events?since=0&until=501')).status, 400)
  assert.equal((await read(a, 'world?year=0')).year, 0)
})

test('After a retry, a late oracle cannot rewrite the recorded year', async (t) => {
  const db = database(':memory:')
  t.after(() => db.close())
  let release
  let calls = 0
  const a = new Archive(
    db,
    1000,
    ({ god, actions }) => {
      calls++
      return new Promise((resolve) => {
        release = () => resolve({ god, ...actions[0], speech: 'Too late.' })
      })
    },
    0,
  )
  await a.advance(3000)
  const first = a.advance(4000)
  await a.advance(4000)
  const before = await read(a)
  release()
  await first
  assert.equal(calls, 1)
  assert.equal(before.year, 132)
  assert.deepEqual(await read(a), before)
  assert.ok(before.gods.every((g) => g.memory.every((m) => m.speech !== 'Too late.')))
})

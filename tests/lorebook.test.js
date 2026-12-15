import test from 'node:test'
import assert from 'node:assert/strict'
import { recordedOpening } from '../research/historian.js'
import { Archive } from '../archive.js'
import { database } from '../database.js'

const request = (query = '') => new Request('http://test/api/lorebook' + query)
const read = (a, query) => a.read(request(query)).json()

test('The opening follows the actual save and each citation opens a dated record', async (t) => {
  const db = database(':memory:')
  t.after(() => db.close())
  const archive = new Archive({ ...db, genesis: recordedOpening() }, 1000, null, 0)
  const { contents, chapter } = await read(archive)
  assert.deepEqual(
    contents.map((e) => [e.since, e.until]),
    [
      [1, 64],
      [65, 128],
      [129, 192],
    ],
  )
  assert.equal(chapter.title, 'The road out of Tern')
  const events = await archive.read(new Request('http://test/api/events')).json()
  for (const entry of contents) {
    const page = await read(archive, '?chapter=' + entry.until)
    assert.equal(page.chapter.author, 'Codex')
    for (const id of page.chapter.paragraphs.flatMap((p) => p.events)) {
      const { year, title } = events.find((e) => e.id === id)
      assert(year <= entry.until)
      assert.deepEqual(
        page.sources.find((e) => e.id === id),
        { id, year, title },
      )
    }
  }
  for (const query of ['?chapter=-1', '?chapter=', '?chapter=one', '?chapter=1.5'])
    assert.equal(archive.read(request(query)).status, 400)
  assert.equal(archive.read(request('?chapter=256')).status, 404)
  assert.equal(archive.read(new Request(request(), { method: 'POST' })).status, 405)
})

test('A later live turn retries rejected lore without charging reads or replay', async (t) => {
  const db = database(':memory:')
  t.after(() => db.close())
  const calls = []
  let approve = false
  const editor = ({ lore, review }) => {
    calls.push(lore)
    if (review) return { approved: approve }
    return {
      title: 'The harvest',
      paragraphs: lore.records.slice(0, 3).map((e) => ({ text: e.title + '.', events: [e.id] })),
    }
  }
  const start = () => new Archive({ ...db, editor }, 1000, null, 0)
  const a = start()
  await a.advance(64000)
  const b = start()
  assert.equal((await read(b)).contents.length, 2)
  assert.equal(calls.length, 0)
  await b.advance(65000)
  assert.equal(calls.length, 2)
  assert.equal(calls[0].previous.title, 'Who sent the rain?')
  assert(calls[0].records.every((e) => e.year >= 129 && e.year <= 192))
  assert.equal(b.read(request('?chapter=192')).status, 404)
  approve = true
  await b.advance(70000)
  await b.advance(71000)
  const page = await read(b, '?chapter=192')
  assert.equal(page.chapter.author, 'Inkling')
  assert.equal(page.sources.length, 3)
  const c = start()
  assert.deepEqual(await read(c, '?chapter=192'), page)
  c.replay(186)
  await c.advance(71000)
  assert.equal(calls.length, 4)
})

test('A changed source stops the opening before the first mismatched chapter', async (t) => {
  const db = database(':memory:')
  t.after(() => db.close())
  const genesis = recordedOpening()
  const history = JSON.parse(genesis.history)
  history.find((row) => row.year === 66).events.find((e) => e.id === 85).text = 'The banner fell.'
  const a = new Archive(
    { ...db, genesis: { ...genesis, history: JSON.stringify(history) } },
    1000,
    null,
    0,
  )
  assert.deepEqual(
    (await read(a)).contents.map((c) => c.until),
    [64],
  )
  assert.equal(a.read(request('?chapter=192')).status, 404)
})

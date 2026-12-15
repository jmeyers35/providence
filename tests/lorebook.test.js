import test from 'node:test'
import assert from 'node:assert/strict'
import { recordedOpening } from '../research/historian.js'
import { Archive } from '../archive.js'
import { database } from '../database.js'
import { chapterDraft } from './lore-fixture.js'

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
  assert.equal(chapter.title, 'The Roads Between Towns')
  const events = await archive.read(new Request('http://test/api/events')).json()
  for (const entry of contents) {
    const page = await read(archive, '?chapter=' + entry.until)
    assert.equal(page.chapter.author, 'Inkling')
    assert(
      page.chapter.paragraphs
        .map((p) => p.text)
        .join(' ')
        .split(/\s+/).length >= 400,
    )
    for (let year = entry.since; year <= entry.until; year += 16) {
      assert(page.sources.filter((e) => e.year >= year && e.year < year + 16).length >= 2)
    }
    assert(page.sources.some((e) => e.year >= entry.until - 7))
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
    return chapterDraft(lore, 'The harvest')
  }
  const start = () => new Archive({ ...db, editor }, 1000, null, 0)
  const a = start()
  await a.advance(64000)
  await a.advance(65000)
  await a.advance(100000)
  const b = start()
  assert.equal((await read(b)).contents.length, 2)
  assert.equal(calls.length, 0)
  await b.advance(101000)
  assert.equal(calls.length, 2)
  assert.equal(calls[0].previous.title, 'Bread and Banners')
  assert(calls[0].records.every((e) => e.year >= 129 && e.year <= 228))
  assert.equal(calls[0].records.length, 36)
  assert.deepEqual(
    calls[0].coverage.map((r) => [r.since, r.until, r.minimum]),
    [
      [129, 153, 2],
      [154, 178, 2],
      [179, 203, 2],
      [204, 228, 2],
      [129, 136, 1],
      [221, 228, 1],
    ],
  )
  assert.equal(b.read(request('?chapter=228')).status, 404)
  approve = true
  await b.advance(106000)
  await b.advance(107000)
  const page = await read(b, '?chapter=228')
  assert.equal(page.chapter.author, 'Inkling')
  assert.equal(page.sources.length, 8)
  const c = start()
  assert.deepEqual(await read(c, '?chapter=228'), page)
  c.replay(186)
  await c.advance(107000)
  await c.advance(196000)
  await c.advance(197000) // Eligible turn in year 325, three years short.
  await c.advance(199000)
  assert.equal(calls.length, 4)
  await c.advance(202000)
  await c.advance(203000) // Year 331 is the first eligible turn after 328.
  assert.equal(calls.length, 6)
  assert.equal(calls[4].since, 229)
  assert.equal(calls[4].until, 328)
  assert.equal(calls[4].previous.title, 'The harvest')
  assert.deepEqual(
    (await read(c)).contents.map((c) => c.until),
    [64, 128, 228, 328],
  )
})

test('A century can open a book and survives startup alongside later legacy chapters', async (t) => {
  const db = database(':memory:')
  t.after(() => db.close())
  const archive = new Archive({ ...db, genesis: recordedOpening() }, 1000, null, 0)
  db.sql('DELETE FROM lore WHERE until<=128')
  const editor = ({ lore, review }) => (review ? { approved: true } : chapterDraft(lore))
  await archive.lorebook.extend(99, () => assert.fail('Century is incomplete'))
  await archive.lorebook.extend(100, editor)
  const first = await read(archive)
  assert.equal(first.chapter.since, 1)
  assert.equal(first.chapter.until, 100)
  const resumed = new Archive(db, 1000, null, 0)
  assert.deepEqual(await read(resumed), first)
  await resumed.lorebook.extend(228, editor)
  assert.deepEqual(
    (await read(resumed)).contents.map((e) => [e.since, e.until]),
    [
      [1, 100],
      [101, 128],
      [129, 192],
    ],
  )
})

test('A changed source stops the opening before the first mismatched chapter', async (t) => {
  const db = database(':memory:')
  t.after(() => db.close())
  const genesis = recordedOpening()
  const history = JSON.parse(genesis.history)
  history.find((row) => row.year === 90).events.find((e) => e.id === 109).text = 'The crop failed.'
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

test('Upgrading replaces the old prose, preserves existing Inkling chapters and leaves history intact', async (t) => {
  const db = database(':memory:')
  t.after(() => db.close())
  const archive = new Archive({ ...db, genesis: recordedOpening() }, 1000, null, 0)
  const first = await read(archive)
  const events = db.sql('SELECT * FROM history ORDER BY year')
  db.sql(
    "UPDATE lore SET chapter=json_set(chapter, '$.author', 'Codex', '$.title', 'Old text') WHERE until<=128",
  )
  db.sql("UPDATE lore SET chapter=json_set(chapter, '$.title', 'Already published') WHERE until=192")
  for (let i = 0; i < 2; i++) {
    const resumed = new Archive(db, 1000, null, 0)
    const { chapter, contents } = await read(resumed)
    assert.deepEqual(chapter, first.chapter)
    assert.deepEqual(
      contents.map((c) => c.title),
      [first.contents[0].title, first.contents[1].title, 'Already published'],
    )
    assert.equal((await read(resumed, '?chapter=128')).chapter.author, 'Inkling')
    assert.deepEqual(db.sql('SELECT * FROM history ORDER BY year'), events)
  }
})

test('A later Inkling chapter leaves a mismatched opening eligible for a new draft', async (t) => {
  const db = database(':memory:')
  t.after(() => db.close())
  const archive = new Archive({ ...db, genesis: recordedOpening() }, 1000, null, 0)
  const later = (await read(archive, '?chapter=192')).chapter
  db.sql("UPDATE lore SET chapter=json_set(chapter, '$.author', 'Codex') WHERE until=128")
  db.sql("UPDATE history SET events=replace(events, 'Ione', 'Another god') WHERE year=90")
  const resumed = new Archive(db, 1000, null, 0)
  assert.equal(resumed.read(request('?chapter=128')).status, 404)
  await resumed.lorebook.extend(228, ({ lore, review }) => {
    assert.equal(lore.until, 128)
    assert.equal(lore.previous.title, 'The Roads Between Towns')
    if (review) return { approved: true }
    return chapterDraft(lore, 'A different harvest')
  })
  assert.equal((await read(resumed, '?chapter=128')).chapter.title, 'A different harvest')
  assert.deepEqual((await read(resumed, '?chapter=192')).chapter, later)
  await resumed.advance(64000)
  await resumed.lorebook.extend(291, () => assert.fail('Century is incomplete'))
  await resumed.lorebook.extend(292, ({ lore, review }) => {
    assert.equal(lore.since, 193)
    assert.equal(lore.until, 292)
    assert.equal(lore.previous.title, later.title)
    return review ? { approved: true } : chapterDraft(lore)
  })
  assert.deepEqual(
    (await read(resumed)).contents.map((e) => e.until),
    [64, 128, 192, 292],
  )
})

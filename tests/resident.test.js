import '../load-kernel.js'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Archive } from '../archive.js'
import { database } from '../database.js'
import { advance } from '../public/engine.js'

const head = (archive) => archive.read(new Request('http://localhost/api/world')).json()

test('A failed catch-up can retry a shorter batch from the last committed year', async (t) => {
  const db = database(':memory:')
  t.after(db.close)
  const failure = new Error('Interrupted before commit')
  let interrupt = false
  const atomic = (fn) =>
    db.atomic(() => {
      const result = fn()
      if (interrupt) throw failure
      return result
    })
  const archive = new Archive({ ...db, atomic }, 1000, null, 0)
  await archive.advance(30000)
  const saved = await head(archive)
  assert.equal(saved.year, 158)

  interrupt = true
  await assert.rejects(archive.advance(38000), (error) => error === failure)
  interrupt = false
  assert.deepEqual(await head(archive), saved)
  assert.equal(archive.due(), 31000)
  assert.equal(await archive.advance(38000, 2), 33000)
  const checkpoint = await head(archive)
  await archive.advance(38000)
  assert.deepEqual(checkpoint, advance(saved, 2))
  assert.deepEqual(JSON.parse(archive.replay(160)), checkpoint)
  assert.deepEqual(await head(archive), advance(saved, 6))
})

test('Interleaved archives honor a restored SQLite head even at the same year and seed', async (t) => {
  const left = database(':memory:')
  const right = database(':memory:')
  t.after(left.close)
  t.after(right.close)
  const a = new Archive(left, 1000, null, 0)
  const b = new Archive(right, 1000, null, 0)
  await a.advance(32000)
  await b.advance(32000)
  const original = await head(a)
  const restored = await head(b)
  restored.towns[0].name = 'Bluebell'
  const state = JSON.stringify(restored)
  right.sql('UPDATE head SET state=?', state)
  right.sql('UPDATE snapshots SET state=? WHERE year=?', state, restored.year)

  await b.advance(33000)
  await a.advance(33000)
  await a.advance(34000)
  await b.advance(34000)
  assert.deepEqual(await head(a), advance(original, 2))
  assert.deepEqual(await head(b), advance(restored, 2))
})

test('Replaying years on either side of an upgrade leaves the next live tick unchanged', async (t) => {
  const db = database(':memory:')
  t.after(db.close)
  const archive = new Archive(db, 1000, null, 0)
  await archive.advance(3000)
  const saved = await head(archive)
  assert.equal(JSON.parse(archive.replay(127)).oracle, undefined)
  assert.equal(JSON.parse(archive.replay(129)).year, 129)
  await archive.advance(4000)
  assert.deepEqual(await head(archive), advance(saved, 1))
})

test('A same-year restore while awaiting a proposal cannot be overwritten by its reply', async (t) => {
  const db = database(':memory:')
  t.after(db.close)
  const { promise, resolve } = Promise.withResolvers()
  const archive = new Archive(db, 1000, () => promise, 0)
  await archive.advance(3000)
  const pending = archive.advance(4000)
  const saved = await head(archive)
  assert.equal(saved.year, 131)
  saved.towns[0].name = 'Bluebell'
  db.sql('UPDATE head SET state=?', JSON.stringify(saved))
  resolve(null)
  assert.equal(await pending, 4000)
  assert.deepEqual(await head(archive), saved)
  await archive.advance(4000)
  assert.deepEqual(await head(archive), advance(saved, 1))
  assert.equal(db.sql('SELECT used FROM budget')[0].used, 1)
})

test('A snapshot with the wrong year cannot supply a historical response', (t) => {
  const db = database(':memory:')
  t.after(db.close)
  const archive = new Archive(db, 1000, null, 0)
  db.sql("UPDATE snapshots SET state = json_set(state, '$.year', 90) WHERE year=96")
  assert.throws(() => archive.replay(96), /Incomplete archive/)
  assert.throws(() => archive.replay(100), /Incomplete archive/)
})

import '../load-kernel.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { Archive, freshGenesis } from '../archive.js'
import { database } from '../database.js'
import { openrouter } from '../openrouter.js'
import { routerKey } from '../router-key.js'
import { chapterDraft } from './lore-fixture.js'

function transport(respond, writer) {
  return openrouter(
    'mock',
    async (url, init) => {
      assert.equal(url, 'https://openrouter.ai/api/v1/chat/completions')
      assert.equal(init.redirect, 'manual')
      assert.equal(init.headers.Authorization, 'Bearer mock')
      const answer = respond(JSON.parse(init.body))
      return Response.json({
        choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(answer) } }],
      })
    },
    writer,
  )
}

test('OpenRouter requires a local key, protects it, and maps legal action pairs and birth traits', async () => {
  await assert.rejects(routerKey({ PROV_OPENROUTER_FILE: 'data/missing-test.key' }), /OPENROUTER_API_KEY/)
  assert.equal(await routerKey({ OPENROUTER_API_KEY: ' mock\n' }), 'mock')
  const calls = []
  const decide = transport((body) => {
    calls.push(body)
    const fields = body.response_format.json_schema.schema.properties
    if (fields.action) return { action: fields.action.enum[1], speech: 'The rain comes to Edra.', god: 9 }
    return { name: fields.name.enum[0], target: fields.target.enum[0], portrait: 'Edra keeps the night.' }
  })
  const choice = {
    god: 2,
    prompt: 'A drought',
    actions: [
      { kind: 'teach', target: 1 },
      { kind: 'rain', target: 2 },
    ],
  }
  assert.deepEqual(await decide(choice), {
    god: 2,
    kind: 'rain',
    target: 2,
    speech: 'The rain comes to Edra.',
  })
  const birth = await decide({
    ...choice,
    god: -1,
    oracle: { name: ['Eira'] },
    actions: [{ kind: 'birth', target: 3 }],
  })
  assert.equal(birth.kind, 'birth')
  assert.equal(birth.name, 'Eira')
  assert.equal(birth.target, 3)
  assert.equal(await decide({ ...choice, prompt: 'a'.repeat(4096) }), null)
  assert.equal(calls.length, 2)
  assert.match(calls[0].messages[0].content, /whisper, promise and decline .* in private/)
  assert.doesNotMatch(calls[1].messages[0].content, /private letters/)
  for (const body of calls) {
    assert.equal(body.model, 'z-ai/glm-5.3-flash')
    assert.deepEqual(body.provider.max_price, { prompt: 0.15, completion: 0.5 })
    assert.equal(body.max_tokens, 1536)
    assert.equal(body.reasoning.effort, 'low')
    assert.equal(body.reasoning.exclude, true)
  }
})

for (const [writer, author, id] of [
  [undefined, 'GLM 5.3', 'z-ai/glm-5.3'],
  ['neon', 'Gemini 4 Neon', 'google/gemini-4-neon'],
]) {
  test(`Local clock publishes ${author} drafts after Haiku review and preserves old bylines on restart`, async (t) => {
    const db = database(':memory:')
    t.after(() => db.close())
    const calls = []
    const editor = transport((body) => {
      calls.push(body.model)
      assert.equal(body.reasoning.effort, body.model === 'z-ai/glm-5.3' ? 'high' : 'low')
      if (body.model === 'google/gemini-4-neon') {
        assert.deepEqual(body.provider.max_price, { prompt: 3, completion: 15 })
      }
      const { lore, review, stories } = JSON.parse(body.messages[1].content)
      if (review) {
        if (!Array.isArray(review)) {
          assert.equal(lore, undefined)
          assert.equal(review.paragraphs.length, 8)
          assert.ok(review.paragraphs.every((p) => p.records.length === 1))
        }
        return { issue: '', approved: true }
      }
      if (lore) return { ...chapterDraft(lore), author: 'Forged' }
      const { records } = stories[0]
      return {
        headline: records[0].title,
        ...Object.fromEntries(records.map((e) => ['event_' + e.id, e.title + '.'])),
      }
    }, writer)
    const start = () => new Archive({ ...db, editor }, 1000, null, 0)
    const a = start()
    await a.advance(31000)
    await a.advance(32000)
    await a.advance(100000)
    await a.advance(101000)
    const b = start()
    const read = (path) => b.read(new Request('http://test/api/' + path)).json()
    assert.equal((await read('lorebook')).chapter.author, 'Inkling')
    assert.equal((await read('lorebook?chapter=228')).chapter.author, author)
    const issue = await read('gazette?edition=160')
    assert.equal(issue.editions[0].articles[0].author, 'GLM 5.3 Flash')
    b.replay(173)
    assert.deepEqual(calls, [
      'z-ai/glm-5.3-flash',
      'anthropic/claude-haiku-5.5',
      id,
      'anthropic/claude-haiku-5.5',
    ])
  })
}

test('Hosted OpenRouter counts even a truncated Neon attempt without accepting the draft', async () => {
  const usage = []
  const model = openrouter(
    'mock',
    async (_, init) => {
      const body = JSON.parse(init.body)
      assert.equal(body.model, 'google/gemini-4-neon')
      assert.equal(body.reasoning.effort, 'low')
      return Response.json({
        usage: { prompt_tokens: 3800, completion_tokens: 16384 },
        choices: [{ finish_reason: 'length' }],
      })
    },
    'neon',
    (...tokens) => usage.push(tokens),
  )
  assert.equal(await model({ lore: { records: [] } }), null)
  assert.deepEqual(usage, [[3800, 16384]])
})

test('An inconsistent or malformed verdict never approves a draft', async () => {
  for (const verdict of [
    { approved: true, issue: 'The source names another town.' },
    { approved: 'true', issue: '' },
    { approved: true },
    { approved: false, issue: '' },
  ]) {
    const review = transport(() => verdict)
    assert.deepEqual(await review({ edition: 150, review: [{ id: 189 }] }), [])
    assert.deepEqual(await review({ lore: { records: [] }, review: { title: 'Test', paragraphs: [] } }), {
      approved: false,
    })
  }
})

test('A rejected second century stays private and returns for revision on a later live turn', async (t) => {
  const db = database(':memory:')
  t.after(() => db.close())
  const drafts = [],
    reviews = []
  const issue = 'Paragraph 1 attributes the victory to the wrong house.'
  const editor = transport(({ messages }) => {
    const { lore, review } = JSON.parse(messages[1].content)
    if (review) {
      reviews.push(review)
      return reviews.length === 2 ? { approved: false, issue } : { approved: true, issue: '' }
    }
    drafts.push(lore)
    return chapterDraft(lore, ['First', 'Private draft', 'Revised'][drafts.length - 1])
  }, 'neon')
  const start = () => new Archive({ ...db, editor, genesis: freshGenesis() }, 1000, null, 0)
  const read = (a) => a.read(new Request('http://test/api/lorebook')).json()
  const a = start()
  await a.advance(102000)
  await a.advance(103000)
  assert.equal((await read(a)).pending, undefined)
  await a.advance(204000)
  assert.deepEqual((await read(a)).pending, { since: 101, until: 200 })
  await a.advance(205000)
  await a.advance(220000)
  const b = start()
  b.replay(200)
  const page = await read(b)
  assert.deepEqual(page.contents, [{ since: 1, until: 100, title: 'First' }])
  assert.deepEqual(page.pending, {
    since: 101,
    until: 200,
    lastAttempt: { year: 205, reason: 'rejected' },
  })
  assert.doesNotMatch(JSON.stringify(page), /Private draft|wrong house/)
  assert.equal(b.read(new Request('http://test/api/lorebook?chapter=200')).status, 404)
  assert.equal(drafts.length, 2)
  assert.equal(reviews.length, 2)
  await b.advance(222000)
  await b.advance(223000)
  assert.deepEqual(drafts[2].revision, { issue, draft: chapterDraft(drafts[1], 'Private draft') })
  assert.equal(reviews[2].title, 'Revised')
  assert.doesNotMatch(JSON.stringify(reviews[2]), /Private draft|wrong house/)
  const published = await read(b)
  assert.deepEqual(
    published.contents.map((e) => e.title),
    ['First', 'Revised'],
  )
  assert.equal(published.pending, undefined)
  assert.equal(db.sql('SELECT * FROM lore_attempt').length, 0)
})

test('Oversized revision feedback falls back to the original assignment in one request', async () => {
  const calls = []
  const editor = transport(({ messages }) => {
    calls.push(JSON.parse(messages[1].content))
    return {}
  }, 'neon')
  await editor({ lore: { records: [], revision: { issue: 'x'.repeat(32768) } } })
  assert.deepEqual(calls, [{ lore: { records: [] } }])
})

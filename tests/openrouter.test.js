import '../load-kernel.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { Archive } from '../archive.js'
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

// Reuse the two fully reviewed GLM assignments without touching a world or buying new GLM calls.
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { openrouter } from '../openrouter.js'
import { routerKey } from '../router-key.js'
import { writeAssignedChapter } from '../lore-writer.js'

const root = 'artifacts/openrouter/'
const dir = root + 'neon/low/'
const read = (name) => JSON.parse(readFileSync(root + name + '.json', 'utf8'))
const original = read('world-27')
const assignments = [
  JSON.parse(original.messages[1].content).lore,
  read('evaluated/chapter-320').packet.lore,
]
const paid = process.argv.includes('--paid')
const key = paid ? await routerKey() : null
mkdirSync(dir, { recursive: true })

async function compare(lore) {
  const calls = []
  const editor = openrouter(
    key,
    async (url, init) => {
      const { model, messages, reasoning, max_tokens } = JSON.parse(init.body)
      const draft = model === 'google/gemini-4-neon'
      if (draft) {
        assert.equal(messages[0].content, original.messages[0].content)
        assert.deepEqual(JSON.parse(messages[1].content).lore, lore)
      } else {
        assert.equal(model, 'anthropic/claude-haiku-5.5')
        assert.ok(JSON.parse(messages[1].content).review.paragraphs.length)
      }
      const file = dir + lore.until + (draft ? '-draft' : '-fact-check') + '.json'
      const request = { model, messages, reasoning, max_tokens }
      let record
      if (existsSync(file)) {
        record = JSON.parse(readFileSync(file, 'utf8'))
        assert.deepEqual(record.request, request)
      } else {
        if (!paid) throw Error('Missing recorded response for ' + file)
        const start = Date.now()
        const result = await fetch(url, init)
        if (!result.ok) throw Error('OpenRouter HTTP ' + result.status)
        const { id, provider, usage, choices } = await result.json()
        const { finish_reason, message } = choices[0]
        record = {
          request,
          id,
          provider,
          ms: Date.now() - start,
          usage,
          finish_reason,
          content: message.content,
        }
        writeFileSync(file, JSON.stringify(record, null, 2) + '\n', { flag: 'wx', mode: 0o600 })
      }
      const { provider, ms, usage, finish_reason, content } = record
      assert(Number.isFinite(usage.cost))
      calls.push({
        model,
        provider,
        ms,
        input: usage.prompt_tokens,
        output: usage.completion_tokens,
        cost: usage.cost,
        finish_reason,
      })
      console.log(lore.until, calls.at(-1))
      return Response.json({ usage, choices: [{ finish_reason, message: { content } }] })
    },
    'neon',
  )
  let chapter
  try {
    chapter = await writeAssignedChapter(lore, editor)
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error
    console.log(lore.until, 'Invalid JSON')
  }
  const status = chapter ? 'approved' : calls.length === 2 ? 'review failed' : 'draft failed'
  return { until: lore.until, status, cost: calls.reduce((sum, c) => sum + c.cost, 0), calls }
}
const results = await Promise.all(assignments.map(compare))
console.table(results.map(({ until, status, cost }) => ({ until, status, cost })))
writeFileSync(dir + 'fact-check-results.json', JSON.stringify(results, null, 2) + '\n')

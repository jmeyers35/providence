// Same-state comparison. Reconstruct the public years first, then request independent proposals.
import '../load-kernel.js'
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { proposal, tick } from '../public/kernel.js'
import { cleanDecision } from '../public/engine.js'
import { headlines } from '../public/chronicle.js'
import { writeEdition } from '../newsroom.js'
import { writeChapter } from '../lore-writer.js'
import { openrouter } from '../openrouter.js'
import { routerKey } from '../router-key.js'

const paid = process.argv.includes('--paid')
const key = paid ? await routerKey() : null
const sources = 'artifacts/openrouter/'
const dir = sources + 'evaluated/'
mkdirSync(dir, { recursive: true })
function save(path, data) {
  writeFileSync(path, JSON.stringify(data, null, 2) + '\n', { flag: 'wx' })
}
const read = (path) => JSON.parse(readFileSync(path, 'utf8'))
async function source(name, query) {
  const path = sources + name + '.json'
  if (!existsSync(path) && paid) {
    const url = 'https://providence-atlas.jacobmeyers065.workers.dev/api/' + name + '?' + query
    const response = await fetch(url, { signal: AbortSignal.timeout(15000) })
    if (!response.ok) throw Error('Cannot read ' + name)
    save(path, await response.json())
  }
  return read(path)
}
const { initial, tape } = await source('ledger', 'start=167&until=327')
const { records, editions } = await source('gazette', 'since=167&until=327')
const { chapter: previous } = await source('lorebook', 'chapter=256')
assert.equal(initial.year, 167)
assert.equal(tape.length, 160)
let state = JSON.stringify(initial)
const turns = []
for (const [i, decisions] of tape.entries()) {
  const year = 168 + i
  if (decisions.length) turns.push({ year, choice: proposal(state), original: decisions[0] })
  state = tick(state, 1, decisions, 32).state
  const fields = ({ id, title, text }) => [id, title, text]
  const events = (all) => all.filter((e) => e.year === year).map(fields)
  assert.deepEqual(events(JSON.parse(state).events), events(records))
}
assert.equal(turns.length, 26)
const calls = []
let stopped = false
function editor(label) {
  async function run(packet) {
    const name = label + (packet.review ? '-review' : '')
    const path = dir + name + '.json'
    if (existsSync(path)) {
      const row = read(path)
      assert.deepEqual(row.packet, JSON.parse(JSON.stringify(packet)))
      calls.push(row)
      return row.reply
    }
    if (!paid || stopped) throw Error('No response recorded for ' + name)
    const row = { name, packet }
    const call = openrouter(key, async (url, init) => {
      row.model = JSON.parse(init.body).model
      const response = await fetch(url, init)
      row.status = response.status
      if (!response.ok) {
        stopped = true
        return response
      }
      const { usage, provider, choices } = await response.clone().json()
      if (packet.review && choices?.[0]?.finish_reason === 'stop') {
        try {
          row.issue = JSON.parse(choices[0].message.content).issue
        } catch {}
      }
      row.provider = provider
      row.finish = choices?.[0]?.finish_reason
      row.input = usage?.prompt_tokens
      row.output = usage?.completion_tokens
      row.cost = usage?.cost
      return response
    })
    const start = Date.now()
    try {
      row.reply = await call(packet)
    } catch (error) {
      row.error = error.name
      row.reply = null
    }
    row.ms = Date.now() - start
    save(path, row)
    calls.push(row)
    console.log(name, row.status, row.finish, row.output, row.cost, row.ms, row.error ?? '')
    if (stopped) throw Error('Provider error. Stopped trial.')
    return row.reply
  }
  const { chapterAuthor, articleAuthor } = openrouter(key)
  return Object.assign(run, { chapterAuthor, articleAuthor })
}

async function council({ year, choice, original }) {
  const reply = await editor('turn-' + year)(choice)
  return { year, original, decision: reply && cleanDecision(choice, reply) }
}
async function issue(year) {
  const candidates = headlines(records.filter((e) => e.year > year - 10 && e.year <= year))
  const original = editions.find((e) => e.year === year)
  const result = await writeEdition(year, candidates, editor('issue-' + year))
  return { year, original, result }
}
async function chapter() {
  const era = records.filter((e) => e.year >= 257 && e.year <= 320)
  return writeChapter({ since: 257, until: 320, records: era, previous }, editor('chapter-320'))
}
async function control(reversed) {
  const { articles } = editions.find((e) => e.year === 300)
  const article = structuredClone(articles[0])
  if (reversed) article.sentences[1].text = 'Selka took Voss from Senna of House Crane.'
  article.records = article.sentences.map(({ event }) => {
    const { id, year, title, text } = records.find((e) => e.id === event)
    return { id, year, title, facts: text }
  })
  const ids = await editor(reversed ? 'reversed' : 'accurate')({ edition: 300, review: [article] })
  return { reversed, ids }
}
// At most 26 turns, four two-call issues, one two-call chapter and two control reviews.
const decisions = [],
  issues = [],
  controls = []
let book
const jobs = [
  () =>
    chapter().then((value) => {
      book = value
    }),
  ...[300, 290, 310, 320].map((year) => () => issue(year).then((value) => issues.push(value))),
  ...[true, false].map((reversed) => () => control(reversed).then((value) => controls.push(value))),
  ...turns.reverse().map((turn) => () => council(turn).then((value) => decisions.push(value))),
]
async function worker() {
  while (jobs.length && !stopped) await jobs.shift()()
}
await Promise.all([worker(), worker(), worker()])
if (stopped) throw Error('Incomplete trial')
const ordered = (rows) => rows.sort((a, b) => a.year - b.year)
const summary = {
  requests: calls.length,
  cost: calls.every((row) => Number.isFinite(row.cost))
    ? calls.reduce((n, row) => n + row.cost, 0)
    : null,
  decisions: ordered(decisions),
  issues: ordered(issues),
  controls,
  book,
  rejected: calls.filter((row) => row.issue).map(({ name, issue }) => ({ name, issue })),
}
writeFileSync(dir + 'summary.json', JSON.stringify(summary, null, 2) + '\n')
console.log({
  requests: summary.requests,
  cost: summary.cost,
  accepted: decisions.filter((d) => d.decision).length,
  articles: issues.filter((i) => i.result.editor === 'writer').length,
  controls,
  chapter: book?.title,
})

import test from 'node:test'
import assert from 'node:assert/strict'
import { preview, recordedOpening } from '../research/historian.js'
import { chapters, headlines } from '../public/chronicle.js'
import { writeEdition } from '../newsroom.js'
import { compare } from '../public/compare.js'
import { Archive } from '../archive.js'
import { database } from '../database.js'
import { inkling } from '../inference.js'

const genesis = recordedOpening()
function setup(t, extra = {}) {
  const db = database(':memory:')
  t.after(() => db.close())
  const archive = new Archive({ ...db, ...extra }, 1000, null, 0)
  return { archive, db }
}
const request = (path) => new Request('http://test/api/' + path)
const read = (a, path) => a.read(request(path)).json()

test('The Rill story crosses windows and restarts. An explicit answer connects prayer to act', async (t) => {
  const { archive: a, db } = setup(t, { genesis })
  const old = await read(a, 'gazette?since=164&until=180')
  const root = old.records.find((e) => e.id === 301).story
  const b = new Archive(db, 1000, null, 0)
  const narrow = await read(b, 'gazette?since=207&until=208')
  assert.equal(narrow.records.find((e) => e.id === 367).story, root)
  const story = await read(b, 'gazette?event=367&until=208')
  for (const id of [301, 357, 359, 361, 367]) assert(story.some((e) => e.id === id && e.story === root))
  assert(story.every((e, i) => e.year <= 208 && (!i || story[i - 1].id < e.id)))
  const answer = story.find((e) => e.id === 359)
  assert.equal(answer.cause, 301)
  assert.equal(answer.act, 357)
  const page = await read(b, 'gazette?since=164&until=228')
  const [lead] = headlines(page.records)
  assert.equal(lead.lead.id, 357)
  assert.equal(lead.lead.speaker, 'Vael')
  assert.equal(lead.lead.cause, null)
  assert.equal(
    lead.lead.speech,
    "By Vael's oath, lift the banner: the frontier bows, Kelmar endures, and humiliation becomes conquest.",
  )
  assert.match(lead.lead.text, /Rill receives six years/)
  assert.equal(lead.events.filter((e) => e.type === 'war' && e.cause === 357).length, 2)
  assert.deepEqual(await read(a, 'gazette?event=367&until=204'), [])
  const follows = new Set(['story:' + root, 'god:1', 'person:15', 'house:1:Heron', 'realm:1'])
  const before = db.sql('SELECT * FROM head')
  const matches = headlines(page.records, follows)
  assert.equal(matches.filter((s) => s.personal && s.story === root).length, 1)
  assert.deepEqual(db.sql('SELECT * FROM head'), before)
  const edition = await read(a, 'gazette?since=200&until=210')
  assert.equal(edition.editions[0].leads[0], 357)
  await b.advance(100000)
  assert.deepEqual(await read(b, 'gazette?since=200&until=210'), edition)
  assert(edition.records.every((e) => e.year <= 210))
  for (const query of ['until=329', 'since=-1', 'event=-2', 'event=1&before=NaN'])
    assert.equal(b.read(request('gazette?' + query)).status, 400)
  assert.equal(b.read(new Request(request('gazette'), { method: 'POST' })).status, 405)
})

test('Shared identities do not invent causes, substitute a successor or relabel an earlier faith', () => {
  const w = {
    gods: [{ id: 0, uid: 9, name: 'First' }],
    realms: [{ id: 1, leader: 5 }],
    faiths: { Old: { name: 'Old', origin: { id: 20 } } },
  }
  const [death, birth, act, split, crown] = chapters(
    [
      { id: 40, god: 0, type: 'death', uid: 9, faith: 'Old' },
      { id: 41, god: 0, type: 'birth', uid: 10, faith: 'Second' },
      { id: 42, god: 0, type: 'divine', speech: 'My word.' },
      { id: 43, type: 'schism', previous: 'Old', faith: 'Branch' },
      { id: 44, type: 'crown', realm: 1, person: 6 },
    ],
    w,
    w,
    () => null,
  )
  assert(death.tags.includes('god:9'))
  assert(!birth.tags.includes('god:9'))
  assert(act.tags.includes('god:10'))
  assert.equal(act.speaker, 'Second')
  assert.notEqual(act.story, birth.story)
  assert(split.tags.includes('faith:20') && split.tags.includes('faith:43'))
  assert(crown.tags.includes('person:5') && crown.tags.includes('person:6'))
  const repeat = (type) => [1, 2, 3].map((id) => ({ type, id, site: 0, story: id, tags: [] }))
  assert.equal(headlines(repeat('war')).length, 1)
  assert.deepEqual(headlines(repeat('trade')), [])
})

test('Published issues have independent ten-year cutoffs across batches and restarts', async (t) => {
  const { archive, db } = setup(t, { genesis })
  const current = await read(archive, 'gazette?edition=latest')
  assert.equal(current.until, 220)
  assert.equal(current.since, 210)
  assert.deepEqual(current.years.slice(0, 3), [220, 210, 200])
  assert.equal((await read(archive, 'gazette?edition=210')).editions[0].leads[0], 357)
  await archive.advance(77000)
  const issue = await read(new Archive(db, 1000, null, 0), 'gazette?edition=220')
  assert.deepEqual(issue.records, current.records)
  assert.deepEqual(issue.editions, current.editions)
  assert.equal(issue.next, 230)
  assert.equal(db.sql('SELECT COUNT(*) AS count FROM editions')[0].count, 30)
  assert.deepEqual(
    db.sql('SELECT year FROM snapshots WHERE year>228').map((r) => r.year),
    [256, 288],
  )
  assert.equal(archive.read(request('gazette?edition=310')).status, 400)
})

test('Inkling drafts and separately reviews each issue. Retries and readers never spend again', async (t) => {
  let calls = 0,
    usage = 0
  const editor = inkling(
    { PROV_LLM: 'inkling', PROV_TINKER_KEY: 'mock' },
    async (_, options) => {
      calls++
      const messages = JSON.parse(options.body).messages
      const { stories, review, edition } = JSON.parse(messages[1].content)
      assert([160, 180].includes(edition))
      assert.equal((stories ?? review).length, 1)
      const answer = stories
        ? stories.map(({ id, records }) => ({
            id,
            headline: records[0].title,
            sentences: [{ event: id, text: records[0].title + '.' }],
          }))
        : review.map((a) => a.id)
      return Response.json({
        usage: { prompt_tokens: 70, completion_tokens: 9 },
        choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(answer) } }],
      })
    },
    (a, b) => (usage += a + b),
  )
  const { archive, db } = setup(t, { editor })
  await archive.advance(31000)
  await Promise.all([archive.advance(32000), archive.advance(32000)])
  const resumed = new Archive({ ...db, editor }, 1000, null, 0)
  const { editions } = await read(resumed, 'gazette?edition=160')
  assert.equal(editions[0].editor, 'writer')
  assert.equal(editions[0].articles.length, 1)
  assert.equal(editions[0].leads.length, 4)
  assert.equal(usage, 158)
  assert.equal(calls, 2)
  db.sql('UPDATE budget SET used=52,day=0')
  let decisions = 0
  const both = new Archive(
    { ...db, editor },
    1000,
    () => {
      decisions++
      return null
    },
    0,
  )
  await both.advance(51000)
  await both.advance(52000)
  assert.equal(decisions, 1)
  assert.equal((await read(both, 'gazette?edition=180')).editions[0].editor, 'writer')
  assert.equal(calls, 4)
})

test('Original prose must survive source checks and a fresh semantic review', async (t) => {
  const { archive } = setup(t, { genesis })
  const candidates = archive.historian.candidates(210)
  const lead = {
    id: 357,
    headline: 'Rill gains six years under Vael’s banner',
    sentences: [
      { event: 357, text: 'Vael raised a banner in Rill in 204.' },
      { event: 361, text: 'Veyra took Yorren from Kelmar.' },
      { event: 367, text: 'Pere of House Heron took Cael from Kelmar in 208.' },
    ],
  }
  const author = (article, verdict = [357]) =>
    writeEdition(210, candidates, async (packet) => {
      if (packet.stories) {
        assert(!JSON.stringify(packet.stories).includes('Kelmar endures'))
        return [article]
      }
      return verdict
    })
  assert.deepEqual((await author(lead)).articles, [lead])
  for (const answer of [null, [], [1], [357, 357], { approved: true }]) {
    assert.equal((await author(lead, answer)).editor, 'digest')
  }
  for (const bad of [
    'Vael blessed Atlantis.',
    'Vael hoped to win Rill.',
    'Vael sent 90 years of rain.',
    'Vael said “Victory”.',
    '<i>Rill</i>',
    'Kelmar endures.',
  ]) {
    const result = await author({ ...lead, sentences: [{ event: 357, text: bad }] })
    assert.equal(result.editor, 'digest', bad)
  }
  assert.equal(
    (await author({ ...lead, sentences: [lead.sentences[0], lead.sentences[0]] })).editor,
    'digest',
  )
  assert.equal((await author({ ...lead, headline: 'Zelda saves Rill' })).editor, 'digest')
  assert.equal(
    (
      await author({
        ...lead,
        sentences: [lead.sentences[0], { event: 370, text: 'Ione teaches Mirea.' }],
      })
    ).editor,
    'digest',
  )
  const reversed = {
    ...lead,
    sentences: [lead.sentences[0], { event: 361, text: 'Kelmar took Yorren from Veyra.' }],
  }
  assert.equal((await author(reversed, [])).editor, 'digest')
})

test('Verify every year and the end state before forking at Vael’s decision, without mutation', async (t) => {
  const { archive: a } = setup(t, { genesis })
  const packet = await read(a, 'ledger?start=203&until=208')
  const events = await read(a, 'events?since=203&until=208')
  const end = await read(a, 'world?year=208')
  const result = compare(packet, events, end, 357)
  assert.equal(result.ranked.kind, 'banner')
  assert.equal(result.ranked.target, 'Rill')
  assert.deepEqual(result.ranked.changes, [])
  assert.equal(result.abstain.kind, 'wait')
  assert.deepEqual(result.abstain.changes, [
    { town: 'Yorren', recorded: 'Veyra', alternate: 'Yorrenon' },
    { town: 'Cael', recorded: 'Veyra', alternate: 'Kelmar' },
  ])
  assert.equal(packet.initial.year, 203)
  assert.deepEqual(end, await read(a, 'world?year=208'))
  assert.throws(() => compare(packet, events.slice(1), end, 357), /diverged/)
  assert.throws(() => compare(packet, events, { ...end, serial: 1 }, 357), /diverged/)
  packet.tape[0][0].speech = 'Invented speech'
  assert.throws(() => compare(packet, events, end, 357), /diverged/)
})

test('An interrupted edit recovers one digest and a late answer cannot replace it', async (t) => {
  let release,
    calls = 0
  const editor = ({ stories }) => {
    calls++
    return new Promise((resolve) => {
      release = () => resolve(stories.slice(0, 4).map((s) => s.id))
    })
  }
  const { archive, db } = setup(t, { editor })
  await archive.advance(31000)
  const pending = archive.advance(32000)
  assert.equal(calls, 1)
  const resumed = new Archive({ ...db, editor }, 1000, null, 32000)
  const edition = await read(resumed, 'gazette?since=128&until=160')
  assert.equal(edition.editions[0].editor, 'digest')
  release()
  await pending
  await resumed.advance(32000)
  assert.deepEqual(await read(resumed, 'gazette?since=128&until=160'), edition)
  assert.equal(calls, 1)
})

test('Recorded Inkling responses preserve the Ilia article and omit rejected briefs', async () => {
  const open = await preview('research')
  const page = await open(request('gazette?edition=150')).json()
  const [issue] = page.editions
  assert.deepEqual(
    issue.articles.map((a) => a.id),
    [189, 176],
  )
  const lead = issue.articles[0]
  assert.equal(lead.headline, 'Ilia short of grain rations')
  assert.deepEqual(
    lead.sentences.map((s) => s.event),
    [189, 190, 196],
  )
  assert.match(lead.sentences[0].text, /36%/)
  assert.match(lead.sentences[2].text, /753 rations/)
  assert.equal(issue.leads.length, 4)
})

test('Upgrading the publication schedule retains published coverage and fills in missing decades', async (t) => {
  const { db } = setup(t, { genesis })
  db.sql('DELETE FROM editions')
  db.sql('INSERT INTO editions VALUES(224,?)', JSON.stringify({ editor: 'model', leads: [357] }))
  const archive = new Archive(db, 1000, null, 0)
  const latest = await read(archive, 'gazette?edition=latest')
  assert.equal(latest.until, 224)
  assert.equal(latest.since, 192)
  assert.deepEqual(latest.years.slice(0, 3), [224, 220, 210])
  assert.equal((await read(archive, 'gazette?edition=210')).next, 220)
})

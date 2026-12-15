import { recordedOpening } from './historian.js'
import { create, advance, awaken, batch } from '../public/engine.js'
import { chapters, headlines } from '../public/chronicle.js'
import { database } from '../database.js'
import { Archive } from '../archive.js'
import assert from 'node:assert/strict'

const db = database(':memory:')
const archive = new Archive({ ...db, genesis: recordedOpening() }, 300000, null)
const { records } = await archive.read(new Request('http://test/api/gazette?since=128&until=228')).json()
assert(records.find((e) => e.id === 357)?.story === 274)
db.close()
const runs = [714, 1, 42, 57, 926].map((seed) => {
  const world = awaken(advance(create(seed), 128))
  const roots = new Map(),
    events = []
  for (let n = 0; n < 27; n++) {
    const opening = { ...world }
    const rows = batch(world, 32)
    const indexed = chapters(
      rows.flatMap((row) => row.events),
      opening,
      world,
      (id) => roots.get(id),
    )
    for (const e of indexed) roots.set(e.id, e.story)
    events.push(...indexed)
  }
  assert.equal(world.year, 992)
  assert(events.length > 500)
  return events
})

function pages(events, span, start, end) {
  const issues = []
  for (let until = Math.ceil((start + span) / span) * span; until <= end; until += span) {
    const rows = events.filter((e) => e.year > until - span && e.year <= until)
    const selected = headlines(rows).slice(0, 4)
    assert.equal(new Set(selected.map((s) => s.story)).size, selected.length)
    issues.push({
      until,
      selected,
      events: rows.length,
      develops: selected[0]?.events.some((e) => e.cause === selected[0].lead.id),
      lag: selected.map((s) => until - s.lead.year),
    })
  }
  return issues
}
function pct(rows, pred) {
  return (100 * rows.filter(pred).length) / rows.length
}
function spread(groups, pred) {
  const scores = groups.map((g) => pct(g, pred)).sort((a, b) => a - b)
  return [scores[2], scores[0], scores[4]].map((n) => n.toFixed(1)).join('/')
}
const spans = [10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 32]
console.log(
  'years,issues per seed,3+ stories % median/min/max,lead has effect % median/min/max,mean lag minutes,recorded 3+/total,recorded lead with effect',
)
for (const span of spans) {
  const groups = runs.map((events) => pages(events, span, 128, 992))
  const actual = pages(records, span, 128, 228)
  const full = (i) => i.selected.length >= 3
  const lags = groups.flatMap((g) => g.flatMap((i) => i.lag))
  console.log(
    [
      span,
      groups[0].length,
      spread(groups, full),
      spread(groups, (i) => i.develops),
      ((lags.reduce((a, b) => a + b, 0) * 5) / lags.length).toFixed(1),
      actual.filter(full).length + '/' + actual.length,
      actual.filter((i) => i.develops).length,
    ].join(','),
  )
}
for (const span of [10, 12, 14, 15, 16, 18, 20, 32]) {
  for (const i of pages(records, span, 128, 228).filter((i) => i.until >= 204 && i.until - span < 208)) {
    console.log(
      span,
      i.until,
      i.selected.map((s) => s.lead.title).join(' | '),
      'lead effects',
      i.selected[0]?.events.filter((e) => e.cause === i.selected[0].lead.id).map((e) => e.id),
    )
  }
}

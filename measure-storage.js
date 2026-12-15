import './load-kernel.js'
import assert from 'node:assert/strict'
import { database } from './database.js'
import { Archive } from './archive.js'

// Count all SQLite pages, including unused space. Exclude transient WAL and journals.
const db = database(':memory:')
const archive = new Archive(db, 1000, null, 0)
for (let i = 1; i <= 80; i++) await archive.advance(i * 128000)
const [head] = db.sql('SELECT year,length(cast(state AS blob)) bytes FROM head')
const [summary] = db.sql(
  'SELECT count(*) years,avg(length(cast(events AS blob))) eventBytes FROM history',
)
const [snapshots] = db.sql('SELECT count(*) count,avg(length(cast(state AS blob))) bytes FROM snapshots')
const { page_count } = db.sql('PRAGMA page_count')[0]
const { page_size } = db.sql('PRAGMA page_size')[0]
assert.equal(head.year, 10368)
assert.equal(summary.years, head.year + 1)
assert.equal(snapshots.count, 325)
const bytes = page_count * page_size
console.log({
  head,
  summary,
  snapshots,
  bytes,
  forecastMB: ((bytes / summary.years) * 288 * 365) / 1e6,
})
db.close()

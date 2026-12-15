import './load-kernel.js'
import { mkdirSync, writeFileSync } from 'node:fs'
import { Archive } from './archive.js'
import { database } from './database.js'
import { DatabaseSync } from 'node:sqlite'
import assert from 'node:assert/strict'

// Build the opening chronicle from the same seed and engine as the local server.
// An explicit offline export may replace genesis on the first production deploy.
const db = database(':memory:')
new Archive(db, 300000, null, 0)
mkdirSync('artifacts', { recursive: true })
let seed = {
  history: JSON.stringify(db.sql('SELECT year,events,decisions FROM history')),
  snapshots: JSON.stringify(db.sql('SELECT year,state FROM snapshots')),
}
if (process.env.PROV_OPENING) {
  const origin = new DatabaseSync(process.env.PROV_OPENING, { readOnly: true })
  const head = origin.prepare('SELECT year,state FROM head').get()
  const history = origin.prepare('SELECT year,events,decisions FROM history ORDER BY year').all()
  const snapshots = origin
    .prepare('SELECT year,state FROM snapshots WHERE year<? ORDER BY year')
    .all(head.year)
  assert.equal(history.length, head.year + 1)
  snapshots.push(head)
  seed = { history: JSON.stringify(history), snapshots: JSON.stringify(snapshots) }
  const check = database(':memory:')
  const archive = new Archive({ ...check, genesis: seed }, 300000, null, 0)
  assert.deepEqual(JSON.parse(archive.replay(head.year)), JSON.parse(head.state))
  for (const row of history)
    assert.deepEqual(
      JSON.parse(archive.replay(row.year)).events.filter((e) => e.year === row.year),
      JSON.parse(row.events),
    )
  console.log('Verified public opening through year', head.year)
  origin.close()
  check.close()
}
writeFileSync('artifacts/genesis.json', JSON.stringify(seed))
db.close()

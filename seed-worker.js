import './load-kernel.js'
import { mkdirSync, writeFileSync } from 'node:fs'
import { enableDiplomacy } from './public/engine.js'
import { Archive, freshGenesis } from './archive.js'
import { database } from './database.js'
import { DatabaseSync } from 'node:sqlite'
import assert from 'node:assert/strict'

// Only a new Durable Object imports this opening. Existing timelines keep their own history.
mkdirSync('artifacts', { recursive: true })
let seed = freshGenesis()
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
  assert.deepEqual(JSON.parse(archive.replay(head.year)), enableDiplomacy(JSON.parse(head.state)))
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

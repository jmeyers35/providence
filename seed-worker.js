import { mkdirSync, writeFileSync } from 'node:fs'
import { Archive } from './archive.js'
import { database } from './database.js'

// Build the opening chronicle from the same seed and engine as the local server.
// Never open an existing world or invoke inference during a build.
const db = database(':memory:')
new Archive(db, 300000, null, 0)
mkdirSync('artifacts', { recursive: true })
const seed = {
  history: JSON.stringify(db.sql('SELECT year,events,decisions FROM history')),
  snapshots: JSON.stringify(db.sql('SELECT year,state FROM snapshots')),
}
writeFileSync('artifacts/genesis.json', JSON.stringify(seed))
db.close()

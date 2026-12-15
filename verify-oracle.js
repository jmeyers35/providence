import './load-kernel.js'
import { Archive } from './archive.js'
import { database } from './database.js'
import { localDecide } from './local-model.js'
import { readLedger } from './public/accounts.js'
import { writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'

const db = database(':memory:')
const live = new Archive(db, 1000, localDecide, 0)
try {
  let newGod
  for (let year = 129; year <= 156; year++) {
    await live.advance((year - 128) * 1000)
    const d = JSON.parse(db.sql('SELECT decisions FROM history WHERE year=?', year)[0].decisions)
    if (d.length) console.log(year, d)
    if (year === 133) {
      const w = JSON.parse(live.replay(year))
      newGod = w.gods[3]
      assert.equal(newGod.source, 'model')
      assert.equal(newGod.born, year)
    }
  }
  const captured = await live.read(new Request('http://localhost/api/ledger?start=128')).json()
  const replay = readLedger(captured)
  const state = JSON.parse(db.sql('SELECT state FROM head')[0].state)
  assert.deepEqual(JSON.parse(live.replay(state.year)), state)
  assert.equal(state.gods[3].uid, newGod.uid)
  assert.deepEqual(
    replay.at(-1).events,
    state.events.filter((e) => e.year === state.year),
  )
  if (process.argv[2]) writeFileSync(process.argv[2], JSON.stringify(captured.tape, null, 2) + '\n')
  console.log('New god, exact decisions and ledger verified')
} finally {
  db.close()
}

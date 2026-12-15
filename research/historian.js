import '../load-kernel.js'
import { existsSync, readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { Archive } from '../archive.js'
import { database } from '../database.js'
import { writeEdition } from '../newsroom.js'
import { period } from '../public/chronicle.js'
import { create, step, upgrade, industrialize, awaken } from '../public/engine.js'

export function recordedOpening() {
  const tape = JSON.parse(readFileSync(new URL('./historian-tape.json', import.meta.url)))
  const world = create(714)
  const history = [],
    snapshots = []
  for (let year = 0; year <= 228; year++) {
    const decisions = tape.filter((row) => row.year === year).map((row) => row.decision)
    if (year) step(world, decisions)
    if (year === 135) upgrade(world)
    if (year === 149) industrialize(world)
    if (year === 159) awaken(world)
    history.push({ year, events: world.events.filter((e) => e.year === year), decisions })
    if (year % 32 === 0 || [135, 149, 159, 228].includes(year))
      snapshots.push({ year, state: JSON.stringify(world) })
  }
  return { history: JSON.stringify(history), snapshots: JSON.stringify(snapshots) }
}

export async function preview(directory = 'artifacts') {
  const archive = new Archive({ ...database(':memory:'), genesis: recordedOpening() }, 300000, null)
  for (let year = period; year <= 228; year += period) {
    const path = directory + '/gazette-' + year + '.json'
    if (year !== 150 && !existsSync(path)) continue
    const { responses } = JSON.parse(
      readFileSync(existsSync(path) ? path : new URL('./gazette-150.json', import.meta.url)),
    )
    const plan = await writeEdition(
      year,
      archive.historian.candidates(year),
      (packet) => {
        const saved = responses[packet.review ? 1 : 0]
        assert.deepEqual(packet, saved.packet, 'Recorded Inkling input does not match this issue')
        return saved.reply
      },
      { includeBriefs: responses[0].packet.stories.length > 1 },
    )
    archive.sql(
      'UPDATE editions SET plan=? WHERE year=?',
      JSON.stringify({ since: year - period, ...plan }),
      year,
    )
  }
  return (request) => archive.read(request)
}

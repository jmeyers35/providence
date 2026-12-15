import { create, step, upgrade, industrialize, awaken } from '../public/engine.js'

// A separate seeded history makes it possible to explore centuries without advancing the live clock.
export function studyArchive(markets = false, seed = 2, tape = null) {
  const w = create(tape ? 714 : markets ? seed : 1)
  const snapshots = new Map([[0, structuredClone(w)]])
  const records = []
  function advance(frame) {
    step(frame, tape?.[frame.year - 128] ?? [])
    if (frame.year === 128) tape ? awaken(frame) : upgrade(frame)
    if (markets && frame.year === 148) industrialize(frame)
  }
  while (w.year < (tape ? 900 : 300)) {
    advance(w)
    records.push(...w.events.filter((e) => e.year === w.year))
    if (w.year % 16 === 0) snapshots.set(w.year, structuredClone(w))
  }
  function year(n) {
    const frame = structuredClone(snapshots.get(n - (n % 16)))
    while (frame.year < n) {
      advance(frame)
    }
    return frame
  }
  return { head: w, year, records }
}

import '../load-kernel.js'
import { create, batch, upgrade, industrialize, awaken } from '../public/engine.js'

export function studyArchive(markets = false, seed = 2, tape = null) {
  const w = create(tape ? 714 : markets ? seed : 1)
  const snapshots = new Map([[0, structuredClone(w)]])
  const records = []
  const upgrades = new Map([[128, tape ? awaken : upgrade]])
  if (markets) upgrades.set(148, industrialize)

  function run(frame, end, capture) {
    while (frame.year < end) {
      const decisions = tape?.[frame.year - 128] ?? []
      const limit = Math.min(end, frame.year + 128)
      let until = frame.year + 1
      if (!decisions.length)
        while (until < limit && !upgrades.has(until) && !tape?.[until - 128]?.length) until++
      const rows = batch(frame, until - frame.year, decisions, 16)
      upgrades.get(frame.year)?.(frame)
      if (!capture) continue
      for (const row of rows) {
        records.push(...row.events)
        if (row.snapshot) snapshots.set(row.year, row.snapshot)
      }
      if (upgrades.has(frame.year)) snapshots.set(frame.year, structuredClone(frame))
    }
    return frame
  }

  run(w, tape ? 900 : 300, true)
  function year(n) {
    return run(structuredClone(snapshots.get(n - (n % 16))), n, false)
  }
  return { head: w, year, records }
}

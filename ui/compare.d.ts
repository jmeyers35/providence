import type { ChronicleEvent, World } from './engine.js'
export type Outcome = {
  kind: string
  target: string
  populationDelta: number
  invalid: number[]
  changes: { town: string; recorded: string; alternate: string }[]
}
export function compare(
  packet: unknown,
  records: ChronicleEvent[],
  end: World,
  eventId: number,
): { ranked: Outcome; abstain: Outcome; start: number; until: number }

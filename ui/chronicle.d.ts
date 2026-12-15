import type { ChronicleEvent } from './engine.js'
export type Chapter = ChronicleEvent & {
  story: number
  tags: string[]
  speaker?: string
  speech?: string
  act?: number
}
export type Story = { story: number; lead: Chapter; events: Chapter[]; personal: boolean }
export function headlines(records: Chapter[], interests?: Set<string>): Story[]
export const period: number

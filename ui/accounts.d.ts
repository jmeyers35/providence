import type { ChronicleEvent, Realm, Town, World } from './engine.js'

export type Balances = Pick<Town, 'id' | 'name' | 'pop' | 'food'> & {
  reserve: number
  cash?: number
  debt?: number
  timber?: number
  tools?: number
  price?: number
  woodPrice?: number
  toolPrice?: number
  harvest?: number
  exports?: number
  imports?: number
  trade?: number
  logged?: number
  forged?: number
  alms?: number
  gdp?: number
  realGdp?: number
  netTrade?: number
  gini?: number
  wage?: number
  realWage?: number
  unrest?: number
  temple?: number
  reserves?: number
  deposits?: number
  loans?: number
  loss?: number
}
export interface LedgerRow {
  year: number
  towns: (Balances & {
    realm: number
    creditor?: number | null
    due?: number | null
    specialty?: string
    forge?: Town['market']['forge']
    households?: {
      groups: [population: number, wealth: number][]
      workers: number
      earnings: number
      unrest: number
    }
    bank?: {
      reserves: number
      loans: number
      deposits: number
      equity: number
      loss: number
      issued: number
      rate: number
    }
    funding?: { bank: number; amount: number }[]
  })[]
  all: Balances
  realms: Pick<Realm, 'id' | 'name' | 'color'>[]
  shipments: {
    from: number
    to: number
    good: 'timber' | 'grain' | 'tools' | 'ore' | 'charcoal' | 'iron'
    units: number
    value: number
    credit: number
    faith?: never
  }[]
  gifts: {
    from: number
    to: number
    value: number
    faith: string
    good?: never
    units?: never
    credit?: never
  }[]
  events: ChronicleEvent[]
}
export type LedgerPacket = {
  initial: World
  epoch: number
  markets: number
  divine: number
  diplomacy?: number
  pantheon?: number
  cultures?: number
  tape: unknown[][]
}
export function readLedger(payload: LedgerPacket, withoutCreditYear?: number): LedgerRow[]

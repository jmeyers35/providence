import type { Balances, LedgerRow } from './accounts.js'

type Town = LedgerRow['towns'][number]

export function includesTown(row: LedgerRow, scope: number, id: number) {
  const town = row.towns[id]
  return !!town && (scope === -1 || (scope >= 0 ? scope === id : town.realm === -2 - scope))
}

function output(t: Town, fixed: boolean) {
  const f = t.forge
  const grain = fixed ? 1 : t.price
  const timber = fixed ? 1.3 : t.woodPrice
  const tools = fixed ? 4 : t.toolPrice
  const crop = t.harvest * grain
  if (!f) return crop + (t.logged - 2 * t.forged) * timber + t.forged * tools
  return (
    crop +
    (t.logged - 2 * f.burned - f.repaired) * timber +
    (f.mined - f.smelted) * (fixed ? 1 : f.orePrice) +
    (f.burned - f.smelted) * (fixed ? 2.6 : f.charcoalPrice) +
    (f.smelted - t.forged) * (fixed ? 3.6 : f.ironPrice) +
    (t.forged + f.repaired) * tools
  )
}

function gini(towns: Town[]) {
  const groups = towns.flatMap((t) => t.households.groups).filter(([pop]) => pop > 0)
  groups.sort(([a, x], [b, y]) => x * b - y * a)
  let people = 0,
    cash = 0,
    differences = 0
  for (const [pop, wealth] of groups) {
    differences += wealth * people - cash * pop
    people += pop
    cash += wealth
  }
  return cash ? differences / (people * cash) : 0
}

function summarize(row: LedgerRow, scope: number): Balances | undefined {
  const towns = row.towns.filter((t) => includesTown(row, scope, t.id))
  if (!towns.length) return
  const sum = (read: (t: Town) => number) => towns.reduce((n, t) => n + read(t), 0)
  const pop = sum((t) => t.pop)
  const food = sum((t) => t.food)
  const name = scope === -1 ? row.all.name : scope >= 0 ? towns[0].name : row.realms[-2 - scope].name
  const b: Balances = { id: scope, name, pop, food, reserve: (12 * food) / pop }
  if (towns.every((t) => t.cash != null)) {
    for (const key of ['cash', 'debt', 'tools', 'timber'] as const) b[key] = sum((t) => t[key])
  }
  if (towns.every((t) => t.bank)) {
    for (const key of ['reserves', 'deposits', 'loans', 'loss'] as const) b[key] = sum((t) => t.bank[key])
  }
  if (towns.every((t) => t.temple != null)) b.temple = sum((t) => t.temple)
  if (towns.every((t) => t.price != null)) {
    for (const key of ['harvest', 'exports', 'imports', 'logged', 'forged'] as const)
      b[key] = sum((t) => t[key])
    for (const key of ['price', 'woodPrice', 'toolPrice'] as const)
      b[key] = sum((t) => t[key]) / towns.length
    b.gdp = sum((t) => output(t, false))
    b.realGdp = sum((t) => output(t, true))
    b.netTrade = b.exports - b.imports
    b.alms = scope === -1 ? row.all.alms : sum((t) => t.alms)
    b.trade = row.shipments.reduce(
      (n, s) => (includesTown(row, scope, s.from) || includesTown(row, scope, s.to) ? n + s.value : n),
      0,
    )
  }
  if (towns.every((t) => t.households)) {
    b.gini = gini(towns)
    b.unrest = sum((t) => t.households.unrest * t.pop) / pop
    const workers = sum((t) => t.households.workers)
    if (workers) {
      b.wage = sum((t) => t.households.earnings) / workers
      if (b.price != null) b.realWage = sum((t) => t.households.earnings / t.price) / workers
    }
  }
  return b
}

const summaries = new WeakMap<LedgerRow, Map<number, Balances>>()

export function balances(row: LedgerRow, scope: number): Balances | undefined {
  let scopes = summaries.get(row)
  if (!scopes) {
    scopes = new Map()
    summaries.set(row, scopes)
  }
  if (!scopes.has(scope)) scopes.set(scope, summarize(row, scope))
  return scopes.get(scope)
}

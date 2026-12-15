import './load-kernel.js'
import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import { create, step, advance, upgrade, industrialize } from './public/engine.js'

const runs = Number(process.argv[2] ?? 16)
const years = Number(process.argv[3] ?? 500)
assert(Number.isSafeInteger(runs) && runs > 0 && Number.isSafeInteger(years) && years >= 11)
const sum = (items, f) => items.reduce((a, x) => a + f(x), 0)
const population = (w) => sum(w.towns, (t) => t.pop)
const famines = (w) => w.events.filter((e) => e.year === w.year && e.type === 'famine').length

function audit(w, silver) {
  assert.equal(w.economy.silver, silver)
  assert.equal(
    sum(w.towns, (t) => t.market.cash),
    silver,
  )
  assert.equal(
    sum(w.towns, (t) => t.market.alms),
    0,
  )
  if (w.rules.alms === false) assert(!w.towns.some((t) => t.market.alms))
  const value = sum(w.economy.shipments, (s) => s.value)
  assert.equal(
    sum(w.towns, (t) => t.market.imports),
    value,
  )
  assert.equal(
    sum(w.towns, (t) => t.market.exports),
    value,
  )
  const grain = sum(w.economy.shipments, (s) => (s.good === 'grain' ? s.units : 0))
  assert.equal(
    sum(w.towns, (t) => t.market.grain),
    grain * 2,
  )
  for (const { market: m } of w.towns) {
    for (const v of [m.cash, m.debt, m.tools, m.timber, m.harvest, m.imports, m.exports])
      assert(Number.isFinite(v) && v >= 0)
    for (const v of [m.price, m.toolPrice, m.woodPrice]) assert(Number.isFinite(v) && v > 0)
    if (w.rules.credit === false) assert.equal(m.debt, 0)
  }
}

const variants = {
  relief: null,
  cashOnly: { credit: false },
  noAlms: { alms: false },
  longTerm: { alms: false, term: 12 },
  market: {},
}
const samples = {}
function quantiles(values) {
  values.sort((a, b) => a - b)
  return [0.1, 0.5, 0.9].map((p) => values[Math.ceil(values.length * p) - 1])
}
function trial(w, mode) {
  const full = mode === 'market'
  if (variants[mode]) {
    Object.assign(w.rules, variants[mode])
    industrialize(w)
    samples[mode] ??= { price: [], silverPerResident: [] }
  }
  const start = w.year,
    silver = w.economy?.silver
  const spells = w.towns.map(() => 0)
  const events = {}
  let prior = w.towns.map((t) => t.pop)
  const droughts = []
  const stats = { populationSum: 0, minRealms: w.towns.length, famines: 0, droughts: 0, recovered: 0 }
  const markets = {
    grain: 0,
    timber: 0,
    tools: 0,
    tradedSilver: 0,
    debtYears: 0,
    longestDebt: 0,
    maxCashShare: 0,
    emptyPurses: 0,
    priceSum: 0,
    peakPrice: 0,
    creditYears: 0,
    ...(full ? { populationGain: 0, faminesAverted: 0 } : {}),
    netAlms: 0,
    creditVolume: 0,
    tradeFirstDecade: 0,
    tradeLastDecade: 0,
  }
  let witness
  for (let i = 1; i <= years; i++) {
    const before = full ? JSON.stringify(w) : null
    step(w)
    assert.equal(w.year, start + i)
    for (const t of w.towns) assert(t.pop > 0 && Number.isInteger(t.pop) && t.food >= 0)
    stats.populationSum += population(w)
    stats.minRealms = Math.min(stats.minRealms, w.towns.filter((t) => t.capital).length)
    stats.famines += famines(w)
    for (const e of w.events) {
      if (e.year !== w.year) continue
      if (e.type === 'drought' && i + 10 <= years)
        droughts.push({ year: w.year, site: e.site, pop: prior[e.site] })
      if (e.type === 'market') {
        events[e.kind] = (events[e.kind] ?? 0) + 1
        if (
          witness &&
          e.cause &&
          witness.entries.some((item) => item.id === e.cause && item.kind === 'loan')
        )
          witness.resolution = e
      }
    }
    while (droughts[0]?.year === w.year - 10) {
      const d = droughts.shift()
      stats.droughts++
      if (w.towns[d.site].pop >= d.pop * 0.95) stats.recovered++
    }
    prior = w.towns.map((t) => t.pop)
    if (!w.economy) continue
    audit(w, silver)
    for (const { market: m, id } of w.towns) {
      samples[mode].price.push(m.price)
      samples[mode].silverPerResident.push(m.cash / w.towns[id].pop)
      markets.netAlms += Math.max(m.alms, 0)
      if (!m.cash) markets.emptyPurses++
      if (m.debt) markets.debtYears++
      spells[id] = m.debt ? spells[id] + 1 : 0
      markets.longestDebt = Math.max(markets.longestDebt, spells[id])
      markets.maxCashShare = Math.max(markets.maxCashShare, m.cash / silver)
      markets.priceSum += m.price
      markets.peakPrice = Math.max(markets.peakPrice, m.price)
    }
    for (const s of w.economy.shipments) {
      assert(['grain', 'timber', 'tools'].includes(s.good))
      markets[s.good] += s.units
      markets.tradedSilver += s.value
      if (i <= 10) markets.tradeFirstDecade += s.value
      if (i > years - 10) markets.tradeLastDecade += s.value
    }
    const loans = w.economy.shipments.filter((s) => s.credit > 0)
    if (!loans.length) continue
    assert.notEqual(mode, 'cashOnly')
    markets.creditYears++
    markets.creditVolume += sum(loans, (s) => s.credit)
    if (!full) continue
    // Change a single year's underwriting. All existing debts and previous choices survive.
    const replay = JSON.parse(before)
    if (markets.creditYears === 1) assert.deepEqual(step(JSON.parse(before)), w)
    replay.rules.credit = false
    step(replay)
    assert(!replay.economy.shipments.some((s) => s.credit > 0))
    const delta = population(w) - population(replay)
    const averted = famines(replay) - famines(w)
    markets.populationGain += delta
    markets.faminesAverted += averted
    if (loans.length === 1 && averted > 0 && (!witness || delta > witness.delta)) {
      const s = loans[0],
        t = w.towns[s.to]
      witness = {
        year: w.year,
        from: w.towns[s.from].name,
        to: t.name,
        delta,
        averted,
        shipment: s,
        population: t.pop,
        withoutCredit: replay.towns[t.id].pop,
        entries: w.events.filter((e) => e.year === w.year && e.site === t.id),
        alternative: replay.events.filter((e) => e.year === w.year && e.site === t.id),
      }
    }
  }
  if (w.economy)
    assert.equal(
      (events.loan ?? 0) - (events.repaid ?? 0) - (events.default ?? 0),
      w.towns.filter((t) => t.market.debt > 0).length,
    )
  return w.economy ? { ...stats, ...markets, events, witness } : stats
}

const results = []
for (let seed = 1; seed <= runs; seed++) {
  const w = advance(create(seed), 128)
  upgrade(w)
  advance(w, 20)
  const row = { seed }
  for (const mode of Object.keys(variants)) row[mode] = trial(structuredClone(w), mode)
  console.log(seed, row.relief.famines, row.cashOnly.famines, row.market.famines, row.market.events)
  results.push(row)
}

function summarize(mode) {
  const values = results.map((row) => row[mode])
  const totals = {}
  for (const key of Object.keys(values[0])) {
    if (typeof values[0][key] !== 'number') continue
    const series = values.map((x) => x[key])
    totals[key] =
      key === 'minRealms'
        ? Math.min(...series)
        : ['peakPrice', 'maxCashShare', 'longestDebt'].includes(key)
          ? Math.max(...series)
          : sum(series, (v) => v)
  }
  if (samples[mode]) {
    totals.priceQuantiles = quantiles(samples[mode].price)
    totals.silverPerResidentQuantiles = quantiles(samples[mode].silverPerResident)
  }
  totals.events = {}
  for (const row of values)
    for (const [kind, n] of Object.entries(row.events ?? {}))
      totals.events[kind] = (totals.events[kind] ?? 0) + n
  return totals
}
const summary = {
  runs,
  years,
  ...Object.fromEntries(Object.keys(variants).map((mode) => [mode, summarize(mode)])),
}
console.log(summary)
if (process.argv[4]) writeFileSync(process.argv[4], JSON.stringify({ summary, results }, null, 2) + '\n')

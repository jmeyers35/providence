import './load-kernel.js'
import assert from 'node:assert/strict'
import { tick } from './public/kernel.js'
import { create, enableCultures } from './public/engine.js'

const inputs = ['ore', 'charcoal', 'iron']
const sum = (towns, f) => towns.reduce((n, t) => n + f(t), 0)

function audit(w, before) {
  assert.equal(
    sum(w.towns, (t) => t.market.cash),
    w.economy.silver,
  )
  const flows = w.towns.map(() => ({ timber: 0, tools: 0, ore: 0, charcoal: 0, iron: 0 }))
  for (const { from, to, good, units } of w.economy.shipments) {
    if (good === 'grain') continue
    flows[from][good] -= units
    flows[to][good] += units
  }
  for (const { id, market: m } of w.towns) {
    const { pop, market: old } = before[id]
    const net = flows[id]
    const f = m.forge
    for (const good of inputs) {
      assert(Number.isSafeInteger(f[good]) && f[good] >= 0)
      assert(f[good + 'Price'] > 0)
    }
    assert.equal(f.ore, old.forge.ore + f.mined - f.smelted + net.ore)
    assert.equal(f.charcoal, old.forge.charcoal + f.burned - f.smelted + net.charcoal)
    assert.equal(f.iron, old.forge.iron + f.smelted - m.forged + net.iron)
    const wood = Math.floor(0.84 * old.timber) + m.logged - 2 * f.burned
    assert(wood >= 0)
    assert.equal(m.timber, Math.max(0, wood - Math.round(0.013 * pop)) - f.repaired + net.timber)
    const kept = Math.floor(0.76 * old.tools)
    assert(2 * f.repaired <= old.tools - kept)
    assert.equal(m.tools, kept + m.forged + f.repaired + net.tools)
  }
}

function run(seed, production, shock) {
  let w = enableCultures(create(seed, production ? { production } : {}))
  let state = JSON.stringify(w)
  let elapsed = 0,
    shipments = 0,
    harvest = 0,
    recovered = 0,
    netOre = 0,
    miners = 0,
    other = 0,
    baseline
  for (let year = 1; year <= 40; year++) {
    if (year === 11) {
      baseline = w.towns.map((t) => t.pop)
      if (shock === 'drought') for (const t of w.towns) t.stress = 3
    }
    if (shock === 'closure' && (year === 11 || year === 16)) w.rules.trade = year === 16
    if (year === 11 || year === 16) state = JSON.stringify(w)
    const before = w.towns
    const start = performance.now()
    state = tick(state, 1, [], 32).state
    elapsed += performance.now() - start
    w = JSON.parse(state)
    assert.equal(w.year, year)
    if (!w.rules.trade) assert.equal(w.economy.shipments.length, 0)
    if (production) {
      audit(w, before)
      for (const t of w.towns) {
        const rate = t.market.forge.mined / before[t.id].pop
        if (t.market.specialty === 'Ore') miners += rate
        else other += rate
      }
      for (const s of w.economy.shipments) {
        if (s.good !== 'ore') continue
        if (w.towns[s.from].market.specialty === 'Ore') netOre += s.units
        if (w.towns[s.to].market.specialty === 'Ore') netOre -= s.units
      }
      shipments += w.economy.shipments.filter((s) => inputs.includes(s.good)).length
    }
    if (year >= 11 && year <= 15) harvest += sum(w.towns, (t) => t.market.harvest)
    if (year === 25) recovered = w.towns.filter((t) => t.pop >= baseline[t.id]).length
  }
  const n = w.towns.filter((t) => t.market.specialty === 'Ore').length
  return {
    netOre,
    elapsed,
    shipments,
    harvest,
    recovered,
    miners: miners / (n || 1),
    other: other / (w.towns.length - n),
  }
}

for (const shock of ['control', 'drought', 'closure']) {
  const results = [[], []]
  for (const seed of [714, 1, 42, 7, 102, 88]) {
    for (const version of results[0].length % 2 ? [1, 0] : [0, 1])
      results[version].push(run(seed, version, shock))
  }
  for (const [production, runs] of results.entries()) {
    const ms = runs.map((r) => r.elapsed / 40).sort((a, b) => a - b)
    console.log({
      shock,
      production,
      harvest: sum(runs, (r) => r.harvest),
      recovered: sum(runs, (r) => r.recovered),
      shipments: sum(runs, (r) => r.shipments),
      netOreExports: sum(runs, (r) => r.netOre),
      msPerTick: [ms[0], (ms[2] + ms[3]) / 2, ms[5]],
    })
    if (production) {
      assert(runs.every((r) => r.netOre > 0))
      assert(sum(runs, (r) => r.miners) > sum(runs, (r) => r.other))
    }
  }
}

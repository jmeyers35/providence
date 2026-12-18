import './load-kernel.js'
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { create, enableCultures } from './public/engine.js'
import { replayState, tick } from './public/kernel.js'

const seeds = [714, 43, 99, 1234, 7128, 9123]
const years = 300
const regimes = {
  merchants: {},
  silver: { banks: 1 },
  local: { banks: 1, currency: 'local' },
}
const sum = (items, f) => items.reduce((total, item) => total + f(item), 0)
const examples = {}

export function closeBooks(w) {
  const claims = w.towns.map(() => 0)
  for (const { market } of w.towns) {
    const funding = market.funding ?? []
    assert(sum(funding, (f) => f.amount) <= market.debt)
    for (const f of funding) {
      assert(Number.isSafeInteger(f.amount) && f.amount > 0 && f.bank in claims)
      claims[f.bank] += f.amount
    }
  }
  for (const { id, market } of w.towns) {
    const { bank } = market
    assert.equal(!!bank, w.rules.banks === 1)
    if (!bank) continue
    assert.equal(bank.loans, claims[id])
    assert.equal(bank.loans + bank.reserves, bank.deposits + bank.equity)
    assert(bank.rate > 0 && Number.isFinite(bank.rate))
    for (const n of [bank.loans, bank.deposits, bank.reserves, bank.equity, bank.loss, bank.issued])
      assert(Number.isSafeInteger(n) && n >= 0)
  }
  assert.equal(
    sum(w.towns, (t) => t.market.cash + (t.market.bank?.reserves ?? 0)),
    w.economy.silver,
  )
}

function trial(seed, regime) {
  const rules = { production: 1, classes: 1, representation: 'property', ...regimes[regime] }
  let w = enableCultures(create(seed, rules))
  const initial = JSON.stringify(w)
  const silver = w.economy.silver
  const recoveries = []
  const result = {
    seed,
    regime,
    defaults: 0,
    spread: 0,
    failures: 0,
    depositLoss: 0,
    recovered: 0,
    eligible: 0,
    recapitalized: 0,
    eligibleFailures: 0,
    peakRate: 1,
  }
  let state = initial,
    price = 0,
    nominal = 0,
    hhi = 0,
    tradingYears = 0
  for (let year = 1; year <= years; year++) {
    const prior = w.towns
    state = tick(state, 1, [], 0).state
    w = JSON.parse(state)
    assert.equal(w.year, year)
    assert.equal(w.economy.silver, silver)
    closeBooks(w)
    const sales = sum(w.towns, (t) => t.market.exports)
    assert.equal(
      sales,
      sum(w.economy.shipments, (s) => s.value),
    )
    if (sales) {
      hhi += sum(w.towns, (t) => (t.market.exports / sales) ** 2)
      tradingYears++
    }
    for (const { id, market: m } of w.towns) {
      result.peakRate = Math.max(result.peakRate, m.bank?.rate ?? 1)
      if (year === 1) continue
      const old = prior[id].market
      const change = m.price / old.price
      assert(Number.isFinite(change) && change > 0)
      price += Math.abs(change - 1)
      nominal += Math.abs((change * (m.bank?.rate ?? 1)) / (old.bank?.rate ?? 1) - 1)
    }

    const events = w.events.filter((e) => e.year === year)
    const losses = events.filter((e) => e.kind === 'bankLoss')
    assert.equal(
      sum(losses, (e) => e.loss),
      sum(w.towns, (t) => t.market.bank?.loss ?? 0),
    )
    for (const e of losses) {
      assert.equal(e.loss, e.equityLoss + e.depositLoss)
      assert(
        events.some(
          (d) =>
            d.kind === 'default' && d.cause === e.cause && d.site === e.other && d.other === e.supplier,
        ),
      )
      if (e.insolvent) {
        result.failures++
        recoveries.push({ year: year + 10, id: e.site })
      }
      result.depositLoss += e.depositLoss
    }
    for (const e of events.filter((e) => e.kind === 'default')) {
      result.defaults++
      const debtor = prior[e.site]
      assert.equal(e.cause, debtor.market.note.id)
      assert.equal(e.causeYear, debtor.market.note.year)
      recoveries.push({ year: year + 10, id: e.site, pop: debtor.pop })
      const hit = losses.filter((l) => l.cause === e.cause)
      if (rules.banks) {
        const loss = e.supplierLoss + sum(hit, (l) => l.loss)
        assert(loss > 0 && loss <= debtor.market.debt && e.supplierLoss >= 0)
      }
      if (!hit.length) continue
      const spread = hit.some((l) => l.site !== e.other)
      if (spread) result.spread++
      const key = spread ? 'spread' : 'contained'
      if (regime === 'silver' && !examples[key] && (!spread || hit.length > 1)) {
        assert.deepEqual(JSON.parse(replayState(initial, Array(year).fill([]))), w)
        examples[key] = {
          seed,
          year,
          bond: debtor.market.note,
          default: e.id,
          borrower: debtor.name,
          supplier: prior[e.other].name,
          supplierLoss: e.supplierLoss,
          banks: hit.map((l) => ({ name: prior[l.site].name, loss: l.loss, event: l.id })),
        }
      }
    }
    while (recoveries[0]?.year === year) {
      const { id, pop } = recoveries.shift()
      if (pop == null) {
        result.eligibleFailures++
        if (w.towns[id].market.bank.equity > 0) result.recapitalized++
      } else {
        result.eligible++
        if (w.towns[id].pop >= 0.95 * pop) result.recovered++
      }
    }
  }
  assert(tradingYears > 0)
  const quotes = (years - 1) * w.towns.length
  return {
    ...result,
    silverMove: (100 * price) / quotes,
    nominalMove: (100 * nominal) / quotes,
    exportHHI: (10000 * hhi) / tradingYears,
    tradingYears,
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const runs = seeds.flatMap((seed) => Object.keys(regimes).map((regime) => trial(seed, regime)))
  const summary = Object.keys(regimes).map((regime) => {
    const group = runs.filter((r) => r.regime === regime)
    const total = (key) => sum(group, (r) => r[key])
    return {
      regime,
      defaults: total('defaults'),
      spread: total('spread'),
      failures: total('failures'),
      depositLoss: total('depositLoss'),
      recovered: total('recovered'),
      eligible: total('eligible'),
      recapitalized: total('recapitalized'),
      eligibleFailures: total('eligibleFailures'),
      silverMove: total('silverMove') / group.length,
      nominalMove: total('nominalMove') / group.length,
      exportHHI: total('exportHHI') / group.length,
      peakRate: Math.max(...group.map((r) => r.peakRate)),
    }
  })
  console.log(JSON.stringify({ years, summary, examples, runs }, null, 2))
  assert(examples.contained && examples.spread)
  assert(summary.find((s) => s.regime === 'local').peakRate > 1)
}

import { step, upgrade, industrialize, awaken } from './engine.js'

// Keep annual observations small. Historic balances never inherit next year's mutations.
function observe(w) {
  const open = w.economy && w.year > w.economy.since
  const towns = w.towns.map((t) => {
    const m = t.market
    return {
      id: t.id,
      name: t.name,
      realm: t.realm,
      pop: t.pop,
      food: t.food,
      reserve: (t.food * 12) / t.pop,
      ...(m
        ? {
            cash: m.cash,
            debt: m.debt,
            timber: m.timber,
            tools: m.tools,
            creditor: m.creditor,
            due: m.due,
            specialty: m.specialty,
          }
        : {}),
      ...(open
        ? {
            price: m.price,
            woodPrice: m.woodPrice,
            toolPrice: m.toolPrice,
            harvest: m.harvest,
            exports: m.exports,
            imports: m.imports,
            trade: m.exports + m.imports,
            logged: m.logged,
            forged: m.forged,
            alms: m.alms,
          }
        : {}),
    }
  })
  const total = (key) => towns.reduce((s, t) => s + t[key], 0)
  const sum = (keys) => Object.fromEntries(keys.map((k) => [k, total(k)]))
  const all = {
    id: -1,
    name: 'World',
    ...sum(['pop', 'food']),
    reserve: (12 * total('food')) / total('pop'),
  }
  if (w.economy) Object.assign(all, sum(['cash', 'debt', 'timber', 'tools']))
  if (open) {
    Object.assign(all, sum(['harvest', 'exports', 'imports', 'logged', 'forged']))
    all.trade = all.exports
    all.alms = (w.economy.gifts ?? []).reduce((a, b) => a + b.value, 0)
    for (const k of ['price', 'woodPrice', 'toolPrice']) all[k] = total(k) / towns.length
  }
  return {
    year: w.year,
    all,
    towns,
    realms: w.realms.map(({ id, name, color }) => ({ id, name, color })),
    gifts: w.economy?.gifts?.slice() ?? [],
    shipments: w.economy?.shipments.slice() ?? [],
    events: w.events.filter((e) => e.year === w.year),
  }
}

export function readLedger({ initial, epoch, markets, divine, tape }, withoutCreditYear = null) {
  const w = structuredClone(initial)
  const rows = [observe(w)]
  for (const decisions of tape) {
    if (w.year + 1 === withoutCreditYear) w.rules.credit = false
    step(w, decisions)
    if (w.year === epoch) upgrade(w)
    if (w.year === markets) industrialize(w)
    if (w.year === divine) awaken(w)
    rows.push(observe(w))
    if (w.year === withoutCreditYear) break
  }
  return rows
}

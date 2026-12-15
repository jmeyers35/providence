import { kernel } from './kernel.js'
import { record, roll } from './chronicle.js'

const clamp = (x, a, b) => Math.min(b, Math.max(a, x))
const cents = (value) => Math.round(value * 100) / 100

export function initMarkets(w) {
  if (w.economy) return
  w.economy = { since: w.year, silver: 0, shipments: [], gifts: [] }
  const origin = { seed: w.seed, year: 0 }
  for (const t of w.towns) {
    const cash = Math.round(0.56 * t.pop)
    w.economy.silver += cash
    const grove = cents(roll(origin, t.id, 3001))
    const skill = cents(roll(origin, t.id, 3002))
    t.market = {
      alms: 0,
      specialty: grove > 0.63 ? 'Timber' : skill > 0.51 ? 'Tools' : 'Grain',
      cash,
      debt: 0,
      creditor: null,
      due: null,
      embargo: 0,
      note: null,
      grove,
      skill,
      tools: Math.round(0.08 * t.pop),
      timber: Math.round(0.09 * t.pop),
      price: 1,
      toolPrice: 4,
      woodPrice: 1.3,
      grain: 0,
      harvest: 0,
      imports: 0,
      exports: 0,
      bought: 0,
      sold: 0,
      logged: 0,
      forged: 0,
    }
  }
}

// Last year's prices draw hands away from farming. A tool bundle takes two logs.
export function produce(w, t) {
  const m = t.market
  m.alms = m.grain = m.bought = m.sold = m.imports = m.exports = 0
  const workers = t.pop * (t.plague ? 0.7 : 1) * (t.scar ? 0.85 : 1)
  const cutting = clamp((m.woodPrice / m.price) ** 0.45, 0.63, 1.45)
  const crafting = clamp((m.toolPrice / (2 * m.woodPrice + m.price)) ** 0.55, 0.5, 1.65)
  m.logged = Math.round(workers * (0.023 + 0.065 * m.grove) * cutting)
  m.timber = Math.floor(0.84 * m.timber) + m.logged
  m.forged = Math.min(
    Math.floor(m.timber / 2),
    Math.round(workers * (0.006 + 0.025 * m.skill) * crafting),
  )
  m.timber -= 2 * m.forged
  m.tools = Math.floor(m.tools * 0.76) + m.forged
  m.timber = Math.max(0, m.timber - Math.round(0.013 * t.pop))
  const labor = (m.logged / (1 + m.grove) + (2 * m.forged) / (1 + m.skill)) / t.pop
  return 0.94 + 0.14 * Math.min(1, m.tools / (0.1 * t.pop)) - 0.76 * labor
}

function transfer(a, b, amount) {
  a.cash -= amount
  b.cash += amount
}

function tithe(w) {
  for (const source of w.towns) {
    const m = source.market
    if (m.debt) continue
    const generous = w.faiths[source.faith]?.doctrine === 'Hospitality'
    const gift = Math.floor((m.cash - 0.38 * source.pop) * (generous ? 0.12 : 0.08))
    if (gift <= 0) continue
    let recipient = null,
      priority = 0
    for (const t of w.towns) {
      const need = (0.38 * t.pop - t.market.cash + t.market.debt) * (t.beliefs[source.faith] ?? 0)
      if (need > priority && source !== t) {
        recipient = t
        priority = need
      }
    }
    if (!recipient) continue
    const amount = Math.min(gift, Math.ceil(priority))
    transfer(m, recipient.market, amount)
    w.economy.gifts.push({ from: source.id, to: recipient.id, value: amount, faith: source.faith })
    m.alms -= amount
    recipient.market.alms += amount
  }
}

function settle(w, t) {
  const m = t.market
  if (!m.debt) return
  const lender = w.towns[m.creditor]
  const payment = Math.min(m.debt, w.year >= m.due ? m.cash : Math.ceil(m.cash / 3))
  transfer(m, lender.market, payment)
  m.debt -= payment
  if (m.debt && w.year < m.due) return
  const court = w.realms[t.realm]
  if (m.debt) {
    const loss = m.debt
    const penalty = Math.min(court.legitimacy, Math.ceil(6 * Math.min(1, loss / (t.pop * 0.08))))
    court.legitimacy -= penalty
    m.embargo = w.year + 9
    if (t.realm !== lender.realm) {
      const other = w.realms[lender.realm]
      court.ties[other.id] = other.ties[court.id] = Math.max(-8, court.ties[other.id] - 2)
    }
    record(
      w,
      t,
      'market',
      `${t.name} defaults on its grain debt`,
      `${lender.name} wrote off ${loss} silver. ${court.ruler} lost ${penalty} legitimacy. Merchants will demand cash until year ${m.embargo}.`,
      m.note,
      { kind: 'default', other: lender.id },
    )
  } else {
    court.legitimacy = Math.min(100, court.legitimacy + 2)
    record(
      w,
      t,
      'market',
      `${t.name} honors its grain bond`,
      `The last ${payment} silver reached ${lender.name}.${m.alms > 0 ? ' Local shrines received ' + m.alms + ' silver in alms that year.' : ''} The merchants vouched for ${court.ruler} before the court.`,
      m.note,
      { kind: 'repaid', other: lender.id },
    )
  }
  m.debt = 0
  m.creditor = m.due = m.note = null
}

function quote(t) {
  const m = t.market
  const wealth = clamp((m.cash - m.debt) / t.pop, 0, 1.75)
  const purse = 0.78 + 0.38 * wealth
  const scarcity = clamp(1.32 - t.food / t.pop, -0.55, 0.95)
  m.price = cents(0.43 * m.price + 0.57 * purse * 2 ** (2 * scarcity))
  m.woodPrice = cents(
    0.42 * m.woodPrice + 0.58 * 1.3 * purse * clamp(1.5 - (6 * m.timber) / t.pop, 0.42, 1.6),
  )
  m.toolPrice = cents(
    0.42 * m.toolPrice +
      0.58 * purse * (1.3 * m.woodPrice + 2.3 * clamp(1.85 - (10 * m.tools) / t.pop, 0.35, 1.85)),
  )
}

const goods = [
  {
    name: 'grain',
    price: 'price',
    stock: (t) => t.food,
    demand: (t) => t.pop,
    reserve: (t, w) => t.pop * (w.realms[t.realm].trait === 'Merchant' ? 1.08 : 1.16),
  },
  {
    name: 'timber',
    price: 'woodPrice',
    stock: (t) => t.market.timber,
    demand: (t) => t.pop * (0.048 + 0.038 * t.market.skill),
    reserve: (t) => t.pop * (0.055 + 0.038 * t.market.skill),
  },
  {
    name: 'tools',
    price: 'toolPrice',
    stock: (t) => t.market.tools,
    demand: (t) => t.pop * 0.081,
    reserve: (t) => t.pop * 0.089,
  },
]

function ship(w, deliver, good, n, t, units, value, credit) {
  const m = t.market,
    s = n.market,
    grain = good.name === 'grain'
  transfer(m, s, value - credit)
  m.imports += value
  s.exports += value
  w.economy.shipments.push({ from: n.id, to: t.id, good: good.name, units, value, credit })
  if (credit) {
    m.debt = credit
    m.creditor = n.id
    m.due = w.year + (w.rules.term ?? 6)
    m.note = record(
      w,
      t,
      'market',
      `${n.name} extends grain credit to ${t.name}`,
      `${n.name} sent ${units} rations. ${t.name} must pay the remaining ${credit} silver by year ${m.due}.`,
      t.disaster ?? t.infection ?? t.shortage ?? (t.scar ? t.occupation : null),
      { kind: 'loan', other: n.id },
    )
  }
  if (grain) {
    m.grain += units
    s.grain += units
    m.bought += units
    s.sold += units
    deliver(w, n, t, units)
  } else {
    m[good.name] += units
    s[good.name] -= units
  }
}

function trade(w, good, deliver) {
  const grain = good.name === 'grain'
  const buyers = w.towns.filter((t) => good.stock(t) < Math.floor(good.demand(t)))
  buyers.sort((a, b) => good.stock(a) / good.demand(a) - good.stock(b) / good.demand(b))
  for (const t of buyers) {
    const m = t.market
    const court = w.realms[t.realm]
    const sellers = t.near
      .map((i) => w.towns[i])
      .filter((n) => court.ties[n.realm] >= 0 && good.stock(n) > Math.ceil(good.reserve(n, w)))
    sellers.sort((a, b) => a.market[good.price] - b.market[good.price])
    for (const n of sellers) {
      const s = n.market
      const ask = s[good.price],
        bid = m[good.price]
      if (ask > bid && !grain) break
      const unit = cents(0.65 * ask + 0.35 * bid)
      const cash = grain ? m.cash : Math.max(0, m.cash - Math.round(0.1 * t.pop))
      const borrow =
        grain &&
        w.rules.credit !== false &&
        !m.debt &&
        w.year >= m.embargo &&
        t.food < t.pop * 0.88 &&
        s.cash > 0.2 * n.pop
      const allowance = borrow
        ? Math.floor(Math.min(s.cash * 0.32, (t.pop * (court.legitimacy + 15)) / 260))
        : 0
      let units = Math.min(
        Math.floor(good.demand(t)) - good.stock(t),
        good.stock(n) - Math.ceil(good.reserve(n, w)),
        Math.floor((cash + allowance) / unit),
      )
      if (units * unit - cash < 0.04 * t.pop) units = Math.min(units, Math.floor(cash / unit))
      if (units <= 0) continue
      const value = Math.max(1, Math.round(units * unit))
      const credit = Math.max(0, value - cash)
      ship(w, deliver, good, n, t, units, value, credit)
      if (good.stock(t) >= Math.floor(good.demand(t))) break
    }
  }
}

export function clearMarkets(w, deliver) {
  w.economy.shipments = []
  w.economy.gifts = []
  if (w.rules.trade && w.rules.alms !== false) tithe(w)
  for (const t of w.towns) settle(w, t)
  if (kernel && w.towns.length <= kernel.limit && w.towns.every((t) => t.near.length <= 4))
    return kernel.clear(w, deliver, goods, ship)
  for (const t of w.towns) quote(t)
  if (w.rules.trade) for (const good of goods) trade(w, good, deliver)
}

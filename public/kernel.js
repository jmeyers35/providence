// One instance per isolate. The simulation finishes an entire step without awaiting.
export let kernel
export function install(module) {
  if (!module) {
    kernel = undefined
    return
  }
  const api = new WebAssembly.Instance(module, { math: { pow: Math.pow } }).exports
  const limit = api.capacity()
  const buffer = (offset, stride) => new Float64Array(api.memory.buffer, offset, limit * stride)
  const seasons = buffer(api.seasons(), 11),
    markets = buffer(api.markets(), 16),
    cargo = buffer(api.shipments(), 72)
  kernel = {
    limit,
    sow(t, weather, equipment, retention) {
      const i = t.id * 11
      seasons[i] = t.pop
      seasons[i + 1] = t.base
      seasons[i + 2] = t.tech
      seasons[i + 3] = t.soil
      seasons[i + 4] = t.food
      seasons[i + 5] = t.plague
      seasons[i + 6] = weather
      seasons[i + 7] = equipment
      seasons[i + 8] = retention
    },
    harvest(towns) {
      api.harvest(towns.length)
      for (const t of towns) {
        const i = t.id * 11
        t.food = seasons[i + 4]
        t.soil = seasons[i + 3]
        if (t.market) t.market.harvest = seasons[i + 9]
      }
    },
    winter(towns) {
      for (const t of towns) {
        const i = t.id * 11
        seasons[i + 4] = t.food
        seasons[i + 5] = t.plague
      }
      api.winter(towns.length)
      return seasons
    },
    clear(w, deliver, goods, ship) {
      for (const t of w.towns) {
        const i = t.id * 16,
          m = t.market,
          court = w.realms[t.realm]
        markets[i] = t.pop
        markets[i + 1] = t.food
        markets[i + 2] = m.timber
        markets[i + 3] = m.tools
        markets[i + 4] = m.price
        markets[i + 5] = m.woodPrice
        markets[i + 6] = m.toolPrice
        markets[i + 7] = m.skill
        markets[i + 8] = m.cash
        markets[i + 9] = m.debt || (w.rules.credit === false || w.year < m.embargo ? -1 : 0)
        markets[i + 10] = Number(court.trait === 'Merchant')
        markets[i + 11] = court.legitimacy
        for (let k = 0; k < 4; k++) {
          const id = t.near[k]
          markets[i + 12 + k] = id !== undefined && court.ties[w.towns[id].realm] >= 0 ? id : -1
        }
      }
      const count = api.clear(w.towns.length, Number(w.rules.trade))
      for (const t of w.towns) {
        const i = t.id * 16
        t.market.price = markets[i + 4]
        t.market.woodPrice = markets[i + 5]
        t.market.toolPrice = markets[i + 6]
      }
      for (let j = 0; j < count * 6; j += 6)
        ship(
          w,
          deliver,
          goods[cargo[j + 2]],
          w.towns[cargo[j]],
          w.towns[cargo[j + 1]],
          cargo[j + 3],
          cargo[j + 4],
          cargo[j + 5],
        )
    },
  }
}

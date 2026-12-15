import { create, step, choices, validDecision } from './engine.js'

// Static record of a different century. Never reads or mutates the live world.
export async function simulate() {
  const tape = await (await fetch('./inkling.json')).json()
  const base = create(714)
  const w = create(714)
  const years = [structuredClone(w)]
  for (let year = 1; year <= 100; year++) {
    const answer = tape.find((row) => row.year === year)?.decision
    if (answer && !validDecision(choices(w)[0], answer)) throw Error('Trial and engine differ')
    step(w, answer ? [answer] : [])
    step(base)
    years.push(structuredClone(w))
  }
  const transfers = base.towns.flatMap((t) => {
    const owner = w.towns[t.id].realm
    if (owner === t.realm) return []
    return [{ name: t.name, id: t.id, base: base.realms[t.realm].name, model: w.realms[owner].name }]
  })
  return { years, transfers }
}

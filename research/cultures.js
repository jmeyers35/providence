import '../load-kernel.js'
import assert from 'node:assert/strict'
import { advance, create, enableCultures, enablePantheon, replay } from '../public/engine.js'
import { recordedOpening } from './historian.js'

function foundingOfLornen() {
  const { history, snapshots } = recordedOpening()
  const rows = JSON.parse(history)
  const founding = rows.find((row) => row.events.some((e) => e.id === 264))
  const prior = JSON.parse(snapshots).findLast((row) => row.year <= founding.year)
  const tape = rows.slice(prior.year + 1, founding.year + 1).map((row) => row.decisions)
  const w = replay(JSON.parse(prior.state), tape)
  const lorn = w.towns.find((t) => t.name === 'Lorn')
  assert.equal(w.realms[lorn.realm].name, 'Lornen')
  assert.equal(w.realms[lorn.realm].government, 'Assembly')
  return w
}

const examples = {}
const eras = {}
const lorn = []
const population = (w) => w.towns.reduce((sum, t) => sum + t.pop, 0)

function pair(opening) {
  const control = enablePantheon(opening)
  const w = enableCultures(structuredClone(control))
  const { seed, year: start } = w
  const seen = w.towns.map(() => new Set())
  let previous
  for (let elapsed = 0; elapsed <= 400; elapsed += 20) {
    if (elapsed) advance(w, 20)
    const { year, towns } = w
    const counts = (eras[elapsed] ??= {})
    const current = towns.map((t) => t.culture.custom)
    for (const { id, name, realm, culture } of towns) {
      const { custom, past, memories } = culture
      assert.ok(Object.keys(memories).length <= 6 && past.length <= 6)
      assert.equal(new Set(past).size, past.length)
      const key = custom ?? 'none'
      counts[key] = (counts[key] ?? 0) + 1
      if (start && name === 'Lorn') {
        if (!elapsed) {
          assert.equal(memories.scarcity.id, 262)
          assert.equal(memories.revolt.id, 264)
        }
        lorn.push({ year, realm: w.realms[realm].name, custom, source: memories[custom] })
      }
      if (!custom) continue
      seen[id].add(custom)
      if (!previous?.[id]) continue
      for (let j = 0; j < id; j++) {
        if (!previous[j] || !current[j]) continue
        const shared = current[j] === custom
        if (shared === (previous[j] === previous[id])) continue
        examples[shared ? 'convergence' : 'divergence'] ??= {
          seed,
          years: [year - 20, year],
          towns: [towns[j].name, name],
          before: [previous[j], previous[id]],
          after: [current[j], custom],
        }
      }
    }
    previous = current
  }
  advance(control, 400)
  assert.equal(w.year, control.year)
  return {
    seed,
    start,
    baseline: population(control),
    cultures: population(w),
    townsWithMultipleCustoms: seen.filter((s) => s.size > 1).length,
  }
}

const pairs = [foundingOfLornen(), ...[1, 2, 3, 4, 5, 6, 7, 8].map((s) => create(s))].map(pair)
assert.ok(examples.convergence && examples.divergence)
assert.ok(pairs.some((p) => p.cultures !== p.baseline))
console.log(JSON.stringify({ pairs, examples, lorn, eras }, null, 2))

import '../load-kernel.js'
import assert from 'node:assert/strict'
import { advance, batch, create, enableDiplomacy, enablePantheon } from '../public/engine.js'

const seeds = Number(process.argv[2] ?? 24)
const years = Number(process.argv[3] ?? 900)
assert.ok(Number.isSafeInteger(seeds) && seeds > 0 && Number.isSafeInteger(years) && years > 0)
const arms = ['diplomacy', 'withoutSuccession', 'pantheon']
const results = Object.fromEntries(
  arms.map((arm) => [
    arm,
    { births: 0, deaths: 0, disputed: 0, successors: 0, vacantYears: 0, powerlessYears: 0, domains: {} },
  ]),
)
const samples = []
for (let seed = 1; seed <= seeds; seed++) {
  const opening = enableDiplomacy(advance(create(seed), 128))
  for (const arm of arms) {
    const w = structuredClone(opening)
    if (arm === 'withoutSuccession') w.rules.succession = false
    if (arm !== 'diplomacy') enablePantheon(w)
    const stats = results[arm]
    const domains = new Map(w.gods.map((g) => [g.uid, g.domain]))
    const vacant = new Map()
    const sample = { seed, arm, births: 0, deaths: 0, disputed: 0 }
    const rows = batch(w, years, [], 0)
    assert.equal(rows.length, years)
    for (const { year, events } of rows) {
      for (const event of events) {
        if (event.type === 'death') {
          const domain = domains.get(event.uid)
          assert.ok(domain)
          domains.delete(event.uid)
          vacant.set(domain, event)
          stats.deaths++
          sample.deaths++
        }
        if (event.type !== 'birth') continue
        assert.equal(event.source, 'instinct')
        const domain = event.domain ?? event.text.match(/god of (\w+)\./)[1]
        assert.ok(![...domains.values()].includes(domain))
        domains.set(event.uid, domain)
        stats.domains[domain] = (stats.domains[domain] ?? 0) + 1
        stats.births++
        sample.births++
        const prior = vacant.get(domain)
        if (prior) {
          stats.successors++
          if (arm === 'pantheon') {
            assert.equal(event.cause, prior.id)
            assert.equal(event.predecessor, prior.faith)
            assert.ok(year - prior.year >= 6)
          }
          vacant.delete(domain)
        }
        if (event.claimant) {
          assert.ok(prior)
          stats.disputed++
          sample.disputed++
        }
      }
      assert.ok(domains.size <= 6)
      stats.vacantYears += vacant.size
      if (!domains.size) stats.powerlessYears++
    }
    assert.equal(w.year, 128 + years)
    assert.equal(w.gods.filter((g) => !g.died).length, domains.size)
    assert.ok(w.gods.every((g) => g.power >= 0 && g.power <= 7))
    samples.push(sample)
  }
}
console.log(JSON.stringify({ seeds, years, results, samples }, null, 2))

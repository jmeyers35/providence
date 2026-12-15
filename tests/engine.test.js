import '../load-kernel.js'
import assert from 'node:assert/strict'
import test from 'node:test'
import { create, choices, step } from '../public/engine.js'

function advance(world, end) {
  while (world.year < end) step(world)
  return world
}

test('Invalid orders fall back to instinct and duplicate orders resolve once', () => {
  const world = advance(create(714), 5)
  const [{ god, actions }] = choices(world)
  const action = { god, ...actions.at(0), speech: 'Keep this vow.' }
  for (const invalid of [
    null,
    { ...action, god: 999 },
    { ...action, target: -1 },
    { ...action, kind: 'destroy' },
    { ...action, speech: '<script>' },
    { ...action, speech: 'a'.repeat(181) },
  ]) {
    assert.deepEqual(step(structuredClone(world), [invalid]), step(structuredClone(world)))
  }
  const final = step(structuredClone(world), [action, action])
  assert.deepEqual(final, step(world, [action]))
  assert.equal(final.events.filter((e) => e.source === 'model').length, 1)
  assert.equal(final.gods[god].memory.at(-1).speech, action.speech)
})

test('Restored worlds replay external decisions and keep stable causes for 600 years', () => {
  let saved = create(714)
  const live = create(714)
  const history = new Map()
  for (let year = 1; year <= 600; year++) {
    const tape = choices(live).map(({ god, actions }) => ({
      god,
      ...actions.at(-1),
      speech: 'I am listening.',
    }))
    step(live, tape)
    saved = step(JSON.parse(JSON.stringify(saved)), tape)
    for (const event of live.events.filter((e) => e.year === year)) {
      assert(!history.has(event.id))
      if (event.cause !== null) {
        assert(history.has(event.cause))
        assert.equal(history.get(event.cause).year, event.causeYear)
      }
      history.set(event.id, event)
    }
    assert(live.events.length <= 120)
    for (const t of live.towns) {
      assert(Number.isSafeInteger(t.pop) && t.pop > 0 && t.food >= 0)
      assert(live.realms[t.realm].capital !== null)
    }
    for (const r of live.realms) {
      const seats = live.towns.filter((t) => t.capital && t.realm === r.id)
      assert.equal(seats.length, Number(r.capital !== null))
      assert.equal(seats[0]?.id ?? null, r.capital)
    }
  }
  assert.deepEqual(saved, live)
  assert(history.size > 120)
  assert(live.gods.every((g) => g.power >= 0))
  assert.notDeepEqual(live.towns, advance(create(714), 600).towns)
})

test('The same year can end in a blessing or a drought, but offers cap its cost', () => {
  const world = advance(create(57), 5)
  const [choice] = choices(world)
  const curse = choice.actions.find((a) => a.kind === 'curse')
  assert(curse)
  const proposal = {
    god: choice.god,
    kind: 'curse',
    target: curse.target,
    speech: 'The river shall sleep.',
    cost: 0,
  }
  const w = step(structuredClone(world), [proposal])
  assert.equal(w.towns[curse.target].stress, 2)
  assert.equal(w.gods[choice.god].power, 4)
  assert.equal(w.events.find((e) => e.source === 'model').site, curse.target)
  world.gods[choice.god].power = 3
  assert.deepEqual(step(structuredClone(world), [proposal]), step(structuredClone(world)))
})

test('A war may turn a foreign god against the patron named on a banner', () => {
  const w = advance(create(57), 100)
  assert(
    w.events.some(
      (e) =>
        e.type === 'war' && w.events.some((parent) => parent.id === e.cause && parent.kind === 'banner'),
    ),
  )
  assert(w.gods.some((g) => g.relations.some((n) => n < 0)))
  for (const g of w.gods)
    for (const other of w.gods) {
      assert.equal(g.relations[other.id], other.relations[g.id])
    }
})

test('The founding archive traces the conversion at Edra through grain relief to a drought', () => {
  const { events } = advance(create(714), 17)
  const conversion = events.find(e => e.type === 'faith' && e.title.includes('Edra'))
  const relief = events.find(e => e.id === conversion.cause)
  const drought = events.find(e => e.id === relief.cause)
  assert.equal(relief.type, 'trade')
  assert.equal(drought.type, 'drought')
  assert.equal(drought.site, conversion.site)
  assert.equal(relief.site, conversion.site)
})

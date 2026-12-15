import {
  step,
  choices,
  validDecision,
  upgrade,
  industrialize,
  awaken,
  enableDiplomacy,
} from './engine.js'

function year(world, decisions, packet) {
  step(world, decisions)
  if (world.year === packet.epoch) upgrade(world)
  if (world.year === packet.markets) industrialize(world)
  if (world.year === packet.divine) awaken(world)
  if (world.year === packet.diplomacy) enableDiplomacy(world)
}

function requireMatch(ok) {
  if (!ok) throw Error('Recorded replay diverged. No comparison made.')
}

export function compare(packet, records, end, eventId) {
  const { initial, tape } = packet
  const start = initial.year + 1
  requireMatch(tape.length >= 1 && tape.length <= 13 && end.year === initial.year + tape.length)
  const actual = structuredClone(initial)
  const events = []
  const actors = []
  for (const decisions of tape) {
    requireMatch(decisions.length <= 1)
    if (decisions.length) {
      const [choice] = choices(actual)
      requireMatch(choice && validDecision(choice, decisions[0]))
      actors.push(actual.gods[choice.god]?.uid ?? choice.god)
    } else actors.push(null)
    year(actual, decisions, packet)
    events.push(...actual.events.filter((e) => e.year === actual.year))
  }
  requireMatch(
    JSON.stringify(events) === JSON.stringify(records) && JSON.stringify(actual) === JSON.stringify(end),
  )
  const [choice] = choices(initial)
  const source = events.find((e) => e.id === eventId)
  const taken = tape[0][0] ?? choice?.actions[0]
  requireMatch(
    source &&
      source.year === start &&
      choice &&
      !choice.oracle &&
      source.god === choice.god &&
      source.kind === taken.kind &&
      source.site === taken.target &&
      source.speech,
  )
  const wait = choice.actions.find((a) => a.kind === 'wait')
  const abstain = {
    god: choice.god,
    kind: 'wait',
    target: wait?.target,
    speech: 'I shall keep my silence this year.',
  }
  requireMatch(wait && validDecision(choice, abstain))
  function fork(intervention) {
    const world = structuredClone(initial)
    const invalid = []
    for (const [i, row] of tape.entries()) {
      let decisions = i === 0 ? intervention : row
      if (i && row.length) {
        const [c] = choices(world)
        if (!c || actors[i] !== (world.gods[c.god]?.uid ?? c.god) || !validDecision(c, row[0])) {
          invalid.push(world.year + 1)
          decisions = []
        }
      }
      year(world, decisions, packet)
    }
    const changes = actual.towns.flatMap((t) => {
      const other = world.towns[t.id]
      return other.realm === t.realm
        ? []
        : [
            {
              town: t.name,
              recorded: actual.realms[t.realm].name,
              alternate: world.realms[other.realm].name,
            },
          ]
    })
    const population = (w) => w.towns.reduce((n, t) => n + t.pop, 0)
    const action = intervention[0] ?? choice.actions[0]
    return {
      kind: action.kind,
      target: initial.towns[action.target].name,
      invalid,
      changes,
      populationDelta: population(world) - population(actual),
    }
  }
  return { eventId, start, until: end.year, ranked: fork([]), abstain: fork([abstain]) }
}

export const period = 10

export function chapters(events, opening, closing, lookup) {
  const gods = opening.gods.map((g) => ({ uid: g.uid ?? g.id, name: g.name }))
  const faiths = new Map(Object.values(opening.faiths ?? {}).map((f) => [f.name, f.origin?.id]))
  const rulers = new Map((opening.realms ?? []).map((r) => [r.id, r.leader]))
  const roots = new Map()
  const answers = new Map(events.filter((e) => e.act && e.cause).map((e) => [e.act, e.cause]))
  return events.map((e) => {
    if (e.type === 'birth') gods[e.god] = { uid: e.uid, name: e.faith }
    const parent = answers.get(e.id) ?? e.cause
    const story = parent ? (roots.get(parent) ?? lookup(parent) ?? parent) : e.id
    roots.set(e.id, story)
    const tags = new Set(['story:' + story])
    const add = (key, ...values) => {
      for (const value of values) if (value != null) tags.add(key + ':' + value)
    }
    add('town', e.site, e.other)
    add('realm', e.realm, e.to, e.partner)
    if (e.type === 'birth' || e.type === 'schism') faiths.set(e.faith, e.id)
    for (const name of [e.faith, e.previous, e.credit, e.predecessor])
      if (name) add('faith', faiths.get(name) ?? name)
    add('god', gods[e.god]?.uid, gods[e.peer]?.uid)
    const succession = e.type === 'crown' || e.type === 'dynasty'
    for (const id of [e.person, succession ? rulers.get(e.realm) : null]) {
      add('person', id)
      const p = closing.people?.[id] ?? opening.people?.[id]
      if (p) add('house', p.realm + ':' + p.house)
    }
    if (succession) rulers.set(e.realm, e.person)
    return { ...e, story, tags: [...tags], speaker: e.speech ? gods[e.god]?.name : undefined }
  })
}

const stakes = {
  war: 9,
  revolt: 9,
  founding: 10,
  death: 10,
  birth: 9,
  schism: 8,
  reform: 7,
  dynasty: 6,
  miracle: 6,
  evidence: 4,
  ambition: 3,
  deceit: 6,
  command: 6,
  divine: 5,
  pact: 5,
  invention: 5,
  alliance: 5,
  prayer: 4,
  bond: 4,
  crown: 3,
  faith: 3,
  famine: 3,
  letter: 3,
  plague: 3,
}
function importance(e) {
  if (e.type === 'ambition' && e.kind === 'miracle') return 7
  return stakes[e.type] ?? (e.kind === 'default' ? 4 : 1)
}
const signature = (e) => [e.type, e.kind, e.site, e.god, e.to, e.faith].join('/')

export function headlines(records, interests = new Set()) {
  const stories = new Map(),
    effects = new Map(),
    counts = new Map()
  for (const e of records) {
    const list = stories.get(e.story) ?? []
    list.push(e)
    stories.set(e.story, list)
    counts.set(signature(e), (counts.get(signature(e)) ?? 0) + 1)
    if (e.cause) effects.set(e.cause, (effects.get(e.cause) ?? 0) + (stakes[e.type] ?? 1))
  }
  const ranked = []
  for (const [story, events] of stories) {
    const score = (e) =>
      importance(e) + (effects.get(e.id) ?? 0) + (e.cause ? 1 : 0) + 2 / counts.get(signature(e))
    const lead = events.reduce((a, b) => (score(a) > score(b) ? a : b))
    const personal = events.some((e) => e.tags.some((t) => interests.has(t)))
    if (score(lead) >= 6 || personal)
      ranked.push({ story, lead, events, personal, score: score(lead) + (personal ? 40 : 0) })
  }
  const seen = new Set()
  return ranked
    .sort((a, b) => b.score - a.score || b.lead.id - a.lead.id)
    .filter(({ lead, personal }) => {
      const key = signature(lead)
      if (!personal && seen.has(key)) return false
      seen.add(key)
      return true
    })
}

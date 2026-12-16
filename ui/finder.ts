import type { World, ChronicleEvent } from './engine.js'
import { customs, localName } from './culture.js'

type Result = {
  group: string
  title: string
  detail: string
  command: string
  mark: string
  text: string
}

// Search the selected year. Never consult the live head while browsing earlier history.
export function directoryFor(w: World, events: ChronicleEvent[]) {
  const rows: Result[] = []
  const add = (group: string, title: string, detail: string, command: string, mark: string, extra = '') =>
    rows.push({
      group,
      title,
      detail,
      command,
      mark,
      text: [title, detail, extra].join(' ').toLowerCase(),
    })
  for (const t of w.towns)
    add(
      'Towns',
      t.name,
      w.realms[t.realm].name + ' · ' + t.pop.toLocaleString('en-US') + ' people',
      'town:' + t.id,
      'town',
      t.culture
        ? [...t.culture.past, t.culture.custom]
            .filter(Boolean)
            .map((key) => localName(t, key) + ' ' + customs[key].name)
            .join(' ')
        : '',
    )
  for (const r of w.realms)
    add(
      'Realms',
      r.name,
      r.capital == null ? 'In exile' : r.ruler + ' of House ' + r.dynasty,
      'realm:' + r.id,
      'castle',
    )
  for (const g of w.gods)
    add('Gods', g.name, g.domain + (g.died ? ' · Departed' : ''), 'god:' + g.id, 'sun')
  const faiths = new Set([...Object.keys(w.faiths ?? {}), ...w.towns.map((t) => t.faith)])
  for (const name of faiths) {
    const f = w.faiths?.[name]
    add(
      'Faiths',
      name,
      f?.founder ? 'Founded by ' + f.founder : (f?.doctrine ?? 'Religion'),
      'rite:' + encodeURIComponent(name),
      'book',
    )
  }
  for (const p of Object.values(w.people ?? {})) {
    const realm = w.realms[p.realm]
    add(
      'People',
      p.name + ' of House ' + p.house,
      realm.name + (realm.leader === p.id ? ' · Ruler' : p.died != null ? ' · Died in ' + p.died : ''),
      'person:' + p.id,
      'castle',
      p.name + ' ' + p.house,
    )
  }
  rows.sort((a, b) => a.title.localeCompare(b.title))
  for (const e of [...events].sort((a, b) => b.id - a.id)) {
    if (e.year > w.year) continue
    add(
      'Events',
      e.title,
      'Year ' + e.year + ' · ' + w.towns[e.site].name,
      'event:' + e.id,
      'scroll',
      e.type + ' ' + e.text,
    )
  }
  return rows
}

export function matches(rows: Result[], group: string, query: string) {
  const q = query.trim().toLowerCase()
  const words = q.split(/\s+/)
  const score = (r: Result) => {
    const title = r.title.toLowerCase()
    return title === q ? 0 : title.startsWith(q) ? 1 : title.includes(q) ? 2 : 3
  }
  return rows
    .filter((r) => (!group || r.group === group) && words.every((word) => r.text.includes(word)))
    .sort((a, b) => score(a) - score(b))
}

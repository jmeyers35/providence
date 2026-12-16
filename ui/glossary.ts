import type { World } from './engine.js'

type Term = {
  name: string
  kind: string
  art: string
  detail: string
  target: string
  reign?: [number, number]
}

export type Mention = { part: string; term?: Term }

export function glossary(w: World) {
  const names = new Map<string, Term[]>()
  function add(term: Term, ...aliases: string[]) {
    for (const key of [term.name, ...aliases]) {
      if (key) names.set(key, [...(names.get(key) ?? []), term])
    }
  }

  for (const town of w.towns) {
    const realm = w.realms[town.realm]
    const target = 'town=' + town.id
    add({
      name: town.name,
      kind: 'Town',
      art: 'keep',
      detail:
        (town.capital ? 'Capital of ' : '') +
        realm.name +
        ' · ' +
        town.pop.toLocaleString('en-US') +
        ' people',
      target,
    })
    if (town.priest)
      add({
        name: town.priest.name,
        kind: town.priest.office,
        art: 'books',
        detail: town.name + ' · ' + town.priest.faith,
        target,
      })
  }
  const rulers = new Set<number>()
  for (const realm of w.realms) {
    const target = 'realm=' + realm.id
    add({
      name: realm.name,
      kind: 'Realm',
      art: 'flag',
      detail:
        realm.capital == null
          ? 'Court in exile'
          : realm.ruler + ' of House ' + realm.dynasty + ' · ' + w.towns[realm.capital].name,
      target,
    })
    const line = [...realm.lineage]
    if (realm.leader !== null) line.push({ ...realm, person: realm.leader })
    for (const [i, r] of line.entries()) {
      if (!r.ruler) continue
      const end = line[i + 1]?.accession
      if (r.person != null) rulers.add(r.person)
      add(
        {
          name: r.ruler + ' of House ' + r.dynasty,
          kind: 'Ruler',
          art: 'flag',
          detail:
            realm.name +
            ' · ' +
            (end == null ? 'Took office in year ' + r.accession : 'Years ' + r.accession + '–' + end),
          target: w.people?.[r.person] ? 'person=' + r.person : target,
          reign: [r.accession, end ?? w.year],
        },
        r.ruler,
      )
    }
  }
  for (const p of Object.values(w.people ?? {})) {
    if (!rulers.has(p.id))
      add(
        {
          name: p.name + ' of House ' + p.house,
          kind: 'Court',
          art: 'flag',
          detail: w.realms[p.realm].name + ' · ' + p.trait,
          target: 'person=' + p.id,
        },
        p.name,
      )
  }
  for (const g of [...w.gods, ...(w.oracle?.departed ?? [])]) {
    if (names.has(g.name)) continue
    add({
      name: g.name,
      kind: 'God',
      art: 'sun',
      detail:
        g.domain +
        ('favorite' in g && !g.died
          ? ' · Favors ' + w.realms[g.favorite].name
          : ' · Departed in year ' + g.died),
      target: 'favorite' in g ? 'god=' + g.id : 'event=' + g.id + '&at=' + g.year,
    })
  }
  for (const f of Object.values(w.faiths ?? {})) {
    const target = 'rite=' + encodeURIComponent(f.name)
    if (!names.has(f.name))
      add(
        {
          name: f.name,
          kind: 'Faith',
          art: 'books',
          detail: f.founder ? 'Founded by ' + f.founder : f.doctrine,
          target,
        },
        f.name.startsWith('The ') ? f.name.slice(4) : '',
      )
    if (f.founder && !names.has(f.founder))
      add({ name: f.founder, kind: 'Founder', art: 'books', detail: f.name, target })
  }

  const keys = [...names.keys()].sort((a, b) => b.length - a.length)
  const pattern = keys.map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')
  const words = new RegExp(
    '(?<![\\p{L}\\p{N}_]|House )(' + pattern + ')(?![\\p{L}\\p{N}_]| of House )',
    'gu',
  )
  return (text: string, years: number[]): Mention[] =>
    text.split(words).map((part, i) => {
      if (i % 2 === 0) return { part }
      let options = names.get(part)
      if (options.length > 1) {
        options = options.filter(
          ({ reign }) => reign && years.some((y) => y >= reign[0] && y <= reign[1]),
        )
      }
      return { part, term: options.length === 1 ? options[0] : undefined }
    })
}

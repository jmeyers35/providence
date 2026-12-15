import type { World, Realm, Person, God, Town, Reference } from './engine.js'
import { faithColor } from './map.js'
import { icon, crest } from './art.js'

const number = (n: number) => Math.round(n).toLocaleString('en-US')
const pct = (v: number) => Number((v * 100).toFixed(1)) + '%'
const signed = (n: number) => (n > 0 ? '+' + n : n)
const link = (cmd: string, label: string, cls = 'inline') =>
  `<button class="${cls}" data-do="${cmd}">${label}</button>`
const entry = (ref: Reference, label: string) =>
  link(
    'entry:' + ref.year + ',' + ref.id,
    `<small>Year ${ref.year}</small><span>${label}</span>${icon('next')}`,
    'memory',
  )
const town = (t: Town) => link('town:' + t.id, t.name)
const realm = (r: Realm) => link('realm:' + r.id, r.name)
const faith = (name: string) => link('rite:' + encodeURIComponent(name), name)
const signedColor = (n: number) => (n < 0 ? '#e79982' : n > 0 ? '#94d5b3' : '#b0bfca')
const meter = (n: number, max = 100) =>
  `<span class="measure"><span style="width:${Math.max(0, Math.min(100, (n / max) * 100))}%"></span></span>`
function portrait(w: World, p: Person) {
  const r = w.realms[p.realm],
    age = (p.died ?? w.year) - p.born
  const hair = age > 59 ? '#d7ceaf' : ['#362735', '#834932', '#3e3030', '#b87c46', '#403034'][p.id % 5]
  const [skin, shade] = [
    ['#e7aa78', '#b76b4b'],
    ['#bd7955', '#88402f'],
    ['#f9cd9d', '#c98664'],
    ['#9f6247', '#6d372e'],
  ][(p.id * 17 + p.born) & 3]
  const gold = '#f7cd77',
    dark = '#211c28'
  const blocks: string[] = []
  function paint(c: string, x: number, y: number, width: number, height: number) {
    blocks.push(`<rect x="${x}" y="${y}" width="${width}" height="${height}" fill="${c}"/>`)
  }
  paint('#293847', 0, 0, 24, 24)
  paint('#364b53', 3, 2, 18, 20)
  paint('#41575c', 5, 3, 14, 18)
  paint(dark, 5, 5, 14, 14)
  paint(hair, 6, 4, 12, 12)
  if (p.id % 2) paint(hair, 5, 8, 14, 11)
  paint(r.color, 4, 19, 16, 5)
  paint(r.color, 2, 21, 20, 3)
  paint('#182631', 9, 18, 6, 6)
  paint(shade, 10, 16, 4, 4)
  paint(shade, 7, 8, 10, 8)
  paint(skin, 8, 8, 8, 8)
  paint(shade, 9, 16, 6, 1)
  paint(skin, 9, 15, 5, 2)
  paint(skin, 6, 11, 1, 3)
  paint(shade, 17, 11, 1, 3)
  paint(hair, 7, 7, (p.id % 3) + 2, 3)
  paint(hair, 15, 7, 2, 2 + (p.id % 3))
  for (const x of [9, 14]) {
    paint(hair, x - 1, 10, 3, 1)
    paint(dark, x, 11, 1, 2)
  }
  paint(shade, 11, 13, 2, 1)
  paint('#8f4a41', 11, 15, 3, 1)
  if (age > 28 && p.id % 4 === 0) {
    paint(hair, 8, 14, 2, 3)
    paint(hair, 14, 14, 2, 3)
    paint(hair, 9, 16, 6, 2)
    paint(hair, 10, 18, 4, 1)
  }
  if (p.id === r.leader) {
    paint('#ad6b32', 5, 6, 14, 2)
    paint(gold, 5, 6, 14, 1)
    for (let i = 0; i < 5; i++) paint(gold, 5 + i * 3, 4 - (i % 2 === 0 ? 1 : 0), 2, 3)
    paint(r.color, 11, 5, 2, 2)
  } else paint(hair, 7, 4, 10, 4)
  for (let i = 0; i < 4; i++) {
    paint(gold, 7 + i, 18 + i, 1, 1)
    paint(gold, 16 - i, 18 + i, 1, 1)
  }
  paint(gold, 11, 21, 2, 2)
  return `<svg aria-hidden="true" class="portrait" viewBox="0 0 24 24" shape-rendering="crispEdges">${blocks.join('')}</svg>`
}

function relative(w: World, id: number, title: string) {
  const p = w.people[id]
  if (!p) return ''
  const age = (p.died ?? w.year) - p.born
  return link(
    'person:' + id,
    portrait(w, p) +
      `<span><small>${title} · ${p.died != null ? 'Died at ' : 'Age '}${age}</small><h3>${p.name} of House ${p.house}</h3><p>${p.trait} · ${w.realms[p.realm].name}</p></span>${icon('next')}`,
    'relative',
  )
}

export function court(w: World, r: Realm) {
  if (!w.people) return ''
  if (r.capital === null) return '<p class="empty">This court holds no territory.</p>'
  const origin =
    r.parent == null
      ? ''
      : `<p>In year ${r.founded}, this realm broke from ${realm(w.realms[r.parent])}.</p>`
  return `<section class="court">
 ${origin}<h4>${r.government} · Legitimacy ${number(r.legitimacy)}/100</h4>${meter(r.legitimacy)}
 ${relative(w, r.leader, 'In office since ' + r.accession)}
 ${relative(w, r.heir, r.government === 'Monarchy' ? 'Heir' : 'Nominee')}
 ${r.allies.length ? '<p>Defense pact with ' + r.allies.map((i) => realm(w.realms[i])).join(', ') + '.</p>' : ''}
 </section>`
}
export function biography(w: World, id: number) {
  const p = w.people?.[id]
  if (!p) return '<p class="empty">This person has no surviving record in this year.</p>'
  const r = w.realms[p.realm]
  let ancestor = w.people[p.parent],
    kin = ''
  for (const relation of ['Parent', 'Grandparent', 'Great-grandparent']) {
    if (!ancestor) break
    kin += relative(w, ancestor.id, relation)
    ancestor = w.people[ancestor.parent]
  }
  for (const other of Object.values(w.people))
    if (other.parent === p.id) kin += relative(w, other.id, 'Child')
  kin += relative(w, p.friend, 'Friend') + relative(w, p.rival, 'Rival')
  const role =
    p.id === r.leader
      ? 'Ruler'
      : p.id === r.heir
        ? r.government === 'Monarchy'
          ? 'Heir'
          : 'Nominee'
        : 'Former court member'
  return `<div class="profile">${portrait(w, p)}<div><small>${role} · ${realm(r)}</small><h1>${p.name}</h1><p>House ${p.house}</p></div></div>
 <p>${p.trait} · ${p.died != null ? 'Died in year ' + p.died : 'Age ' + (w.year - p.born)} · Reputation ${signed(p.reputation)}</p>
 <h4>Ambition</h4><h3>${p.ambition}</h3>
 ${p.grudge ? '<h4>Unsettled grievance</h4>' + entry(p.grudge, 'Against ' + w.realms[p.grudge.realm].name) : ''}
 ${kin ? '<h4>Family and ties</h4>' + kin : ''}
 ${
   p.memory.length
     ? '<h4>Remembered events</h4>' +
       [...p.memory]
         .reverse()
         .map((m) => entry(m, m.text))
         .join('')
     : ''
 }`
}

function glyph(name: string) {
  const color = faithColor(name)
  const shapes = [
    'M5 11L12 4L19 11L12 20Z',
    'M6 18L12 5L18 18ZM5 10H19',
    'M12 3V21M4 12H20M7 7L17 17M7 17L17 7',
    'M5 9Q12 0 19 9L12 20Z',
    'M6 6L12 10L18 6L15 17H9Z',
    'M3 12L12 7L21 12L12 17Z',
  ]
  const i = [...name].reduce((n, c) => n + c.charCodeAt(0), 0) % shapes.length
  return `<svg class="sigil" viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="15" fill="${color}" stroke="#dfc290"/><g transform="translate(4,4)" stroke="#f9ebc9" fill="none" stroke-linejoin="round" stroke-width="1.3"><path d="${shapes[i]}"/><circle cx="12" cy="12" r="2" fill="#fff4d7"/></g></svg>`
}

export function census(w: World) {
  const counts: Record<string, number> = {}
  for (const t of w.towns)
    for (const [name, share] of Object.entries(t.beliefs ?? { [t.faith]: 1 }))
      counts[name] = (counts[name] ?? 0) + t.pop * share
  return Object.entries(counts).sort((a, b) => b[1] - a[1])
}
function stripe(parts: [string, number][], total: number) {
  return `<div class="stripe" aria-hidden="true">${parts.map(([name, share]) => `<span style="background:${faithColor(name)};width:${(100 * share) / total}%"></span>`).join('')}</div>`
}
export function directory(w: World) {
  const parts = census(w),
    total = w.towns.reduce((n, t) => n + t.pop, 0)
  const divided = w.towns.filter((t) => Object.keys(t.beliefs ?? {}).length > 1)
  const active = new Set(parts.map(([k]) => k))
  const known = Object.keys(w.faiths ?? {}).filter((k) => !active.has(k))
  return (
    `<div class="census"><h4>${parts.length} living faiths · ${number(total)} people</h4>${stripe(parts, total)}
 ${w.faiths ? '<p>' + divided.length + ' of ' + w.towns.length + ' towns have more than one faith.</p>' : ''}</div>` +
    parts
      .map(([k, n]) =>
        link(
          'rite:' + encodeURIComponent(k),
          `${glyph(k)}<span><h3>${k}</h3><p>${number(n)} followers${w.faiths?.[k]?.parent ? ' · Branch' : ''}</p></span><strong>${pct(n / total)}</strong>`,
          'faith-row',
        ),
      )
      .join('') +
    (known.length
      ? '<h4>Without a congregation</h4><div class="bar">' + known.map(faith).join('') + '</div>'
      : '')
  )
}
export function temple(w: World, t: Town) {
  const p = t.priest,
    c = t.claim,
    q = t.prophecy
  const parts = Object.entries(t.beliefs).sort((a, b) => b[1] - a[1])
  return `<section class="temple"><h4>Local worship</h4>${stripe(parts, 1)}
 ${parts.map(([k, n]) => link('rite:' + encodeURIComponent(k), `${glyph(k)}<span>${k}</span><strong>${pct(n)}</strong>`, 'faith-row compact')).join('')}
 <h4>${p.office} · Authority ${number(p.authority)}/100</h4>
 <h3>${p.name}</h3><p>Serving ${faith(p.faith)} since year ${p.since}.</p>
 ${c ? '<h4>Who sent the sign?</h4>' + entry(c, (w.gods[c.god]?.name ?? c.godName) + ' acted. ' + (c.disputed ? (c.forgery ? 'The false attribution was challenged against ' : 'The god disputed the attribution to ') + (c.original ?? c.rival) + '.' : c.priest + ' credited ' + c.credit + '.')) : ''}
 ${q ? '<h4>Prediction · ' + q.name + '</h4>' + entry(q, q.prediction) : ''}</section>`
}
export function rite(w: World, name: string) {
  const f = w.faiths?.[name]
  const towns = w.towns
    .map<[Town, number]>((t) => [t, t.beliefs?.[name] ?? Number(t.faith === name)])
    .filter(([, n]) => n > 0)
    .sort((a, b) => b[1] * b[0].pop - a[1] * a[0].pop)
  const branches = Object.values(w.faiths ?? {}).filter((k) => k.parent === name)
  const patron = f?.patron ?? w.gods.find((g) => g.name === name)?.id
  const notes = towns.filter(([t]) => t.priest?.faith === name)
  const claims = w.towns.filter((t) => t.claim?.credit === name && w.gods[t.claim.god]?.name !== name)
  return `<div class="profile">${glyph(name)}<div><small>${f?.doctrine ?? 'Tradition'}</small><h1>${name}</h1><p>${number(towns.reduce((n, [t, v]) => n + t.pop * v, 0))} followers</p></div></div>
 <p>${patron != null ? 'Divine patron · ' + link('god:' + patron, w.gods[patron].name) : 'No named patron in the Pantheon.'}</p>
 ${f ? `<blockquote>“${f.verse}”<small>${f.book}</small></blockquote><h4>Teaching</h4><h3>${f.tenet}</h3><p>${f.effect}</p>` : ''}
 ${f?.origin ? '<h4>Founding</h4>' + entry(f.origin, (f.parent ? f.founder + ' broke with ' + f.parent : 'The Oracle called ' + name) + ' in ' + w.towns[f.seat].name + '.') : ''}
 ${branches.length ? '<h4>Branches</h4><div class="bar">' + branches.map((k) => faith(k.name)).join('') + '</div>' : ''}
 ${claims.length ? '<h4>Disputed credit</h4>' + claims.map((t) => entry(t.claim, (w.gods[t.claim.god]?.name ?? t.claim.godName) + ' acted in ' + t.name + '.')).join('') : ''}
 ${notes.length ? '<h4>Priesthood</h4>' + notes.map(([t]) => '<p>' + t.priest.office + ' ' + t.priest.name + ' · ' + town(t) + '</p>').join('') : ''}
 <h4>Congregations</h4>${towns.map(([t, n]) => link('town:' + t.id, crest(w.realms[t.realm]) + `<span>${t.name} · ${number(t.pop * n)}</span><strong>${pct(n)}</strong>`, 'faith-row compact')).join('') || '<p>No recorded worshippers this year.</p>'}`
}

export function plan(w: World, g: God, full = false) {
  const p = g.plan
  if (!p) return ''
  const sentiments = Object.entries(g.attitudes)
    .filter(([, n]) => n)
    .sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))
  return (
    `<div class="plan"><small>Vow · Year ${p.since} to ${p.until}</small><h3>${p.aim}</h3>${meter(p.progress, p.target)}<p>${p.progress} / ${p.target} ${p.unit} · ${town(w.towns[p.site])}</p></div>` +
    (full
      ? `${sentiments.length ? '<h4>Attitudes toward faiths</h4>' + sentiments.map(([name, n]) => `<p>${faith(name)} <b style="color:${signedColor(n)}">${signed(n)}</b></p>`).join('') : ''}
 ${
   g.vows.length
     ? '<h4>Promises and challenges</h4>' +
       [...g.vows]
         .reverse()
         .map((v) => entry(v, v.text))
         .join('')
     : ''
 }`
      : '')
  )
}
export function pacts(w: World) {
  if (!w.pacts?.length) return ''
  return (
    '<h4>Negotiations and pacts</h4>' +
    w.pacts
      .map((p) =>
        entry(
          p,
          w.gods[p.from].name +
            ' and ' +
            w.gods[p.to].name +
            ' · ' +
            w.towns[p.site].name +
            ' · ' +
            p.status +
            ' until year ' +
            p.until +
            '. ' +
            p.terms +
            (p.grain != null ? ' ' + p.grain + ' rations remain.' : ''),
        ),
      )
      .join('')
  )
}

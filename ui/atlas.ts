import { gazette, illustrate, hypothetical, readFollows, follow, toggle, type Page } from './gazette.js'
import { period } from './chronicle.js'
import type { World, Town, ChronicleEvent } from './engine.js'
import './browser.js'
import { customs, emblem, localName, secondTradition } from './culture.js'
import { directoryFor, matches } from './finder.js'
import { menu } from './desktop.js'
import { heaven, divinity, sanctuary, church } from './heavens.js'
import { court, biography, temple, directory, rite, plan, pacts } from './society.js'
import { generate } from './engine.js'
import { mount, realmLabel } from './map.js'
import { icon, seal, category, crest } from './art.js'

menu('atlas')

type Scene =
  | { name: 'rite'; id: string }
  | { name: 'home'; limit?: number }
  | { name: 'realms' | 'gods' | 'faiths' }
  | { name: 'god' | 'person' | 'realm' | 'town' | 'event'; id: number; uid?: number }
type SearchState = { query: string; scope: string; scroll: number; limit: number }
type SavedView = {
  scene: Scene
  year: number
  at: number
  reading: boolean
  layer: string
  group: string
  position: ReturnType<typeof map.position>
  scroll: number
  search?: SearchState
  paper?: Page
}
const $ = <T extends HTMLElement = HTMLElement>(q: string) => document.querySelector<T>(q)
const escape = (s: unknown) =>
  String(s)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replace('had laid aside enough grain for 0 months.', 'had less than a month of grain in reserve.')
    .replace(/\b1 months\b/g, '1 month')
const num = (n: number) => n.toLocaleString('en-US')
const total = (towns: Town[]) => towns.reduce((sum, t) => sum + t.pop, 0)
const time = $<HTMLInputElement>('#time'),
  panel = $('#panel'),
  dialog = $<HTMLDialogElement>('dialog')
const layers: Record<string, string> = { realms: 'Political', terrain: 'Terrain', faith: 'Faiths' }
const groups: Record<string, string[]> = {
  'All events': [],
  Politics: ['crown', 'dynasty', 'reform', 'founding', 'alliance', 'war', 'revolt'],
  'Courts and families': ['crown', 'dynasty', 'reform', 'alliance', 'founding'],
  'Divine affairs': [
    'divine',
    'pact',
    'dispute',
    'miracle',
    'ambition',
    'evidence',
    'birth',
    'death',
    'fading',
    'bond',
    'deceit',
    'letter',
    'prayer',
    'command',
  ],
  'Prayers and temples': ['prayer', 'command', 'church', 'evidence', 'prophecy', 'schism'],
  Markets: ['market', 'trade', 'famine', 'drought', 'invention'],
  Livelihoods: ['custom', 'market', 'migration', 'trade', 'invention'],
  Calamities: ['plague', 'drought', 'famine'],
  Belief: ['divine', 'evidence', 'faith', 'prophecy', 'dispute', 'schism'],
}
let playId = 0,
  sessionHintSeen = false
let head: World,
  world: World,
  map: ReturnType<typeof mount>,
  layer = 'realms',
  scene: Scene = { name: 'home' },
  group = 'All events',
  playing = false,
  requestId = 0,
  preview: number
const events = new Map<number, ChronicleEvent>(),
  frames = new Map<number, World>()
let paper: Page
function floorYear() {
  let id = world.serial
  while (id > 0 && events.has(id)) id--
  return id === 0 ? -1 : (events.get(id + 1)?.year ?? world.year)
}
const put = (w: World) => {
  frames.set(w.year, w)
  if (frames.size > 65) frames.delete(frames.keys().next().value)
  for (const e of w.events) events.set(e.id, e)
  return w
}
async function get(path: string) {
  const r = await fetch('/api/' + path)
  if (!r.ok) throw Error('Archive unavailable')
  return r.json()
}
async function frame(y: number) {
  return frames.get(y) ?? put(await get('world?year=' + y))
}
async function range(since: number, until: number) {
  const list: ChronicleEvent[] = await get(`events?since=${since}&until=${until}`)
  list.forEach((e) => events.set(e.id, e))
  return list
}
function notice(text = '') {
  $('#notice').textContent = text
  $('#notice').hidden = !text
}
function hover(id: number | null, x: number, y: number) {
  const tip = $('#tip')
  tip.hidden = id == null
  if (id == null) return
  const t = world.towns[id]
  tip.innerHTML = `<strong>${t.name}</strong> · ${realmLabel(t, world)}<br>${num(t.pop)} people · ${t.faith}`
  tip.style.left = Math.min(x + 16, innerWidth - tip.offsetWidth - 12) + 'px'
  const above = y - tip.offsetHeight - 16
  tip.style.top = (above >= 12 ? above : y + 16) + 'px'
}
const btn = (cmd: string, text: string, cls = '') =>
  `<button class="${cls}" data-do="${cmd}">${text}</button>`
const action = (cmd: string, text: string) => btn(cmd, text, 'bordered')
const row = (cmd: string, mark: string, title: string, text: string) =>
  btn(cmd, mark + `<span><h3>${title}</h3><p>${text}</p></span>` + icon('next'), 'row')
const facts = (pairs: [string, string | number][]) =>
  '<div class="facts">' +
  pairs.map(([title, text]) => `<div><small>${title}</small>${text}</div>`).join('') +
  '</div>'
function eventButton(e: ChronicleEvent) {
  return btn(
    'event:' + e.id,
    seal(e.type) +
      `<span><span class="meta"><em>Year ${e.year}</em><b>◆</b>${category(e.type)}</span><h3>${escape(e.title)}</h3><p>${escape(e.text)}</p></span>`,
    'event',
  )
}
function list(records: ChronicleEvent[]) {
  return records.length
    ? [...records].reverse().map(eventButton).join('')
    : '<p class="empty">No entries in these years.</p>'
}
function heading(title: string, mark: string, back?: string, filter = false) {
  const previous = history.state?.fromAtlas ? 'back' : back === 'home' ? null : back
  const arrow =
    previous && !filter
      ? `<button data-do="${previous}" aria-label="Back" title="Back">${icon('back')}Back</button>`
      : icon(mark)
  $('#panelHead').innerHTML =
    arrow +
    `<h2>${title}</h2>` +
    `<button class="expand" data-do="expand" aria-label="${$('main').classList.contains('reading') ? 'Show map' : 'Expand panel'}">${icon('fit')}</button>` +
    (filter
      ? `<button data-do="filter" aria-label="Filter chronicle">${icon('filter')}Filter</button>`
      : `<button data-do="home" title="Return to chronicle" aria-label="Return to chronicle">${icon('close')}</button>`)
}
function chronicle() {
  heading('Chronicle', 'scroll', null, true)
  const first = floorYear()
  const limit = (scene.name === 'home' && scene.limit) || 80
  const records = [...events.values()]
    .filter(
      (e) =>
        e.year >= first &&
        e.year <= world.year &&
        (!groups[group].length || groups[group].includes(e.type)),
    )
    .sort((a, b) => a.id - b.id)

  return (
    (group === 'All events'
      ? ''
      : btn('filter:All events', group + ' ' + icon('close'), 'more bordered')) +
    list(records.slice(-limit)) +
    (records.length > limit || first >= 0 ? btn('older', 'Earlier years', 'more bordered') : '')
  )
}
function townRow(t: Town) {
  return row(
    'town:' + t.id,
    crest(world.realms[t.realm]),
    t.name + (t.capital ? ' · Capital' : ''),
    num(t.pop) + ' people · ' + t.faith,
  )
}
function kingdoms() {
  heading('Realms', 'castle')
  return (
    facts([
      ['Population', num(total(world.towns))],
      ['Settlements', world.towns.length],
    ]) +
    [...world.realms]
      .sort((a, b) => Number(a.capital === null) - Number(b.capital === null))
      .map((r) => {
        const towns = world.towns.filter((t) => t.realm === r.id)
        return row(
          'realm:' + r.id,
          crest(r),
          r.name,
          towns.length
            ? `${r.ruler} of House ${r.dynasty} · ${num(total(towns))}${r.government ? '<br>' + r.government : ''}`
            : 'In exile',
        )
      })
      .join('') +
    btn('faiths', 'Explore the faiths ' + icon('next'), 'more bordered')
  )
}
function kingdom(id: number) {
  const r = world.realms[id],
    towns = world.towns.filter((t) => t.realm === id)
  heading(r.name, 'castle', 'realms')
  const friends = r.ties.flatMap((value, i) =>
    value && i !== r.id ? [world.realms[i].name + (value > 0 ? ' (trade)' : ' (rival)')] : [],
  )
  return (
    `<div class="feature"><div class="bar">${crest(r)}<h3>${r.capital === null ? 'Court in exile' : r.government ? 'House ' + r.dynasty : r.ruler + ' of House ' + r.dynasty}</h3></div>
 ${facts([
   ['Disposition', r.trait],
   ['Accession', 'Year ' + r.accession],
   ['Population', num(total(towns))],
   ['Capital', world.towns[r.capital]?.name ?? 'Lost'],
 ])}
 ${court(world, r)}
 ${friends.length ? '<p>' + friends.join(' · ') + '</p>' : ''}
 ${follow(world, 'realm:' + id, r.name, 'realm:' + id)}
 ${follow(world, 'house:' + id + ':' + r.dynasty, 'House ' + r.dynasty, 'realm:' + id)}
 ${
   r.lineage.length
     ? '<details><summary>Recent rulers</summary>' +
       [...r.lineage]
         .reverse()
         .map(
           (l) =>
             `<p>Year ${l.accession} · ${world.people?.[l.person] ? btn('person:' + l.person, l.ruler + ' of House ' + l.dynasty, 'inline') : l.ruler + ' of House ' + l.dynasty}</p>`,
         )
         .join('') +
       '</details>'
     : ''
 }</div>` +
    towns.map(townRow).join('') +
    '<h4>In the chronicle</h4>' +
    list(world.events.filter((e) => e.realm === id || e.to === id).slice(-10))
  )
}
function customRecord(t: Town) {
  const key = t.culture?.custom
  const former = t.culture?.past.filter((k) => k !== key).map((k) => localName(t, k))
  const names = former?.length ? '<p>Earlier names · ' + former.join(', ') + '</p>' : ''
  if (!key) return names
  const style = customs[key]
  const { since, memories } = t.culture
  const origin = memories[key]
  const source = origin.id
    ? 'visit:' + origin.year + ',' + origin.id
    : 'record:' + origin.year + ',' + encodeURIComponent('town:' + origin.site)
  const other = secondTradition(t)
  const neighbor = other && world.towns[memories[other].site]
  const influence = neighbor && neighbor !== t ? ' from ' + neighbor.name : ''
  return `<div class="custom">
    <h4>Local custom · Since year ${since}</h4>
    <div class="bar">${emblem(key)}<div><h3>${style.name}</h3>
      <small>Called ${localName(t, key)} · ${style.roof}</small></div></div>
    <p>${style.effect}</p>
    ${btn(source, style.memory + ' · ' + world.towns[origin.site].name + ', year ' + origin.year + icon('next'), 'inline')}
    <p>The local greeting “${style.greeting}” means “${style.meaning}.” ${style.rite}</p>
    ${other ? `<p>Some families also say “${customs[other].greeting}” and keep the ${customs[other].roof} of the ${customs[other].name}${influence}.</p>` : ''}
    ${names}
  </div>`
}

function settlement(id: number) {
  const t = world.towns[id],
    r = world.realms[t.realm]
  heading('Town of ' + t.name, 'town', 'home')
  const roads = world.routes
    .filter((a) => a.includes(id))
    .map(([a, b]) => (a === id ? 'To ' + world.towns[b].name : 'From ' + world.towns[a].name))
  return (
    row(
      'realm:' + r.id,
      crest(r),
      realmLabel(t, world),
      'Ruled by ' + r.ruler + ' of House ' + r.dynasty,
    ) +
    `<div class="town-links">${action('classic:' + id, icon('town') + 'View live town')}${action('ledger:' + id, icon('ledger') + 'Economy')}</div>` +
    facts([
      ['Population', num(t.pop)],
      ['Grain reserve', ((12 * t.food) / t.pop).toFixed(1) + ' months'],
      ['Soil health', Math.round(t.soil * 100) + '%'],
      ['Agriculture', t.tech + ' of 5'],
    ]) +
    '<p>' +
    [
      t.stress ? 'Drought' : '',
      t.ward ? 'Blessed rains' : '',
      t.plague ? 'Fever' : '',
      t.might ? 'Divine banner' : '',
      ...roads,
    ]
      .filter(Boolean)
      .join(' · ') +
    '</p>' +
    customRecord(t) +
    (t.market
      ? '<h4>' +
        t.market.specialty +
        ' market</h4>' +
        facts([
          ['Silver', num(t.market.cash)],
          ['Grain debt', num(t.market.debt)],
          ['Timber', num(t.market.timber)],
          ['Tools', num(t.market.tools)],
          ...(world.year > world.economy.since
            ? ([
                ['Grain price', t.market.price.toFixed(2) + ' silver'],
                ['Harvest', num(t.market.harvest)],
                ['Imports', t.market.imports.toFixed(2) + ' silver'],
                ['Exports', t.market.exports.toFixed(2) + ' silver'],
              ] satisfies [string, string][])
            : []),
        ]) +
        (t.market.debt
          ? '<p>Payment due to ' +
            world.towns[t.market.creditor].name +
            ' in year ' +
            t.market.due +
            '.</p>'
          : '')
      : '') +
    (t.priest
      ? `<h4>Pressure for independence · ${Math.round(t.identity)}/100</h4>` + temple(world, t)
      : row('rite:' + encodeURIComponent(t.faith), seal('faith'), t.faith, 'Local faith')) +
    sanctuary(world, t) +
    '<h4>Town records</h4>' +
    list(world.events.filter((e) => e.site === id || e.other === id))
  )
}
function religions() {
  heading('Faiths', 'book')
  return directory(world)
}
function tradition(name: string) {
  heading('Faiths', 'book', 'faiths')
  return (
    follow(
      world,
      'faith:' + (world.faiths?.[name]?.origin?.id ?? name),
      name,
      'rite:' + encodeURIComponent(name),
    ) +
    rite(world, name) +
    church(world, name) +
    '<h4>Signs and conversions</h4>' +
    list(
      world.events.filter(
        (e) =>
          e.faith === name ||
          e.previous === name ||
          e.credit === name ||
          (['divine', 'faith'].includes(e.type) && (e.text + e.title).includes(name)),
      ),
    )
  )
}
function life(id: number) {
  const p = world.people?.[id]
  heading('Court record', 'castle', p ? 'realm:' + p.realm : 'realms')
  return (
    (p
      ? follow(world, 'person:' + id, p.name, 'person:' + id) +
        follow(world, 'house:' + p.realm + ':' + p.house, 'House ' + p.house, 'person:' + id)
      : '') + biography(world, id)
  )
}
function pantheon() {
  heading('Gods of the Pantheon', 'sun')
  if (world.oracle) return heaven(world) + pacts(world)
  return (
    pacts(world) +
    world.gods
      .filter((g) => !g.died)
      .map(
        (
          g,
        ) => `<div class="feature"><div class="bar">${seal(['trade', 'war', 'divine'][g.id] ?? 'miracle')}<h3>${g.name} · ${g.domain}</h3></div>
 ${g.plan ? plan(world, g) : '<blockquote>' + g.intent + '</blockquote>'}
 ${facts([
   ['Power', g.power + ' / 7'],
   ['Favored realm', world.realms[g.favorite].name],
 ])}
 <p>${g.relations.flatMap((n, i) => (i === g.id || world.gods[i].died ? [] : [world.gods[i].name + ' ' + (n > 0 ? '+' + n : n)])).join(' · ')}</p>
 ${action('god:' + g.id, 'Public record ' + icon('next'))}</div>`,
      )
      .join('')
  )
}
function deity(id: number) {
  const g = world.gods[id]
  heading(g.name, 'sun', 'gods')
  return (
    follow(world, 'god:' + (g.uid ?? g.id), g.name, 'god:' + id) +
    divinity(world, g) +
    (g.portrait ? '<blockquote>' + escape(g.portrait) + '</blockquote>' : '') +
    '<h4>' +
    g.domain +
    '</h4><p>' +
    g.intent +
    '</p>' +
    (g.died ? '' : plan(world, g, true)) +
    (world.oracle && !g.died
      ? '<h4>Allegiances</h4>' +
        row(
          'realm:' + g.favorite,
          crest(world.realms[g.favorite]),
          world.realms[g.favorite].name,
          'Favored realm',
        ) +
        g.relations
          .map((n, i) =>
            i === id || world.gods[i].died
              ? ''
              : row('god:' + i, seal('divine'), world.gods[i].name, 'Trust ' + (n > 0 ? '+' : '') + n),
          )
          .join('')
      : '') +
    '<h4>Recent decisions</h4>' +
    ([...g.memory]
      .reverse()
      .map((m) => {
        const kind = ['whisper', 'promise', 'decline'].includes(m.kind) ? 'Private letter' : m.kind
        return `<blockquote>“${escape(m.speech)}”<small>Year ${m.year} · ${kind} · ${world.towns[m.site].name} · ${m.source}</small></blockquote>`
      })
      .join('') || 'No decisions yet.') +
    '<h4>Interventions</h4>' +
    list(world.events.filter((e) => (e.god === id || e.peer === id) && e.year >= (g.born ?? 0)))
  )
}
function detail(id: number) {
  const e = events.get(id)
  heading('Event record', 'scroll', 'home')
  const before = events.get(e.cause)
  const deadline = e.pact === 'kept' || e.pact === 'broken' ? 'in year ' + e.year : 'at the next council'
  const effects = [...events.values()]
    .filter((a) => (a.cause === e.id || a.actionId === e.id) && a.year <= world.year)
    .sort((a, b) => a.id - b.id)
  return (
    `<div class="feature"><div class="bar">${seal(e.type)}<small>Year ${e.year} · ${category(e.type)} ${e.source ? ' · ' + e.source : ''}</small></div>
 <h1>${escape(e.title)}</h1><p>${escape(e.text)}</p>
 ${e.pact ? `<p><b>Terms</b> · Rain for ${escape(world.towns[e.site].name)} ${deadline}${e.rival ? ' · Against ' + escape(e.rival) : ''}</p>` : ''}
 <div class="bar">${action('town:' + e.site, icon('pin') + world.towns[e.site].name)}${action('watch:' + id, icon('play') + 'Replay')}${action('story:' + id, 'Read story')}
 ${e.actionId ? action('visit:' + e.year + ',' + e.actionId, 'See the decision') : ''}
 ${world.economy && e.year >= world.economy.since && ['market', 'trade', 'famine', 'drought', 'prophecy', 'alliance', 'dispute'].includes(e.type) ? action('ledger:' + e.site + ',' + e.year, icon('ledger') + 'Ledger') : ''}
 ${world.people?.[e.person] ? action('person:' + e.person, world.people[e.person].name) : ''}
 ${e.predecessor && world.faiths?.[e.predecessor] ? action('rite:' + encodeURIComponent(e.predecessor), 'Relic of ' + escape(e.predecessor)) : ''}
 ${e.faith && world.faiths?.[e.faith] ? action('rite:' + encodeURIComponent(e.faith), e.faith) : ''}
 ${e.to != null ? action('realm:' + e.to, world.realms[e.to].name) : ''}
 ${e.god != null ? ((world.gods[e.god]?.born ?? 0) > e.year ? action('visit:' + e.year + ',' + e.id, 'Visit this year') : action('god:' + e.god, world.gods[e.god].name)) : ''}</div></div>` +
    (before ? '<h4>What led to this</h4>' + eventButton(before) : '') +
    (effects.length ? '<h4>What followed</h4>' + effects.map(eventButton).join('') : '') +
    '<h4>Nearby in time</h4>' +
    list(
      [...events.values()].filter(
        (a) =>
          a.id !== id &&
          a.id !== e.cause &&
          a.id !== e.actionId &&
          a.actionId !== id &&
          a.cause !== id &&
          a.year <= world.year &&
          Math.abs(e.year - a.year) <= 5 &&
          a.site === e.site,
      ),
    )
  )
}
const screens = {
  home: chronicle,
  realms: kingdoms,
  realm: kingdom,
  town: settlement,
  faiths: religions,
  rite: tradition,
  person: life,
  gods: pantheon,
  god: deity,
  event: detail,
}
function render(keep = false) {
  const pos = panel.scrollTop
  if (scene.name === 'god' && (!world.gods[scene.id] || scene.uid !== world.gods[scene.id].uid))
    scene = { name: 'gods' }
  if (
    (scene.name === 'realm' && !world.realms[scene.id]) ||
    (scene.name === 'person' && !world.people?.[scene.id])
  )
    scene = { name: 'realms' }
  if (scene.name === 'rite') {
    const faith = scene.id
    if (!world.faiths?.[faith] && !world.towns.some((t) => t.faith === faith)) scene = { name: 'faiths' }
  }
  panel.innerHTML =
    scene.name === 'rite'
      ? tradition(scene.id)
      : screens[scene.name]('id' in scene ? scene.id : undefined)
  panel.scrollTop = keep ? pos : 0
  const tab =
    dialog.open && paper && !paper.story
      ? 'gazette'
      : ['faiths', 'rite'].includes(scene.name)
        ? 'faiths'
        : ['realm', 'realms', 'person'].includes(scene.name)
          ? 'realms'
          : ['god', 'gods'].includes(scene.name)
            ? 'gods'
            : 'home'
  document.querySelectorAll<HTMLButtonElement>('nav button').forEach((b) => {
    const active = b.dataset.do === tab
    b.classList.toggle('active', active)
    if (active) b.setAttribute('aria-current', 'page')
    else b.removeAttribute('aria-current')
  })
  $('#mapHint').hidden = scene.name !== 'home' || !!sessionHintSeen
  map.update(
    world,
    layer,
    scene.name === 'event' ? events.get(scene.id).site : scene.name === 'town' ? scene.id : null,
  )
  $('#date').textContent = 'Year ' + world.year
  time.value = String(world.year)
  const now = world.year === head.year
  $('#live').classList.toggle('now', now)
  $('#live').innerHTML = now ? '<b></b>Live' : 'Go live'
}
function ticks() {
  time.max = String(head.year)
  if (!head.year) {
    $('#ticks').innerHTML = '<span style="left:0%">0</span>'
    return
  }
  const count = time.offsetWidth < 350 ? 3 : time.offsetWidth < 600 ? 5 : 8
  const unit = Math.pow(10, Math.floor(Math.log10(head.year / count)))
  const spacing = Math.max(1, Math.ceil(head.year / count / unit) * unit)
  let marks = ''
  for (let i = 0; i <= head.year; i += spacing < 5 ? spacing : spacing / 5) {
    const label = i % spacing === 0
    marks += `<span style="left:${(i / head.year) * 100}%" class="${label ? '' : 'minor'}">${label ? i : ''}</span>`
  }
  $('#ticks').innerHTML = marks
}
function stop() {
  playId++
  playing = false
  $('#play').innerHTML = icon('play')
  $('#play').setAttribute('aria-label', 'Play history')
}
async function seek(year: number) {
  clearTimeout(preview)
  const ticket = ++requestId
  const next = year === head.year ? head : await frame(year)
  if (ticket !== requestId) return
  world = next
  if (scene.name === 'event' && events.get(scene.id).year > year) scene = { name: 'home' }
  render()
}
async function play(end = head.year) {
  if (playing) return stop()
  const run = ++playId
  playing = true
  $('#play').innerHTML = icon('pause')
  $('#play').setAttribute('aria-label', 'Pause history')
  if (world.year >= end) await seek(Math.max(0, end - 10))
  while (playing && run === playId && world.year < end) {
    await new Promise((r) => setTimeout(r, 950))
    if (!playing || run !== playId) return
    await seek(world.year + 1)
  }
  if (run === playId) stop()
}
function show(html: string) {
  paper = null
  $('article').innerHTML = html
  if (!dialog.open) dialog.showModal()
  dialog.scrollTop = 0
}
let lastQuery = ''
async function find(saved?: SearchState) {
  const selected = world
  const since = Math.max(-1, selected.year - 500)
  show(`<div class="kicker">Find in the atlas · Year ${selected.year}</div>
  <div class="lookup"><input id="query" type="search" aria-label="Search the atlas" placeholder="Name, place, event or year" autocomplete="off">
  <select id="scope" aria-label="Search category"><option value="">All records</option>${['Towns', 'Realms', 'Gods', 'Faiths', 'People', 'Events'].map((k) => '<option>' + k + '</option>').join('')}</select></div>
  <div id="found" role="status"></div><div id="results"></div>`)
  const input = $<HTMLInputElement>('#query'),
    scope = $<HTMLSelectElement>('#scope'),
    results = $('#results'),
    status = $('#found')
  input.value = saved?.query ?? lastQuery
  scope.value = saved?.scope ?? ''
  input.focus()
  input.select()
  let rows = directoryFor(selected, selected.events)
  let note = 'Loading earlier events…'
  const refresh = (limit = 50) => {
    lastQuery = input.value
    const found = matches(rows, scope.value, input.value)
    const year = /^\d+$/.test(input.value.trim()) ? Number(input.value) : null
    const jump = year != null && year <= head.year && !scope.value
    status.textContent = (found.length === 1 ? '1 match' : found.length + ' matches') + ' · ' + note
    results.innerHTML =
      (jump ? row('year:' + year, icon('play'), 'Go to year ' + year, 'Atlas and chronicle') : '') +
      found
        .slice(0, limit)
        .map((r) => row(r.command, icon(r.mark), escape(r.title), r.group + ' · ' + escape(r.detail)))
        .join('') +
      (!jump && !found.length ? '<p class="empty">Try a shorter name or choose All records.</p>' : '')
    if (found.length > limit) {
      const more = document.createElement('button')
      more.className = 'more bordered'
      more.textContent = 'Show more results'
      more.onclick = () => {
        const top = results.scrollTop
        refresh(limit + 50)
        results.scrollTop = top
        results.querySelectorAll('button')[limit + Number(jump)]?.focus({ preventScroll: true })
      }
      results.append(more)
    }
    results.scrollTop = 0
  }
  input.oninput = scope.onchange = () => refresh()
  input.onkeydown = (e) => {
    if (e.key === 'Enter') results.querySelector('button')?.click()
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      results.querySelector('button')?.focus()
    }
  }
  refresh()
  try {
    const records = await range(since, selected.year)
    if (!dialog.open || !input.isConnected) return
    rows = directoryFor(selected, records)
    note = 'Events from year ' + (since + 1) + ' to ' + selected.year
  } catch {
    note = 'Only recently loaded events available'
  }
  if (input.isConnected && dialog.open) {
    const scroll = saved?.scroll ?? results.scrollTop
    const focus =
      document.activeElement instanceof HTMLElement && results.contains(document.activeElement)
        ? document.activeElement.dataset.do
        : null
    refresh(Math.max(50, saved?.limit ?? 0, results.children.length))
    results.scrollTop = scroll
    if (focus)
      Array.from(results.querySelectorAll('button'))
        .find((b) => b.dataset.do === focus)
        ?.focus({ preventScroll: true })
  }
}
function about() {
  show(`<div class="kicker">Atlas guide</div><h1>Providence</h1>
  <p>One year passes every five minutes, even when nobody is watching. Every six years a god can intervene. The Oracle calls new gods into the world as seats open.</p>
  ${facts([
    ['Year', head.year],
    ['Population', num(total(head.towns))],
    ['Realms', new Set(head.towns.map((t) => t.realm)).size],
    ['Living gods', head.gods.filter((g) => !g.died).length],
  ])}
  <p>Larger towns have more people. Gold crowns mark capitals. Select a town on the map for its people and trade. Choose Towns to see its streets. Use Find or press / to look up names, events or years.</p>
  <p>Open a chronicle entry to trace its causes. Drag the timeline or choose the year to travel back. Go live returns to the present.</p>
  <p>Open Gazette to browse past issues. Follow a story, person, god, realm, house or faith to save a link in the Gazette on this browser.</p>
  <p>Divine records mark decisions made by a model or by instinct. Both follow the same rules.</p>`)
}
async function openPaper(page: Page) {
  const ticket = ++requestId
  show('<h1>Reading the archives…</h1>')
  const { html, frames, issue } = await gazette(page, get, frame, head.year)
  if (!dialog.open || ticket !== requestId) return
  show(html)
  paper = issue ? { ...page, ...issue } : page
  if (issue) {
    const picker = $<HTMLSelectElement>('#issue')
    picker.onchange = () => navigate('edition:' + picker.value).catch(failed)
    render(true)
  }
  illustrate(dialog, frames)
  if (page.expanded && $('article details')) $<HTMLDetailsElement>('article details').open = true
  if (
    page.compared &&
    $('#comparison') &&
    dialog.querySelector('[data-do="compare:' + page.compared + '"]')
  )
    await go('compare:' + page.compared)
  const focus = Array.from(dialog.querySelectorAll<HTMLButtonElement>('button[data-do]')).find(
    (b) => b.dataset.do === page.focus,
  )
  ;(focus ?? $<HTMLButtonElement>('.close')).focus({ preventScroll: true })
  dialog.scrollTop = page.scroll ?? 0
}
function paperView() {
  if (!dialog.open || !paper) return null
  return {
    ...paper,
    expanded: $<HTMLDetailsElement>('article details')?.open,
    scroll: dialog.scrollTop,
    focus: document.activeElement instanceof HTMLElement ? document.activeElement.dataset.do : null,
  }
}
async function go(command: string) {
  const [name, arg] = command.split(':')
  const id = Number(arg)
  if (name !== 'layers') {
    $('#layers').hidden = true
    $('.map-menu>button').setAttribute('aria-expanded', 'false')
  }
  if (!map) return
  if (name === 'subscribe' || name === 'follow') {
    toggle(world, arg, name === 'follow' ? id : undefined)
    if (dialog.open && paper) return openPaper(paperView())
    render(true)
    return
  }
  if (name === 'compare') {
    const container = $('#comparison')
    container.textContent = 'Checking the recorded years…'
    try {
      const result = await hypothetical(arg, get)
      if (container.isConnected) {
        container.innerHTML = result
        paper.compared = arg
        container.scrollIntoView({ block: 'nearest' })
      }
    } catch {
      container.textContent = 'Could not verify the recorded replay. No comparison made.'
    }
    return
  }
  if (dialog.open) dialog.close()
  if (name === 'expand') {
    const reading = $('main').classList.toggle('reading')
    $('#panelHead .expand').setAttribute('aria-label', reading ? 'Show map' : 'Expand panel')
    return
  }
  if (['home', 'live', 'watch', 'year'].includes(name)) $('main').classList.remove('reading')
  if (name === 'back') return history.back()
  if (name === 'play') return play()
  if (name === 'plus') return map.zoom(1.32)
  if (name === 'minus') return map.zoom(1 / 1.32)
  if (name === 'fit') return map.reset()
  if (name === 'layers') {
    $('#layers').innerHTML = Object.entries(layers)
      .map(([key, label]) => btn('layer:' + key, label + (key === layer ? icon('check') : '')))
      .join('')
    $('#layers').hidden = !$('#layers').hidden
    $('.map-menu>button').setAttribute('aria-expanded', String(!$('#layers').hidden))
    return
  }
  stop()
  clearTimeout(preview)
  const ticket = ++requestId
  if (name === 'find') return find()
  if (name === 'record') {
    const [year, encoded] = arg.split(',')
    const target = decodeURIComponent(encoded)
    if (target === 'ledger') {
      location.href = 'ledger.html?until=' + Number(year)
      return
    }
    const next = await frame(+year)
    if (ticket !== requestId) return
    world = next
    return go(target)
  }
  if (name === 'gazette' || name === 'edition') {
    const until = name === 'gazette' ? head.year : id
    return openPaper({ until })
  }
  if (name === 'earlier') return openPaper({ ...paper, before: id, scroll: 0 })
  if (name === 'story' || name === 'latest') {
    const until = name === 'latest' ? head.year : (paper?.until ?? world.year)
    return openPaper({ until, story: id })
  }
  if (name === 'year') {
    scene = { name: 'home' }
    map.reset()
    return seek(id)
  }
  if (name === 'classic') {
    const town = arg ?? (scene.name === 'town' ? scene.id : null)
    location.href = 'classic.html' + (town == null ? '' : '?town=' + town)
    return
  }
  if (name === 'ledger') {
    const p = new URLSearchParams()
    if (world.year !== head.year) p.set('until', String(world.year))
    if (arg === undefined && scene.name === 'town') p.set('town', String(scene.id))
    if (arg !== undefined) {
      const [town, at] = arg.split(',')
      p.set('town', town)
      if (at) {
        p.set('year', at)
        p.set('metric', 'reserve')
        p.set('until', at)
      }
    }
    location.href = 'ledger.html' + (p.size ? '?' + p : '')
    return
  }
  if (name === 'entry' || name === 'visit') {
    const [year, key] = arg.split(',').map(Number)
    if (!events.has(key)) await range(year - 1, year)
    if (ticket !== requestId || !events.has(key)) return
    if (name === 'visit') {
      world = await frame(year)
      if (ticket !== requestId) return
    }
    return go('event:' + key)
  }
  if (name === 'layer') {
    layer = arg
    $('#layerName').textContent = layers[layer]
    render(true)
  } else if (name === 'jump') {
    show(
      `<div class="kicker">Archive · 0 to ${head.year}</div><h1>Go to a year</h1><form class="bar"><input id="year" aria-label="Historical year" type="number" min="0" max="${head.year}" required value="${world.year}"><button class="bordered">View year</button></form>`,
    )
    $<HTMLInputElement>('#year').select()
    $('article form').onsubmit = (e) => {
      e.preventDefault()
      navigate('year:' + Number($<HTMLInputElement>('#year').value)).catch(failed)
    }
  } else if (name === 'info') about()
  else if (name === 'filter') {
    if (!arg)
      return show(
        '<h1>Filter chronicle</h1>' +
          Object.keys(groups)
            .map((k) => btn('filter:' + k, k + (k === group ? icon('check') : ''), 'row'))
            .join(''),
      )
    group = arg
    scene = { name: 'home' }
    render()
  } else if (name === 'older') {
    const until = floorYear()
    if (until >= 0) await range(Math.max(-1, until - 500), until)
    if (ticket !== requestId) return
    if (scene.name === 'home') scene.limit = (scene.limit || 80) + 80

    render(true)
  } else if (name === 'watch') {
    const e = events.get(id)
    scene = { name: 'town', id: e.site }
    map.focus(e.site)
    await seek(Math.max(0, e.year - 3))
    await play(Math.min(e.year + 2, head.year))
  } else if (name === 'live') {
    scene = { name: 'home' }
    await seek(head.year)
    map.reset()
  } else if (name in screens) {
    if (name === 'event') {
      const e = events.get(id)
      if (e.year > world.year) world = head
      if (e.cause && !events.has(e.cause)) await range(e.causeYear - 1, e.causeYear)
      if (!world.events.some((item) => item.id === id))
        await range(e.year - 1, Math.min(world.year, e.year + 100))
      if (ticket !== requestId) return
      map.focus(e.site)
    }
    if (
      name === 'faiths' ||
      name === 'rite' ||
      name === 'home' ||
      name === 'realms' ||
      name === 'realm'
    ) {
      if (name === 'faiths' || name === 'rite') layer = 'faith'
      else if (layer === 'faith') layer = 'realms'
      $('#layerName').textContent = layers[layer]
    }
    if (name === 'rite') {
      const faith = decodeURIComponent(arg)
      scene = { name, id: faith }
      const seat = world.faiths?.[faith]?.seat
      if (seat != null) map.focus(seat)
    }
    if (name === 'town') {
      sessionHintSeen = true
      map.focus(id)
    }
    if (name === 'realm' && world.realms[id].capital !== null) map.focus(world.realms[id].capital)
    if (name === 'home' || name === 'realms' || name === 'gods' || name === 'faiths') {
      map.reset()
      scene = { name }
    } else if (
      name === 'god' ||
      name === 'town' ||
      name === 'person' ||
      name === 'event' ||
      name === 'realm'
    )
      scene = { name, id, uid: name === 'god' ? world.gods[id]?.uid : undefined }
    render()
  }
}
// Remember the view before drilling into a record, including the camera and reading position.
function saveView() {
  const at = scene.name === 'event' ? events.get(scene.id).year : null
  history.replaceState(
    {
      fromAtlas: !!history.state?.fromAtlas,
      scene,
      group,
      layer,
      year: world === head ? null : world.year,
      at,
      position: map.position(),
      reading: $('main').classList.contains('reading'),
      search:
        dialog.open && $<HTMLInputElement>('#query')
          ? {
              query: $<HTMLInputElement>('#query').value,
              scope: $<HTMLSelectElement>('#scope').value,
              scroll: $('#results').scrollTop,
              limit: $('#results').children.length,
            }
          : null,
      scroll: panel.scrollTop,
      paper: paperView(),
    },
    '',
  )
}
function viewUrl() {
  const params = new URLSearchParams()
  if (world !== head) params.set('year', String(world.year))
  if (['realms', 'gods', 'faiths'].includes(scene.name)) params.set('view', scene.name)
  else if ('id' in scene) {
    params.set(scene.name, String(scene.id))
    if (scene.name === 'event') params.set('at', String(events.get(scene.id).year))
    if (scene.name === 'god') params.set('year', String(world.year))
  }
  return './' + (params.size ? '?' + params : '')
}
async function navigate(command: string) {
  if (!map) return
  const name = command.split(':')[0]

  if (!dialog.open) paper = null
  if (['gazette', 'edition', 'story', 'latest', 'earlier'].includes(name)) {
    saveView()
    await go(command)
    if (dialog.open && paper) {
      const url = paper.story
        ? './?story=' + paper.story + '&until=' + paper.until
        : paper.until < period
          ? './?view=gazette'
          : './?edition=' + paper.until
      history.pushState({ fromAtlas: true }, '', url)
      saveView()
    }
    return
  }
  if (!Object.hasOwn(screens, name) && !['entry', 'visit', 'live', 'year', 'record'].includes(name))
    return go(command)
  const prior = scene
  saveView()
  await go(command)
  if (prior === scene) return
  history.pushState({ fromAtlas: true }, '', viewUrl())
  saveView()
  render(true)
}
async function restoreView(saved: SavedView) {
  if (!map || !saved?.scene) return
  if (dialog.open) dialog.close()
  stop()
  clearTimeout(preview)
  const ticket = ++requestId
  const next = saved.year == null ? head : await frame(saved.year)
  if (saved.at != null && saved.scene.name === 'event' && !events.has(saved.scene.id))
    await range(saved.at - 1, saved.at)
  if (ticket !== requestId) return
  world = next
  scene = saved.scene
  $('main').classList.toggle('reading', !!saved.reading)
  layer = saved.layer
  group = saved.group
  $('#layerName').textContent = layers[layer]
  render()
  map.restore(saved.position)
  panel.scrollTop = saved.scroll
  if (saved.search) await find(saved.search)
  if (saved.paper) await openPaper(saved.paper)
}
dialog.addEventListener('close', () => {
  if (!dialog.open && map && document.querySelector('nav [data-do="gazette"].active')) render(true)
})
addEventListener('popstate', (e) => restoreView(e.state).catch(failed))
function failed(e: unknown) {
  console.error(e)
  stop()
  notice('The archive is unavailable. Retrying…')
  if (dialog.open) show('<h1>Archive unavailable</h1><p>Try again in a moment.</p>')
}
let headTag: string
async function poll() {
  if (document.hidden) return
  const headers = head && headTag ? { 'If-None-Match': headTag } : {}
  const response = await fetch('/api/world', { headers, cache: 'no-store' })
  if (response.status === 304) {
    notice()
    return
  }
  if (!response.ok) throw Error('Cannot load world')
  const next = await response.json()
  const tag = response.headers.get('etag')
  notice()
  if (!head) {
    headTag = tag
    head = world = put(next)
    readFollows(head)
    const params = new URLSearchParams(location.search)
    const year = Number(params.get('year'))
    if (params.has('year') && Number.isInteger(year) && year >= 0 && year <= head.year) {
      try {
        world = await frame(year)
      } catch (error) {
        head = world = null
        throw error
      }
    }
    await document.fonts.ready
    map = mount(
      $<HTMLCanvasElement>('#map'),
      generate(head.seed),
      (id) => navigate('town:' + id).catch(failed),
      hover,
    )
    ticks()
    render()
    if (params.get('view') === 'find') {
      history.replaceState(null, '', viewUrl())
      await go('find')
    }
    const edition = Number(params.get('edition')),
      story = Number(params.get('story')),
      until = Number(params.get('until') ?? head.year)
    if (['gazette', 'away'].includes(params.get('view'))) await go('gazette')
    else if (edition >= period && edition <= head.year && Number.isInteger(edition))
      await go('edition:' + edition)
    else if (
      Number.isSafeInteger(story) &&
      story > 0 &&
      Number.isInteger(until) &&
      until >= 0 &&
      until <= head.year
    )
      await openPaper({ until, story })
    if (params.get('view') === 'faiths') await go('faiths')
    if (params.get('view') === 'gods') await go('gods')
    if (params.get('view') === 'realms') await go('realms')
    if (!params.has('year') || (Number.isInteger(year) && year >= 0 && year <= head.year)) {
      for (const key of ['realm', 'person']) {
        const id = Number(params.get(key))
        if (
          params.has(key) &&
          Number.isInteger(id) &&
          (key === 'realm' ? world.realms[id] : world.people?.[id])
        )
          await go(key + ':' + id)
      }
      if (params.get('rite') && Object.hasOwn(world.faiths ?? {}, params.get('rite')))
        await go('rite:' + encodeURIComponent(params.get('rite')))
      if (params.has('god') && world.gods[Number(params.get('god'))])
        await go('god:' + Number(params.get('god')))
      const event = Number(params.get('event'))
      const at = Number(params.get('at'))
      if (
        event > 0 &&
        params.has('at') &&
        Number.isInteger(at) &&
        at >= 0 &&
        at <= world.year &&
        !events.has(event)
      )
        await range(at - 1, at)
      if (events.has(event) && events.get(event).year <= world.year) await go('event:' + event)
      else if (params.has('town') && world.towns[Number(params.get('town'))])
        await go('town:' + Number(params.get('town')))
    }
  } else if (next.year < head.year || next.seed !== head.seed) {
    location.reload()
  } else if (next.year > head.year || tag !== headTag) {
    headTag = tag
    const current = world === head
    head = put(next)
    ticks()
    if (current) {
      world = head
      render(true)
    }
  }
}
document.querySelectorAll<HTMLElement>('[data-icon]').forEach((e) => (e.innerHTML = icon(e.dataset.icon)))
document.addEventListener('click', (e) => {
  if (!(e.target instanceof Element)) return
  const b = e.target.closest<HTMLButtonElement>('button[data-do]')
  if (b) navigate(b.dataset.do).catch(failed)
  else if (!e.target.closest('.map-menu')) $('#layers').hidden = true
})
time.oninput = () => {
  stop()
  ++requestId
  clearTimeout(preview)
  $('#date').textContent = 'Year ' + time.value
  preview = setTimeout(
    () =>
      seek(+time.value)
        .then(() => {
          saveView()
          history.replaceState(history.state, '', viewUrl())
        })
        .catch(failed),
    95,
  )
}
addEventListener('resize', () => {
  if (head) ticks()
})
document.addEventListener('visibilitychange', () => {
  if (document.hidden) stop()
  else poll().catch(failed)
})
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return
  if (dialog.open) {
    e.preventDefault()
    dialog.close()
    return
  }
  navigate(history.state?.fromAtlas && scene.name !== 'home' ? 'back' : 'home').catch(failed)
})
poll().catch(failed)
setInterval(() => poll().catch(failed), 60000)

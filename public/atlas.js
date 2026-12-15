import { menu } from './desktop.js'
menu('atlas')
import { heaven, divinity, sanctuary, church } from './heavens.js'
import { court, biography, temple, directory, rite, plan, pacts, census } from './society.js'
import { generate } from './terrain.js'
import { mount } from './map.js'
import { icon, seal, category, crest } from './art.js'

const $ = (q) => document.querySelector(q)
const escape = (s) =>
  String(s)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replace('had laid aside enough grain for 0 months.', 'had less than a month of grain in reserve.')
    .replace(/\b1 months\b/g, '1 month')
const num = (n) => n.toLocaleString('en-US')
const total = (towns) => towns.reduce((sum, t) => sum + t.pop, 0)
const time = $('#time'),
  panel = $('#panel'),
  dialog = $('dialog')
const layers = { realms: 'Political', terrain: 'Terrain', faith: 'Faiths' }
const groups = {
  'All events': [],
  Politics: ['crown', 'dynasty', 'reform', 'founding', 'alliance', 'war', 'revolt'],
  'Courts and families': ['crown', 'dynasty', 'reform', 'alliance', 'founding'],
  'Divine affairs': [
    'divine',
    'pact',
    'dispute',
    'miracle',
    'birth',
    'death',
    'fading',
    'bond',
    'deceit',
    'letter',
    'prayer',
    'command',
  ],
  'Prayers and temples': ['prayer', 'command', 'church', 'prophecy', 'schism'],
  Markets: ['market', 'trade', 'famine', 'drought', 'invention'],
  Livelihoods: ['market', 'migration', 'trade', 'invention'],
  Calamities: ['plague', 'drought', 'famine'],
  Belief: ['divine', 'faith', 'prophecy', 'dispute', 'schism'],
}
let playId = 0
let head,
  world,
  map,
  layer = 'realms',
  scene = { name: 'home' },
  group = 'All events',
  awaySince,
  playing = false,
  requestId = 0,
  preview,
  awayYear
const events = new Map(),
  frames = new Map()
const trial = new URLSearchParams(location.search).get('trial') === 'inkling'
const marketStudy = !trial && new URLSearchParams(location.search).get('study') === 'markets'
const divineStudy = !trial && new URLSearchParams(location.search).get('study') === 'oracle'
const study =
  divineStudy || marketStudy || (!trial && new URLSearchParams(location.search).get('study') === '1')
let alternate,
  follow,
  seenRecap = false
function compare() {
  show(
    `<div class="kicker">Recorded experiment · Seed 714</div><h1>What changed under Inkling?</h1><p>Both histories began with the same towns and weather. In this replay, Inkling 2 Mini chose 14 of the 16 divine acts. The other two used instinct. No new calls are made here.</p><p>By year 100, three towns answered to different rulers. Each row shows the original realm, then the realm in this replay.</p>${alternate.transfers.map((t) => row('town:' + t.id, crest(head.realms[head.towns[t.id].realm]), t.name, t.base + ' → ' + t.model)).join('')}<p class="empty">Population ended at 103,068, compared with 103,083 under instinct alone.</p>${action('live', 'Return to the live world')}`,
  )
}
function floorYear() {
  let id = world.serial
  while (id > 0 && events.has(id)) id--
  return id === 0 ? -1 : (events.get(id + 1)?.year ?? world.year)
}
const put = (w) => {
  frames.set(w.year, w)
  if (frames.size > 65) frames.delete(frames.keys().next().value)
  for (const e of w.events) events.set(e.id, e)
  return w
}
async function get(path) {
  const r = await fetch('/api/' + path)
  if (!r.ok) throw Error('Archive unavailable')
  return r.json()
}
async function frame(y) {
  if (study) return put(alternate.year(y))
  if (trial) return put(alternate.years[y])
  return frames.get(y) ?? put(await get('world?year=' + y))
}
async function range(since, until) {
  const list = study
    ? alternate.records.filter((e) => e.year > since && e.year <= until)
    : trial
      ? alternate.years[until].events.filter((e) => e.year > since)
      : await get(`events?since=${since}&until=${until}`)
  list.forEach((e) => events.set(e.id, e))
  return list
}
function notice(text = '') {
  $('#notice').textContent = text
  $('#notice').hidden = !text
}
function remember() {
  try {
    localStorage.setItem('providence-' + head.seed, head.year)
  } catch {}
}
function hover(id, x, y) {
  const tip = $('#tip')
  tip.hidden = id == null
  if (id == null) return
  const t = world.towns[id]
  tip.innerHTML = `<strong>${t.name}</strong> · ${world.realms[t.realm].name}<br>${num(t.pop)} people · ${t.faith}`
  tip.style.left = Math.min(x + 16, innerWidth - tip.offsetWidth - 12) + 'px'
  tip.style.top = Math.min(y + 16, innerHeight - tip.offsetHeight - 12) + 'px'
}
const btn = (cmd, text, cls = '') => `<button class="${cls}" data-do="${cmd}">${text}</button>`
const action = (cmd, text) => btn(cmd, text, 'bordered')
const row = (cmd, mark, title, text) =>
  btn(cmd, mark + `<span><h3>${title}</h3><p>${text}</p></span>` + icon('next'), 'row')
const facts = (pairs) =>
  '<div class="facts">' +
  pairs.map(([title, text]) => `<div><small>${title}</small>${text}</div>`).join('') +
  '</div>'
function eventButton(e) {
  return btn(
    'event:' + e.id,
    seal(e.type) +
      `<span><span class="meta"><em>Year ${e.year}</em><b>◆</b>${category(e.type)}</span><h3>${escape(e.title)}</h3><p>${escape(e.text)}</p></span>`,
    'event',
  )
}
function list(records) {
  return records.length
    ? [...records].reverse().map(eventButton).join('')
    : '<p class="empty">No entries in these years.</p>'
}
function heading(title, mark, back, filter = false) {
  $('#panelHead').innerHTML =
    (back ? `<button data-do="${back}" aria-label="Back">${icon('back')}</button>` : icon(mark)) +
    `<h2>${title}</h2>` +
    (filter ? `<button data-do="filter" aria-label="Filter chronicle">${icon('filter')}</button>` : '')
}
function chronicle() {
  heading('Chronicle', 'scroll', null, true)
  const first = floorYear()
  const records = [...events.values()]
    .filter(
      (e) =>
        e.year >= first &&
        e.year <= world.year &&
        (!groups[group].length || groups[group].includes(e.type)),
    )
    .sort((a, b) => a.id - b.id)

  return (
    (study ? btn('study', 'Explore this history ' + icon('next'), 'more bordered') : '') +
    (group === 'All events'
      ? ''
      : btn('filter:All events', group + ' ' + icon('close'), 'more bordered')) +
    list(records.slice(-(scene.limit || 80))) +
    (records.length > (scene.limit || 80) || first >= 0
      ? btn('older', 'Earlier years', 'more bordered')
      : '')
  )
}
function townRow(t) {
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
function kingdom(id) {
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
 ${trial || study ? '' : action('follow:' + id, icon(follow === id ? 'check' : 'moon') + (follow === id ? 'Following ' + r.name : 'Follow ' + r.name))}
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
function settlement(id) {
  const t = world.towns[id],
    r = world.realms[t.realm]
  heading(t.name, 'castle', 'home')
  const roads = world.routes
    .filter((a) => a.includes(id))
    .map(([a, b]) => (a === id ? 'To ' + world.towns[b].name : 'From ' + world.towns[a].name))
  return (
    row(
      'realm:' + r.id,
      crest(r),
      r.name,
      (t.capital ? 'Capital of ' : 'Ruled by ') + r.ruler + ' of House ' + r.dynasty,
    ) +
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
            ? [
                ['Grain price', t.market.price.toFixed(2) + ' silver'],
                ['Harvest', num(t.market.harvest)],
              ]
            : []),
        ]) +
        (t.market.debt
          ? '<p>Payment due to ' +
            world.towns[t.market.creditor].name +
            ' in year ' +
            t.market.due +
            '.</p>'
          : '') +
        btn('ledger:' + t.id, icon('ledger') + 'Open market ledger', 'more bordered') +
        (!study && !trial ? btn('classic:' + t.id, icon('town') + 'See live town', 'more bordered') : '')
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
function tradition(name) {
  heading('Faiths', 'book', 'faiths')
  return (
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
function life(id) {
  const p = world.people?.[id]
  heading('Court record', 'castle', p ? 'realm:' + p.realm : 'realms')
  return biography(world, id)
}
function pantheon() {
  heading('Pantheon', 'sun')
  return (
    heaven(world) +
    pacts(world) +
    (trial
      ? btn('compare', 'Compare histories', 'more bordered')
      : btn('trial', 'Replay the Inkling experiment ' + icon('next'), 'more bordered')) +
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
function deity(id) {
  const g = world.gods[id]
  heading(g.name, 'sun', 'gods')
  return (
    divinity(world, g) +
    (g.portrait ? '<blockquote>' + escape(g.portrait) + '</blockquote>' : '') +
    '<h4>' +
    g.domain +
    '</h4><p>' +
    g.intent +
    '</p>' +
    (g.died ? '' : plan(world, g, true)) +
    '<h4>Recent decisions</h4>' +
    ([...g.memory]
      .reverse()
      .map(
        (m) =>
          `<blockquote>“${escape(m.speech)}”<small>Year ${m.year} · ${m.kind} · ${world.towns[m.site].name} · ${m.source}</small></blockquote>`,
      )
      .join('') || 'No decisions yet.') +
    '<h4>Interventions</h4>' +
    list(world.events.filter((e) => (e.god === id || e.peer === id) && e.year >= (g.born ?? 0)))
  )
}
function detail(id) {
  const e = events.get(id)
  heading('Chronicle', 'scroll', 'home')
  const before = events.get(e.cause)
  const effects = [...events.values()]
    .filter((a) => a.cause === e.id && a.year <= world.year)
    .sort((a, b) => a.id - b.id)
  return (
    `<div class="feature"><div class="bar">${seal(e.type)}<small>Year ${e.year} · ${category(e.type)} ${e.source ? ' · ' + e.source : ''}</small></div>
 <h1>${escape(e.title)}</h1><p>${escape(e.text)}</p><div class="bar">${action('town:' + e.site, icon('pin') + world.towns[e.site].name)}${action('watch:' + id, icon('play') + 'Replay')}
 ${world.economy && e.year >= world.economy.since && ['market', 'trade', 'famine', 'drought', 'prophecy', 'alliance', 'dispute'].includes(e.type) ? action('ledger:' + e.site + ',' + e.year, icon('ledger') + 'Ledger') : ''}
 ${world.people?.[e.person] ? action('person:' + e.person, world.people[e.person].name) : ''}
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
  if (
    scene.name === 'rite' &&
    !world.faiths?.[scene.id] &&
    !world.towns.some((t) => t.faith === scene.id)
  )
    scene = { name: 'faiths' }
  panel.innerHTML = screens[scene.name](scene.id)
  panel.scrollTop = keep ? pos : 0
  const tab = ['faiths', 'rite'].includes(scene.name)
    ? 'faiths'
    : ['realm', 'realms', 'person'].includes(scene.name)
      ? 'realms'
      : ['god', 'gods'].includes(scene.name)
        ? 'gods'
        : 'home'
  document
    .querySelectorAll('nav button')
    .forEach((b) => b.classList.toggle('active', b.dataset.do === tab))
  map.update(
    world,
    layer,
    scene.name === 'event' ? events.get(scene.id).site : scene.name === 'town' ? scene.id : null,
  )
  $('#date').textContent = 'Year ' + world.year
  time.value = world.year
  const now = world.year === head.year
  if (trial || study) {
    $('#live').textContent = 'Exit replay'
    return
  }
  $('#live').classList.toggle('now', now)
  $('#live').innerHTML = now ? '<b></b>Live' : 'Go live'
}
function ticks() {
  time.max = head.year
  const count = time.offsetWidth < 350 ? 3 : time.offsetWidth < 600 ? 5 : 8
  const unit = Math.pow(10, Math.floor(Math.log10(head.year / count)))
  const spacing = Math.ceil(head.year / count / unit) * unit
  let marks = ''
  for (let i = 0; i <= head.year; i += spacing / 5) {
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
async function seek(year) {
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
function show(html) {
  $('article').innerHTML = html
  if (!dialog.open) dialog.showModal()
  dialog.scrollTop = 0
}
function stories() {
  if (divineStudy) {
    const topics = [
      'birth',
      'command',
      'prayer',
      'letter',
      'bond',
      'deceit',
      'miracle',
      'fading',
      'death',
    ]
    const picks = topics.map((k) => alternate.records.find((e) => e.type === k)).filter(Boolean)
    show(
      `<div class="kicker">Sample world ◆ Seed 714</div><h1>Lives of the gods</h1><p>Year 128 brought temples and mortal gods. Local Qwen chose the first newcomer and divine actions through year 156. The simulation continued with the built-in policy to year 900.</p>${btn('gods', 'Meet the pantheon', 'more bordered')}${picks.map((e) => row('visit:' + e.year + ',' + e.id, seal(e.type), e.title, 'Year ' + e.year + ' · ' + category(e.type))).join('')}${btn('live', 'Return to the live world', 'more bordered')}`,
    )
    return
  }
  const types = [
    ...(marketStudy ? ['market'] : []),
    'schism',
    'founding',
    'reform',
    'dispute',
    'pact',
    'alliance',
  ]
  const picks = types
    .map((type) => alternate.records.find((e) => e.year > 128 && e.type === type))
    .filter(Boolean)
  show(
    `<div class="kicker">Sample history · Seed ${head.seed}</div><h1>Three centuries</h1><p>This world follows the original rules until year 128. Priests, courts and gods then start keeping their own records. Every decision here uses the built-in policy. ${marketStudy ? 'Markets opened in year 148. ' : ''}Choose a story to visit its year.</p>${picks.map((e) => row('visit:' + e.year + ',' + e.id, seal(e.type), e.title, 'Year ' + e.year + ' · ' + category(e.type))).join('')}${btn('live', 'Return to the live world', 'more bordered')}`,
  )
}
function about() {
  show(
    `<div class="kicker">A living historical atlas</div><h1>Providence</h1>${study ? btn('study', 'Explore this history', 'more bordered') : btn('example', 'Explore a 300-year sample world', 'more bordered')}${world.version === 2 ? '<p>From year ' + world.epoch + ', courts track heirs and alliances. The Faiths map shows the largest local congregation. Select a town to see minorities, clergy and prophecies.</p>' : ''}<p>Seven founding realms share one world. Every five minutes, a year passes, even when nobody is here. Each town harvests grain, trades with neighbors and lives with the consequences of its ruler’s decisions.</p><p>Select a settlement or a chronicle entry. Follow its causes, then replay the years around it. Drag to travel and pinch or scroll to zoom. Playback never changes history.</p><p>Every sixth year, one god can intervene. The engine checks each proposal. “Instinct” marks a rule-based decision and “model” marks an accepted AI proposal. Ships decorate the sea. Dotted paths show actual grain transfers.</p>${facts(
      [
        ['Seed', head.seed],
        ['Year', head.year],
        ['Population', num(total(head.towns))],
        ['Active realms', head.realms.filter((r) => r.capital !== null).length],
      ],
    )}`,
  )
}
async function away() {
  const end = head
  const previous = awayYear != null && awayYear < end.year ? awayYear : null
  const since = previous ?? Math.max(0, end.year - 96)
  show('<h1>Reading the archives…</h1>')
  const [past, records] = await Promise.all([
    frame(since),
    range(Math.max(since, end.year - 500), end.year),
  ])
  if (!dialog.open) return
  const changed = end.towns.filter((t) => t.realm !== past.towns[t.id].realm)
  const delta = total(end.towns) - total(past.towns)
  const split = records.filter((e) => e.type === 'schism').length
  const born = records.filter((e) => e.type === 'founding').length
  const dominant = census(end)[0],
    former = census(past)[0]
  const religiousChange =
    dominant[0] !== former[0]
      ? '<p>' + dominant[0] + ' overtook ' + former[0] + ' as the largest faith.</p>'
      : ''
  const priority = [
    'death',
    'birth',
    'fading',
    'bond',
    'deceit',
    'command',
    'letter',
    'prayer',
    'miracle',
    'church',
    'schism',
    'founding',
    'market',
    'dispute',
    'pact',
    'reform',
    'alliance',
    'revolt',
    'dynasty',
    'prophecy',
    'war',
    'divine',
    'faith',
    'trade',
    'famine',
    'invention',
    'crown',
    'migration',
    'plague',
    'drought',
  ]
  const personal = records.filter(
    (e) => follow != null && (e.realm === follow || e.to === follow || e.partner === follow),
  )
  const lead = [...(personal.length ? personal : records)].sort(
    (a, b) =>
      Number(!!b.cause) - Number(!!a.cause) ||
      priority.indexOf(a.type) - priority.indexOf(b.type) ||
      b.year - a.year,
  )[0]
  let chain = []
  if (lead) {
    let cursor = lead
    while (cursor && chain.length < 5) {
      chain.unshift(cursor)
      if (cursor.cause && !events.has(cursor.cause)) await range(cursor.causeYear - 1, cursor.causeYear)
      cursor = events.get(cursor.cause)
    }
  }
  if (!dialog.open) return
  show(`<div class="kicker">Years ${since} to ${end.year}</div><h1>${previous != null ? 'While you were away' : 'The last ' + (end.year - since) + ' years'}</h1>
 ${facts([
   ['Population change', (delta > 0 ? '+' : '') + num(delta)],
   ['New allegiances', changed.length + ' of ' + end.towns.length],
 ])}
 ${
   changed.length
     ? '<p>' +
       changed
         .slice(0, 4)
         .map((t) => t.name + ' now belongs to ' + end.realms[t.realm].name)
         .join('. ') +
       '.</p>'
     : ''
 }
 ${religiousChange}
 ${end.economy && end.year > end.economy.since ? '<h4>Markets</h4><p>' + num(end.towns.reduce((a, t) => a + t.market.exports, 0)) + ' silver in trade this year. ' + records.filter((e) => e.kind === 'default').length + ' defaults in the records below.</p>' + action('ledger', icon('ledger') + 'Market ledger') : ''}
 ${split || born ? '<p>' + [split ? split + ' religious split' + (split === 1 ? '' : 's') : '', born ? born + ' new realm' + (born === 1 ? '' : 's') : ''].filter(Boolean).join(' · ') + ' in the records below.</p>' : ''}
 ${follow != null ? '<h4>' + end.realms[follow].name + ' · Following</h4><p>' + personal.length + ' entries. Population changed from ' + num(total(past.towns.filter((t) => t.realm === follow))) + ' to ' + num(total(end.towns.filter((t) => t.realm === follow))) + '.</p>' : ''}
 ${chain.length ? '<h4>A story to follow</h4>' + chain.map(eventButton).join('') : ''}
 <h4>${end.year - since > 500 ? 'Latest 500 years' : 'Other records'}</h4>${list(records.filter((e) => !chain.includes(e)))}`)
  seenRecap = true
  $('#recap').classList.remove('new')
}
async function go(command) {
  const [name, arg] = command.split(':')
  const id = name === 'rite' ? decodeURIComponent(arg) : Number(arg)
  if (name !== 'layers') {
    $('#layers').hidden = true
    $('.map-menu>button').setAttribute('aria-expanded', 'false')
  }
  if (!map) return
  if (dialog.open) dialog.close()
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
  if (name === 'divineSample') {
    if (divineStudy) return stories()
    location.search = '?study=oracle'
    return
  }
  if (name === 'classic') {
    location.href = 'classic.html' + (arg === undefined ? '' : '?town=' + arg)
    return
  }
  if (name === 'ledger') {
    const p = new URLSearchParams()
    if (divineStudy) {
      p.set('sample', 'oracle')
      p.set('until', world.year)
    } else if (marketStudy) {
      p.set('sample', '1')
      p.set('seed', String(head.seed))
      p.set('year', world.year)
    } else if (study || trial) p.set('sample', '1')
    else if (world.year !== head.year) p.set('until', world.year)
    if (arg !== undefined) {
      const [town, at] = arg.split(',')
      p.set('town', town)
      if (at) {
        p.set('year', at)
        p.set('metric', 'reserve')
        if (!marketStudy) p.set('until', at)
      }
    }
    location.href = 'ledger.html?' + p
    return
  }
  if (name === 'example') {
    location.search = '?study=1'
    return
  }
  if (name === 'study') {
    stories()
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
  if (name === 'follow') {
    follow = follow === id ? null : id
    try {
      localStorage.setItem('follow-' + head.seed, JSON.stringify(follow))
    } catch {}
    render(true)
  } else if (name === 'compare') compare()
  else if (name === 'trial') location.search = '?trial=inkling'
  else if (name === 'layer') {
    layer = arg
    $('#layerName').textContent = layers[layer]
    render(true)
  } else if (name === 'jump') {
    show(
      `<div class="kicker">Archive · 0 to ${head.year}</div><h1>Go to a year</h1><form class="bar"><input id="year" aria-label="Historical year" type="number" min="0" max="${head.year}" required value="${world.year}"><button class="bordered">View year</button></form>`,
    )
    $('#year').select()
    $('article form').onsubmit = (e) => {
      e.preventDefault()
      const year = Number($('#year').value)
      dialog.close()
      scene = { name: 'home' }
      seek(year).catch(failed)
    }
  } else if (name === 'info') about()
  else if (name === 'away') await away()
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
    scene.limit = (scene.limit || 80) + 80

    render(true)
  } else if (name === 'watch') {
    const e = events.get(id)
    scene = { name: 'town', id: e.site }
    map.focus(e.site)
    await seek(Math.max(0, e.year - 3))
    await play(Math.min(e.year + 2, head.year))
  } else if (name === 'live') {
    if (trial || study) {
      location.search = '?view=atlas'
      return
    }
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
      const seat = world.faiths?.[id]?.seat
      if (seat != null) map.focus(seat)
    }
    if (name === 'town') map.focus(id)
    if (name === 'realm' && world.realms[id].capital !== null) map.focus(world.realms[id].capital)
    if (['home', 'realms', 'gods', 'faiths'].includes(name)) map.reset()
    scene = { name, id, uid: name === 'god' ? world.gods[id]?.uid : undefined }
    render()
  }
}
function failed(e) {
  console.error(e)
  stop()
  notice('The archive is unavailable. Retrying…')
  if (dialog.open) show('<h1>Archive unavailable</h1><p>Try again in a moment.</p>')
}
async function poll() {
  if (document.hidden || ((study || trial) && head)) return
  if (trial) {
    alternate = await (await import('./counterfactual.js')).simulate()
    $('#recap').innerHTML = icon('book') + '<span>Inkling replay</span>'
    $('#recap').dataset.do = 'compare'
    $('#recap').ariaLabel = 'Compare histories'
  }
  let next
  if (study) {
    alternate = (await import('./study.js')).studyArchive(
      marketStudy,
      new URLSearchParams(location.search).get('seed') === '7' ? 7 : 2,
      divineStudy ? await (await fetch('oracle-tape.json')).json() : null,
    )
    next = alternate.head
    $('#recap').innerHTML = icon('book') + '<span>Sample world</span>'
    $('#recap').dataset.do = 'study'
    $('#recap').ariaLabel = 'Explore sample world'
  } else if (trial) next = alternate.years[100]
  else {
    const headers = head
      ? {
          'If-None-Match':
            '"' +
            head.seed +
            '-' +
            head.year +
            (head.oracle ? '-v4' : head.economy ? '-v3' : head.version === 2 ? '-v2' : '') +
            '"',
        }
      : {}
    const response = await fetch('/api/world', { headers, cache: 'no-store' })
    if (response.status === 304) {
      notice()
      awaySince = null
      return
    }
    if (!response.ok) throw Error('Cannot load world')
    next = await response.json()
  }
  notice()
  if (!head) {
    head = world = put(next)
    try {
      const saved = JSON.parse(localStorage.getItem('follow-' + head.seed))
      if (Number.isInteger(saved) && head.realms[saved]) follow = saved
      const value = localStorage.getItem('providence-' + head.seed)
      if (value !== null && Number(value) < head.year) awayYear = Number(value)
    } catch {}
    await document.fonts.ready
    map = mount($('#map'), generate(head.seed), (id) => go('town:' + id).catch(failed), hover)
    ticks()
    render()
    const params = new URLSearchParams(location.search)
    const year = Number(params.get('year'))
    if (params.get('view') === 'away') await go('away')
    if (params.get('view') === 'faiths') await go('faiths')
    if (params.get('view') === 'gods') await go('gods')
    if (params.get('view') === 'realms') await go('realms')
    if (study && !params.has('year') && !params.has('view')) stories()
    if (params.has('year') && Number.isInteger(year) && year >= 0 && year <= head.year) {
      await seek(year)
      if (params.has('god') && world.gods[Number(params.get('god'))])
        await go('god:' + Number(params.get('god')))
      const event = Number(params.get('event'))
      if (world.events.some((e) => e.id === event)) await go('event:' + event)
      else if (params.has('town') && world.towns[Number(params.get('town'))])
        await go('town:' + Number(params.get('town')))
    }
  } else if (next.year > head.year) {
    const current = world === head
    if ((awaySince != null && awaySince < next.year) || next.year - head.year > 1) {
      awayYear = awaySince ?? head.year
      seenRecap = false
    }
    head = put(next)
    ticks()
    if (current) {
      world = head
      render(true)
    }
  }
  if (trial || study) return
  if (!seenRecap && awayYear != null && awayYear < head.year) $('#recap').classList.add('new')
  awaySince = null
  remember()
}
document.querySelectorAll('[data-icon]').forEach((e) => (e.innerHTML = icon(e.dataset.icon)))
document.addEventListener('click', (e) => {
  const b = e.target.closest('button[data-do]')
  if (b) go(b.dataset.do).catch(failed)
  else if (!e.target.closest('.map-menu')) $('#layers').hidden = true
})
time.oninput = () => {
  stop()
  ++requestId
  clearTimeout(preview)
  $('#date').textContent = 'Year ' + time.value
  preview = setTimeout(() => seek(+time.value).catch(failed), 95)
}
addEventListener('resize', () => {
  if (head) ticks()
})
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    awaySince = head?.year
    stop()
  } else poll().catch(failed)
})
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !dialog.open) go('home').catch(failed)
})
poll().catch(failed)
setInterval(() => poll().catch(failed), 60000)

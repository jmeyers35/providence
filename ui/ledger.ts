import type { LedgerRow, LedgerPacket } from './accounts.js'
import { balances, includesTown } from './indicators.js'
import './browser.js'
import { menu } from './desktop.js'
import { readLedger } from './accounts.js'
import { crest, seal, category } from './art.js'
menu('ledger')

const $ = <T extends Element = HTMLElement>(q: string) => document.querySelector<T>(q)
const params = new URLSearchParams(location.search)
const atlas = './?'
const format = (n: number, d = 0) =>
  n == null ? '—' : n.toLocaleString('en-US', { maximumFractionDigits: d, minimumFractionDigits: d })
const measures = {
  gdp: ['Nominal GDP', 'silver', 0, 'Annual output less intermediate inputs, valued at local prices.'],
  realGdp: [
    'Real GDP',
    'base silver',
    0,
    'Annual output less inputs at fixed opening prices. Changes reflect production and border shifts.',
  ],
  gini: [
    'Cash inequality',
    'Gini',
    3,
    'Inequality in private cash per person across class groups. Zero means equal shares. Deposits and temple funds are excluded.',
  ],
  wage: [
    'Nominal wage',
    'silver / person',
    3,
    'Estimated annual earnings per peasant or artisan before taxes.',
  ],
  realWage: [
    'Real wage',
    'rations / person',
    3,
    'Peasant and artisan earnings before taxes, measured in grain at each town’s price.',
  ],
  netTrade: [
    'Trade balance',
    'silver',
    0,
    'Exports less imports, including credit. Internal trade cancels out.',
  ],
  temple: ['Temple wealth', 'silver', 0, 'Silver reserved by temples within town treasuries.'],
  unrest: [
    'Grievances',
    'out of 100',
    1,
    'Average grievance across residents. Higher values indicate more discontent.',
  ],
  reserves: ['Bank reserves', 'silver', 0, 'Silver held by banks, outside the town purse.'],
  deposits: ['Bank deposits', 'silver', 0, 'Claims on banks after losses.'],
  loans: ['Public loans', 'silver', 0, 'Outstanding grain debt held by banks in this area.'],
  loss: ['Bank losses', 'silver', 0, 'Principal written off by banks this year.'],

  reserve: [
    'Grain reserves',
    'months',
    2,
    'Food left after winter divided by the population, expressed in months.',
  ],
  price: [
    'Grain price',
    'silver / ration',
    2,
    'Local grain quote before trade. Each town has equal weight in a realm or world average.',
  ],
  toolPrice: [
    'Tool price',
    'silver / bundle',
    2,
    'A bundle costs two logs to make. Prices reflect timber costs and tool scarcity.',
  ],
  woodPrice: [
    'Timber price',
    'silver / log',
    2,
    'Local quote per log. Prices respond to supply and available cash.',
  ],
  trade: [
    'Trade value',
    'silver',
    0,
    'Value of all shipments, including credit. World totals count each cargo once.',
  ],
  pop: ['Population', 'people', 0, 'Residents after migration, births, hunger and illness.'],
  debt: ['Grain debt', 'silver', 0, 'Unpaid balances on grain bought from neighboring towns.'],
  alms: [
    'Shrine alms',
    'silver',
    0,
    'World totals count gifts once. Towns and realms show gifts received less gifts sent.',
  ],
  cash: ['Town cash', 'silver', 0, 'Town silver including temple funds. Bank reserves are separate.'],
  harvest: [
    'Grain harvest',
    'rations',
    0,
    'Annual crop before trade. One ration feeds one person for a year.',
  ],
  forged: [
    'Tools made',
    'bundles',
    0,
    'New tool bundles made from timber this year. Tools wear out over time.',
  ],
  logged: ['Woodcutting', 'logs', 0, 'Newly felled logs before making tools, household use and trade.'],
  tools: ['Tool stocks', 'bundles', 0, 'Usable tool bundles after production, wear and trade.'],
  timber: ['Timber stocks', 'logs', 0, 'Logs left after production, household use and trade.'],
} satisfies Record<string, [string, string, number, string]>
type Metric = keyof typeof measures
function isMetric(key: string | null | undefined): key is Metric {
  return key != null && Object.hasOwn(measures, key)
}
let minis: Metric[]
const requested = params.get('metric')
let metric = isMetric(requested) ? requested : null
let place = params.has('town') ? Number(params.get('town')) : -1
let compare = params.has('compare') ? Number(params.get('compare')) : place < 0 ? null : -1
const periods = [25, 50, 100, 160]
let historyRows: LedgerRow[] = [],
  span = periods.find((n) => n === Number(params.get('span'))) ?? 100,
  shown: LedgerRow[] = [],
  shocks: number[] = [],
  pins = params.has('year') ? Number(params.get('year')) : null,
  active: number,
  axes: {
    x: (n: number) => number
    y: (n: number) => number
    left: number
    right: number
  },
  opening: number
const placeName = (id: number) =>
  $<HTMLSelectElement>('#place').querySelector<HTMLOptionElement>(`option[value="${id}"]`).text
const val = (r: LedgerRow, k = metric, id = place) => balances(r, id)?.[k]
function line(values: number[], x: (index: number) => number, y: (v: number) => number) {
  return values
    .map((v, i) => {
      if (!Number.isFinite(v)) return ''
      const start = !Number.isFinite(values[i - 1])
      const point = start && !Number.isFinite(values[i + 1])
      return (start ? 'M' : 'L') + x(i).toFixed(1) + ' ' + y(v).toFixed(1) + (point ? 'h0.1' : '')
    })
    .join('')
}
const recordTypes = new Set([
  'market',
  'trade',
  'famine',
  'drought',
  'plague',
  'war',
  'founding',
  'reform',
  'migration',
  'invention',
  'alliance',
  'prophecy',
  'dispute',
])
function shock(e: LedgerRow['events'][number]) {
  return (
    ['default', 'bankLoss'].includes(e.kind) || ['famine', 'plague', 'war', 'drought'].includes(e.type)
  )
}
function localEvents(r: LedgerRow) {
  return r.events.filter(
    (e) =>
      recordTypes.has(e.type) &&
      (includesTown(r, place, e.site) || (e.other != null && includesTown(r, place, e.other))),
  )
}
function spark(k: Metric) {
  const values = shown.map((r) => val(r, k))
  const observed = values.filter(Number.isFinite)
  if (!observed.length) return ''
  const low = Math.min(...observed),
    high = Math.max(...observed)
  return `<svg viewBox="0 0 100 34" preserveAspectRatio="none" aria-hidden="true"><path d="${line(
    values,
    (i) => (values.length === 1 ? 50 : 2 + (i * 96) / (values.length - 1)),
    (v) => (high === low ? 17 : 30 - ((v - low) * 26) / (high - low)),
  )}" stroke="${['debt', 'price'].includes(k) ? '#a34b16' : '#007465'}" fill="none" stroke-linejoin="round" stroke-linecap="round" stroke-width="1.6" vector-effect="non-scaling-stroke"/></svg>`
}
function plot() {
  const el = $('#plot'),
    width = el.clientWidth,
    height = el.clientHeight
  const values = shown.map((r) => val(r))
  const other = compare == null ? [] : shown.map((r) => val(r, metric, compare))
  const samples = [...values, ...other].filter(Number.isFinite)
  const [label, , d, about] = measures[metric]
  const first = shown[0].year,
    last = shown.at(-1).year
  el.setAttribute('aria-valuemin', String(first))
  el.setAttribute('aria-valuemax', String(last))
  shocks = shown.flatMap((r, i) => (localEvents(r).some(shock) ? [i] : []))
  $('#legend').textContent =
    about +
    (shocks.length ? ' ◆ marks defaults, bank losses, famine, plague, war or drought.' : '') +
    (samples.length < values.length + other.length
      ? ' Gaps indicate missing records or years without a town in that realm.'
      : '')
  const series = (id: number, v: number[]) => {
    const years = shown.filter((_, i) => Number.isFinite(v[i]))
    return (
      placeName(id) +
      (years.length ? ' · ' + years[0].year + ' to ' + years.at(-1).year : ' · no records')
    )
  }
  $('#dates').textContent =
    series(place, values) + (compare == null ? '' : ' / ' + series(compare, other))
  if (!samples.length) {
    el.innerHTML =
      '<p class="empty">No observations for this measure in these years. Try another market or <button class="bordered" data-measure="pop">show population</button>.</p>'
    axes = null
    return
  }
  const min = Math.min(...samples),
    max = Math.max(...samples)
  const range = max - min || Math.abs(max) * 0.08 || 1
  const lo = min >= 0 ? Math.max(0, min - range * 0.14) : min - range * 0.14,
    hi = max + range * 0.16
  const tick = (v: number) => format(v, d || (hi - lo < 6 ? 1 : 0))
  const left = Math.max(42, Math.max(tick(lo).length, tick(hi).length) * 7 + 13)
  const right = width - 20,
    base = height - 28
  const x = (i: number) => left + (right - left) * (shown.length === 1 ? 0.5 : i / (shown.length - 1))
  const y = (v: number) => base - ((base - 18) * (v - lo)) / (hi - lo)
  axes = { x, y, left, right }
  const ticks = Array.from({ length: 5 }, (_, i) => lo + ((hi - lo) * i) / 4)
  const xcount = Math.min(shown.length, width < 460 ? 4 : 7)
  const years = Array.from({ length: xcount }, (_, j) =>
    Math.round((j * (shown.length - 1)) / Math.max(1, xcount - 1)),
  )
  const markers = shocks
    .map((i) => `<path fill="#e58969" transform="translate(${x(i)} ${base})" d="M-3 0l3-3 3 3-3 3z"/>`)
    .join('')
  el.innerHTML = `<svg role="img" aria-label="${label} from year ${shown[0].year} through ${shown.at(-1).year}">
 <defs><linearGradient id="wash" x1="0" y1="0" x2="0" y2="1"><stop stop-color="var(--ink)" stop-opacity=".35"/><stop offset="1" stop-color="var(--ink)" stop-opacity=".01"/></linearGradient></defs>
 ${ticks.map((v) => `<path class="guide" d="M${left} ${y(v)}H${right}"/><text text-anchor="end" x="${left - 10}" y="${y(v) + 4}">${tick(v)}</text>`).join('')}
 ${years.map((i) => `<path class="guide" d="M${x(i)} 18V${base}"/><text text-anchor="middle" x="${x(i)}" y="${height - 5}">${shown[i].year}</text>`).join('')}
 ${values.every(Number.isFinite) ? `<path class="fill" d="${line(values, x, y)}L${x(shown.length - 1)} ${base}H${x(0)}Z"/>` : ''}
 <path class="trace" d="${line(values, x, y)}"/>
 <path class="other" d="${line(other, x, y)}"/>${markers}
 <g id="cursor"><path class="hair" d="M0 18V${base}"/><circle class="point" r="5"/><circle class="peer" r="4"/></g>
 </svg>`
}
function chart() {
  const end = historyRows.at(-1).year
  shown = historyRows.filter((r) => r.year >= end - span)
  plot()
  $<HTMLSelectElement>('#metric').value = metric
  $<HTMLSelectElement>('#place').value = String(place)
  const second = $<HTMLSelectElement>('#compare')
  second.value = compare == null ? '' : String(compare)
  for (const option of Array.from(second.options)) option.disabled = option.value === String(place)
  $('#periods').innerHTML = periods
    .map((n) => `<button data-years="${n}" aria-pressed="${n === span}">${n}y</button>`)
    .join('')
  $('#minis').innerHTML = minis
    .map(
      (k) =>
        `<button data-measure="${k}" aria-pressed="${k === metric}"><small>${measures[k][0]}</small><div class="price"><strong id="v-${k}"></strong>${spark(k)}</div></button>`,
    )
    .join('')
  const i = shown.findIndex((r) => r.year === pins)
  if (i < 0) pins = null
  inspect(i < 0 ? shown.length - 1 : i)
  heat()
}
function drawCursor(n: number, peer: number) {
  if (!axes) return
  $('#cursor').setAttribute('transform', 'translate(' + axes.x(active) + ' 0)')
  for (const [key, value] of [
    ['point', n],
    ['peer', peer],
  ] as const) {
    const dot = $('#cursor .' + key)
    dot.style.display = value == null ? 'none' : ''
    if (value != null) dot.setAttribute('cy', String(axes.y(value)))
  }
}
function inspect(index: number) {
  const row = shown[index]
  active = index
  const n = val(row),
    peer = compare == null ? null : val(row, metric, compare)
  const [label, unit, d] = measures[metric]
  const start = val(shown[0])
  const diff = start > 0 && n != null ? ((n - start) / start) * 100 : null
  $('#reading').innerHTML =
    `${format(n, d)} <span>${unit}</span>${diff != null && index > 0 ? `<em>${diff > 0 ? '+' : ''}${format(diff, 1)}% since ${shown[0].year}</em>` : ''}`
  $('#primary').textContent = placeName(place)
  $('#secondary').textContent = compare == null ? '' : format(peer, d) + ' ' + unit
  $('#when').innerHTML =
    `<span>${pins != null ? '◆ ' : ''}Year ${row.year}</span><a href="${atlas}year=${row.year}${place >= 0 ? '&town=' + place : ''}" target="_blank" rel="noopener">View on atlas ↗</a>`
  drawCursor(n, peer)
  const say = (id: number, value: number) =>
    placeName(id) + ' ' + (value == null ? 'no data' : format(value, d) + ' ' + unit)
  $('#plot').setAttribute('aria-valuenow', String(row.year))
  $('#plot').setAttribute(
    'aria-valuetext',
    `Year ${row.year}, ${label}, ${say(place, n)}` + (compare == null ? '' : ', ' + say(compare, peer)),
  )
  for (const k of minis) $('#v-' + k).textContent = format(val(row, k), measures[k][2])
  $<HTMLButtonElement>('#previous').disabled = !shocks.length || index <= shocks[0]
  $<HTMLButtonElement>('#next').disabled = !shocks.length || index >= shocks.at(-1)
  register(row)
  if (pins != null || params.has('year') || params.has('until')) {
    params.set('town', String(place))
    params.set('compare', compare == null ? 'none' : String(compare))
    params.set('metric', metric)
    params.set('span', String(span))
    if (pins == null) params.delete('year')
    else params.set('year', String(pins))
    const link = new URLSearchParams(params)
    if (pins != null) link.set('until', String(historyRows.at(-1).year))
    const search = '?' + link
    if (search !== location.search) history.replaceState(null, '', search)
    if (params.has('until')) {
      link.delete('year')
      link.delete('until')
      $<HTMLAnchorElement>('#era a').href = 'ledger.html?' + link
    }
  }
}

const glyph = {
  ore: '<path fill="#874628" d="M3 22v-7h5V9h6V5h8v6h5v6h3v8H3z"/><path fill="#dc9456" d="M5 16h6v5H5zm10-9h6v5h-6zm3 11h7v5h-7z"/>',
  charcoal:
    '<path fill="#34323a" d="M3 16h7v-6h5V6h8v8h5v12H3z"/><path fill="#716772" d="M5 18h7v3H5zm12-10h5v3h-5zm1 8h7v4h-7z"/>',
  iron: '<path fill="#566b80" d="M2 18 13 8h14l3 7-10 10H2z"/><path fill="#b4c9d3" d="M2 18 13 8h14L17 18z"/><path fill="#8596a9" d="M2 18h15l3 7H2z"/>',
  grain:
    '<path d="M13 4h6v4h-6zm-1 7h8l6 8v7H6v-7z" fill="#c88849"/><path d="M12 3h3v4h-3zm3 8h4v3h-4zm-4 4h4v4h-4zm-3 5h4v4H8z" fill="#ffe4a1"/><path d="M11 8h10v3H11zM7 25h18v3H7zm15-8h2v7h-4v-3h2z" fill="#865637"/><path d="M14 17h4v6h-4z" fill="#eec56f"/>',
  timber:
    '<path d="M3 17l14-12h7v6l-14 13H3z" fill="#a4683e"/><path d="M11 21L23 9h6v7L17 28h-6z" fill="#865339"/><path d="M3 16h7v7H3zm8 5h6v6h-6z" fill="#fbd19a"/><path d="M5 18h3v3H5zm8 5h2v2h-2z" fill="#ae7643"/><path d="M3 16L17 4h4L7 16zm8 5L23 9h4L15 21z" fill="#d9995b"/>',
  tools:
    '<path d="M7 25L22 8l3 3-15 17z" fill="#d19352"/><path d="M6 5h11l8 7-5 6L9 8H6z" fill="#899da9"/><path d="M7 4h11l8 7-2 2-8-7H7z" fill="#d1e4e7"/>',
  alms: '<path d="M4 15h15v11H4zm11-7h13v17H15z" fill="#9c743b"/><path d="M5 15h14v3H5zm0 5h12v2H5zm11-8h11v3H16zm0 6h11v3H16zm0 5h11v2H16z" fill="#e4b660"/><ellipse fill="#fff0a4" cx="21" cy="8" rx="7" ry="3"/>',
}
function workshop(t: LedgerRow['towns'][number]) {
  const f = t.forge
  if (!f || t.forged == null) return ''
  const row = (good: string, made: number, stock: number, price: number) =>
    `<tr><th scope="row">${good}</th><td>${format(made)}</td><td>${format(stock)}</td><td>${format(price, 2)}</td></tr>`
  return `<table class="forge">
    <caption>Farm tools · Prices in silver</caption>
    <thead><tr><th>Good</th><th>Made</th><th>Stock</th><th>Price</th></tr></thead>
    <tbody>
    ${row('Timber', t.logged, t.timber, t.woodPrice)}
    ${row('Charcoal', f.burned, f.charcoal, f.charcoalPrice)}
    ${row('Ore', f.mined, f.ore, f.orePrice)}
    ${row('Iron', f.smelted, f.iron, f.ironPrice)}
    ${row('Tools', t.forged, t.tools, t.toolPrice)}
    </tbody></table>
    ${f.limit ? `<div>Bottleneck · <b>${f.limit}</b></div>` : ''}
    ${f.repaired ? `<div>Repaired with timber · <b>${format(f.repaired)}</b></div>` : ''}`
}
function register(r: LedgerRow) {
  const selected = r.towns[place]
  const t = balances(r, place)
  const related = (s: { from: number; to: number }) =>
    includesTown(r, place, s.from) || includesTown(r, place, s.to)
  const shipments = r.shipments.filter(related).sort((a, b) => b.value - a.value)
  const gifts = r.gifts.filter(related).sort((a, b) => b.value - a.value)
  const city = (i: number) => `<button data-town="${i}">${r.towns[i].name}</button>`
  const account = (label: string, v: string) => `<div class="account">${label}<b>${v}</b></div>`
  let balance =
    place < 0 ? '' : account(r.realms[selected.realm].name, selected.specialty ?? 'Year ' + r.year)
  if (t?.cash != null) balance += account('Silver on hand', format(t.cash))
  if (t?.debt > 0)
    balance += account(
      place < 0 ? 'Grain debt' : `Owed to ${r.towns[selected.creditor].name} by ${selected.due}`,
      format(t.debt),
    )
  if (selected?.funding) {
    for (const part of selected.funding)
      balance += account('Held by ' + r.towns[part.bank].name + ' bank', format(part.amount))
  }
  if (t?.reserves != null) {
    balance +=
      `<details><summary>Bank accounts · ${format(t.reserves)} in reserve</summary>` +
      account('Public loans', format(t.loans)) +
      account('Deposits', format(t.deposits)) +
      account('Equity', format(t.reserves + t.loans - t.deposits)) +
      account('Losses this year', format(t.loss)) +
      '</details>'
  }
  const list = [...shipments, ...gifts].map(
    (
      s,
    ) => `<div class="cargo"><svg viewBox="0 0 32 32" shape-rendering="crispEdges" aria-hidden="true">${glyph[s.good ?? 'alms']}</svg>
 <div><strong>${city(s.from)} → ${city(s.to)}</strong><div class="invoice">${s.good ? format(s.units) + ' ' + s.good : 'Alms · ' + s.faith}</div></div>
 <div class="invoice">${format(s.value)} silver${s.credit ? '<br>' + format(s.credit) + ' on credit' : ''}</div></div>`,
  )
  $('#stamp').textContent = 'Year ' + r.year
  const message = !t
    ? 'This realm held no towns in this year.'
    : r.year < opening
      ? 'Trade invoices begin in year ' + (opening + 1) + '.'
      : r.year === opening
        ? 'Opening balances. The first harvest under market rules is next year.'
        : 'No shipments or shrine gifts this year.'
  $('#register').innerHTML =
    balance +
    (selected ? workshop(selected) : '') +
    (list.length
      ? list.slice(0, 3).join('') +
        (list.length > 3
          ? `<details><summary>${list.length - 3} more transfers</summary>${list.slice(3).join('')}</details>`
          : '')
      : `<p class="empty">${message}</p>`)
  const items = localEvents(r).sort((a, b) => Number(shock(b)) - Number(shock(a)))
  if (!items.length) {
    for (let i = historyRows.indexOf(r) - 1; i >= 0 && items.length < 2; i--) {
      items.push(...localEvents(historyRows[i]).slice(0, 2 - items.length))
    }
  }
  $('#news').innerHTML =
    items
      .map(
        (e) =>
          `<a class="note" target="_blank" rel="noopener" href="${atlas}year=${e.year}&event=${e.id}">${seal(e.type)}<div><small>Year ${e.year} · ${category(e.type)} ↗</small><b>${e.title}</b>${e.type === 'market' || e.type === 'reform' ? e.text : ''}</div></a>` +
          (e.type === 'market' && e.cause != null && ['bankLoss', 'default', 'repaid'].includes(e.kind)
            ? `<a class="bond" target="_blank" rel="noopener" href="${atlas}year=${e.causeYear}&event=${e.cause}">Original grain bond · Year ${e.causeYear} ↗</a>`
            : ''),
      )
      .join('') || '<p class="empty">No local records for this period.</p>'
}
function heat() {
  const scale = ['#be644f', '#e7bd71', '#4e5050', '#323c43', '#306461', '#367e78', '#51a091', '#79cbbc']
  const last = shown.at(-1)
  const count = Math.min(5, shown.length)
  const times = Array.from(
    { length: count },
    (_, i) => shown[Math.round((i * (shown.length - 1)) / Math.max(1, count - 1))].year,
  )
  $('#heat').innerHTML =
    `<div class="axis">${times.map((y) => '<span>' + y + '</span>').join('')}</div>` +
    last.towns
      .map((t) => {
        const rects = shown
          .map(
            (r, i) =>
              `<rect x="${i}" width=".98" height="1" fill="${scale[Math.min(7, Math.floor(r.towns[t.id].reserve))]}"><title>${t.name}, year ${r.year} · ${format(r.towns[t.id].reserve, 1)} months</title></rect>`,
          )
          .join('')
        return `<button data-town="${t.id}" class="${place === t.id ? 'chosen' : ''}">${crest(last.realms[t.realm])}${t.name}<svg class="bands" viewBox="0 0 ${shown.length} 1" preserveAspectRatio="none">${rects}</svg></button>`
      })
      .join('')
}
function pin(index: number) {
  pins = shown[index].year
  inspect(index)
}
$('#previous').onclick = () => pin(shocks.filter((i) => i < active).at(-1))
$('#next').onclick = () => pin(shocks.find((i) => i > active))
$('#records').onclick = () => pin(active)
function pointer(e: MouseEvent) {
  const pos = e.clientX - $('#plot').getBoundingClientRect().left
  return Math.max(
    0,
    Math.min(
      shown.length - 1,
      Math.round(((pos - axes.left) * (shown.length - 1)) / (axes.right - axes.left)),
    ),
  )
}
const target = $('#plot')
target.onpointermove = (e) => {
  if (axes && pins == null && e.pointerType === 'mouse' && pointer(e) !== active) inspect(pointer(e))
}
target.onpointerleave = () => {
  if (axes && pins == null) inspect(shown.length - 1)
}
target.onclick = (e) => {
  if (axes) {
    pin(pointer(e))
  }
}
target.onkeydown = (e) => {
  const next = { ArrowLeft: active - 1, ArrowRight: active + 1, End: shown.length - 1, Home: 0 }[e.key]
  if (next == null || !shown.length) return
  e.preventDefault()
  pin(Math.max(0, Math.min(next, shown.length - 1)))
}
$('#reset').onclick = () => {
  pins = null
  inspect(shown.length - 1)
  if (!params.has('until')) refresh()
}
$<HTMLSelectElement>('#metric').onchange = (e) => {
  if (!(e.target instanceof HTMLSelectElement) || !isMetric(e.target.value)) return
  metric = e.target.value
  chart()
}
$<HTMLSelectElement>('#place').onchange = (e) => {
  if (!(e.target instanceof HTMLSelectElement)) return
  selectPlace(Number(e.target.value))
  chart()
}
function selectPlace(id: number) {
  if (id === compare) compare = place
  place = id
}
$<HTMLSelectElement>('#compare').onchange = (e) => {
  if (!(e.target instanceof HTMLSelectElement)) return
  compare = e.target.value === '' ? null : Number(e.target.value)
  chart()
}
document.addEventListener('click', (e) => {
  if (!(e.target instanceof Element)) return
  const b = e.target.closest('button')
  if (!b) return
  const d = b.dataset
  if (d.page !== undefined) {
    if (!shown.length) {
      location.href = atlas + 'view=' + (d.page || 'atlas')
      return
    }
    if (d.page !== 'ledger')
      location.href = atlas + 'year=' + shown[active].year + (d.page ? '&view=' + d.page : '')
    return
  }
  if (d.town !== undefined) {
    selectPlace(Number(d.town))
    if (b.closest('#heat')) {
      const box = b.querySelector('.bands').getBoundingClientRect()
      const pos = (e.clientX - box.left) / box.width
      pins =
        pos >= 0 && pos <= 1
          ? shown[Math.min(shown.length - 1, Math.floor(pos * shown.length))].year
          : null
      metric = 'reserve'
      window.scrollTo({ top: 0, behavior: 'smooth' })
    }
  } else if (isMetric(d.measure)) metric = d.measure
  else if (d.years) span = Number(d.years)
  else return
  chart()
})
let resizeTimer: number
window.onresize = () => {
  clearTimeout(resizeTimer)
  if (shown.length)
    resizeTimer = setTimeout(() => {
      plot()
      const row = shown[active]
      drawCursor(val(row), compare == null ? null : val(row, metric, compare))
    }, 150)
}
async function load() {
  const res = await fetch(
    '/api/ledger' + (params.has('until') ? '?until=' + encodeURIComponent(params.get('until')) : ''),
    { cache: 'no-store' },
  )
  if (!res.ok) throw Error('Ledger unavailable')
  const packet: LedgerPacket = await res.json()
  opening = packet.markets
  const end = packet.initial.year + packet.tape.length
  if (end === historyRows.at(-1)?.year) {
    $('#error').hidden = true
    return
  }
  historyRows = readLedger(packet)
  if (historyRows.at(-1).towns[0]?.forge) {
    measures.toolPrice[3] = 'Local price per bundle. Select a town to see input prices in the register.'
    measures.forged[3] = 'Charcoal and ore yield iron for farm tools. Tools wear out over time.'
  }
  const last = historyRows.at(-1)
  minis = last.towns[0].households
    ? ['realGdp', 'gini', 'realWage', 'price', 'trade', 'temple']
    : ['price', 'trade', 'debt', 'reserve', 'pop', 'alms']
  const valid = (id: number) =>
    Number.isInteger(id) && (id === -1 || (id >= 0 ? !!last.towns[id] : !!last.realms[-2 - id]))
  if (!valid(place)) place = -1
  if (!valid(compare) || compare === place) compare = null
  if (pins != null && end - pins > span) span = 160
  metric ??= end - opening >= 15 ? 'price' : 'reserve'
  const options =
    '<option value="-1">Whole world</option>' +
    '<optgroup label="Realms">' +
    [...last.realms]
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((r) => `<option value="${-2 - r.id}">${r.name} realm</option>`)
      .join('') +
    '</optgroup>' +
    '<optgroup label="Towns">' +
    [...last.towns]
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((t) => `<option value="${t.id}">${t.name}</option>`)
      .join('') +
    '</optgroup>'
  $<HTMLSelectElement>('#place').innerHTML = options
  $<HTMLSelectElement>('#compare').innerHTML = '<option value="">None</option>' + options
  $<HTMLSelectElement>('#metric').innerHTML = Object.entries(measures)
    .map(([k, v]) => `<option value="${k}">${v[0]}</option>`)
    .join('')
  $('#era').textContent = (params.has('until') ? 'Archive' : 'Live world') + ' · Year ' + end
  if (params.has('until')) {
    const live = document.createElement('a')
    const filters = new URLSearchParams(params)
    filters.delete('year')
    filters.delete('until')
    live.href = 'ledger.html' + (filters.size ? '?' + filters : '')
    live.textContent = 'Go live'
    $('#era').append(' · ', live)
  }
  $('#archive').textContent = 'Prices in silver · Markets opened in year ' + opening
  $('#error').hidden = true
  $('.page').hidden = false
  chart()
}
function refresh() {
  load().catch((err) => {
    console.error(err)
    $('#error').hidden = false
    $('#error').innerHTML = 'Could not open these years. <a href="ledger.html">Open the live ledger</a>'
  })
}
refresh()
if (!params.has('until'))
  setInterval(() => {
    if (!document.hidden && pins == null) refresh()
  }, 300000)

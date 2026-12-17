import type { LedgerRow, LedgerPacket } from './accounts.js'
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
    'Local grain quote before trade. The world line averages the 24 towns equally.',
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
    'World totals count gifts once. Towns show gifts received less gifts sent.',
  ],
  cash: [
    'Treasury',
    'silver',
    0,
    'Silver held by local merchants and households. The world supply is fixed.',
  ],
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
const minis: Metric[] = ['price', 'trade', 'debt', 'reserve', 'pop', 'alms']
const requested = params.get('metric')
let metric = isMetric(requested) ? requested : null
let town = params.has('town') ? Number(params.get('town')) : -1
let historyRows: LedgerRow[] = [],
  span = 100,
  shown: LedgerRow[] = [],
  pins = Number(params.get('year')) || null,
  active: number,
  axes: {
    x: (n: number) => number
    y: (n: number) => number
    width: number
    left: number
    right: number
  },
  opening: number
const scope = (r: LedgerRow) => (town < 0 ? r.all : r.towns[town])
const val = (r: LedgerRow, k = metric) => scope(r)[k]
const line = (arr: number[], x: (i: number) => number, y: (v: number) => number) =>
  arr.map((v, i) => (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(v).toFixed(1)).join(' ')
function spark(k: Metric) {
  const values = shown.map((r) => val(r, k)).filter(Number.isFinite)
  if (values.length < 2) return ''
  const low = Math.min(...values),
    high = Math.max(...values)
  return `<svg viewBox="0 0 100 34" preserveAspectRatio="none" aria-hidden="true"><path d="${line(
    values,
    (i) => 2 + (i * 96) / (values.length - 1),
    (v) => (high === low ? 17 : 30 - ((v - low) * 26) / (high - low)),
  )}" stroke="${['debt', 'price'].includes(k) ? '#a34b16' : '#007465'}" fill="none" stroke-linejoin="round" stroke-width="1.6" vector-effect="non-scaling-stroke"/></svg>`
}
function plot() {
  const el = $('#plot'),
    width = el.clientWidth,
    height = el.clientHeight
  const compare = town >= 0 && ['price', 'toolPrice', 'woodPrice', 'reserve'].includes(metric)
  const values = shown.map((r) => val(r)),
    avg = compare ? shown.map((r) => r.all[metric]) : []
  const min = Math.min(...values, ...avg),
    max = Math.max(...values, ...avg)
  const [label, unit, d, about] = measures[metric]
  const range = max - min || Math.abs(max) * 0.08 || 1
  const lo = min >= 0 ? Math.max(0, min - range * 0.14) : min - range * 0.14,
    hi = max + range * 0.16
  const tick = (v: number) => format(v, d || (hi - lo < 6 ? 1 : 0))
  const left = Math.max(42, Math.max(tick(lo).length, tick(hi).length) * 7 + 13)
  const right = width - 14,
    base = height - 28
  const x = (i: number) => left + (right - left) * (shown.length === 1 ? 0.5 : i / (shown.length - 1))
  const y = (v: number) => base - ((base - 18) * (v - lo)) / (hi - lo)
  axes = { x, y, width, left, right }
  const ticks = Array.from({ length: 5 }, (_, i) => lo + ((hi - lo) * i) / 4)
  const xcount = Math.min(shown.length, width < 460 ? 4 : 7)
  const years = Array.from({ length: xcount }, (_, j) =>
    Math.round((j * (shown.length - 1)) / Math.max(1, xcount - 1)),
  )
  const trace = line(values, x, y)
  const important = ['market', 'famine', 'drought', 'plague', 'war', 'founding', 'trade']
  const dots = shown
    .map((r, i) =>
      r.events.some(
        (e) =>
          important.includes(e.type) &&
          (town < 0 ? e.type === 'market' : e.site === town || e.other === town),
      )
        ? `<path fill="#e58969" transform="translate(${x(i)} ${base})" d="M-3 0l3-3 3 3-3 3z"/>`
        : '',
    )
    .join('')
  el.innerHTML = `<svg role="img" aria-label="${label} from year ${shown[0].year} through ${shown.at(-1).year}">
 <defs><linearGradient id="wash" x1="0" y1="0" x2="0" y2="1"><stop stop-color="var(--ink)" stop-opacity=".35"/><stop offset="1" stop-color="var(--ink)" stop-opacity=".01"/></linearGradient></defs>
 ${ticks.map((v) => `<path class="guide" d="M${left} ${y(v)}H${right}"/><text text-anchor="end" x="${left - 10}" y="${y(v) + 4}">${tick(v)}</text>`).join('')}
 ${years.map((i) => `<path class="guide" d="M${x(i)} 18V${base}"/><text text-anchor="middle" x="${x(i)}" y="${height - 5}">${shown[i].year}</text>`).join('')}
 <path class="fill" d="${trace}L${x(shown.length - 1)} ${base}H${x(0)}Z"/>
 ${compare ? `<path class="other" d="${line(avg, x, y)}"/>` : ''}
 <path class="trace" d="${trace}"/>${dots}
 <g id="cursor"><path class="hair" d="M0 18V${base}"/><circle class="point" r="5"/></g>
 </svg>`
  el.setAttribute('aria-valuemin', String(shown[0].year))
  el.setAttribute('aria-valuemax', String(shown.at(-1).year))
  $('#legend').innerHTML =
    about +
    (compare ? ' The dashed line shows the world value.' : '') +
    (dots
      ? ' ◆ marks ' +
        (town >= 0 ? 'local market events and shocks.' : 'grain bonds, defaults and repayments.')
      : '')
}
function chart() {
  const end = historyRows.at(-1).year
  shown = historyRows.filter((r) => r.year >= end - span && val(r) != null)
  if (!shown.length) {
    $('#plot').innerHTML =
      `<p class="empty">No observations for this measure yet. Markets open in year ${opening}. Annual flows and prices begin the following year.</p><button class="bordered" data-measure="pop">Show population</button>`
    $('#legend').textContent = ''
    shown = historyRows.filter((r) => r.year >= end - span)
    axes = null
  } else plot()
  $<HTMLSelectElement>('#metric').value = metric
  $<HTMLSelectElement>('#place').value = String(town)
  $('#periods').innerHTML = [25, 50, 100, 160]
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
function inspect(index: number) {
  const row = shown[index]
  active = index
  const n = val(row),
    [, unit, d] = measures[metric],
    start = val(shown[0])
  const diff = start && n != null ? ((n - start) / Math.abs(start)) * 100 : null
  $('#reading').innerHTML =
    `${format(n, d)} <span>${unit}</span>${diff != null && index > 0 ? `<em>${diff > 0 ? '+' : ''}${format(diff, 1)}% since ${shown[0].year}</em>` : ''}`
  $('#when').innerHTML =
    `<span>${pins != null ? '◆ ' : ''}Year ${row.year}</span><a href="${atlas}year=${row.year}${town >= 0 ? '&town=' + town : ''}">View on atlas ↗</a>`
  if (axes) {
    $('#cursor').setAttribute('transform', 'translate(' + axes.x(index) + ' 0)')
    $('#cursor circle').setAttribute('cy', String(axes.y(n)))
    $('#plot').setAttribute('aria-valuenow', String(row.year))
    $('#plot').setAttribute('aria-valuetext', `Year ${row.year}, ${format(n, d)} ${unit}`)
  }
  for (const k of minis) $('#v-' + k).textContent = format(val(row, k), measures[k][2])
  register(row)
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
  const selected = r.towns[town]
  const t = selected ?? r.all
  const related = (s: { from: number; to: number }) => town < 0 || s.from === town || s.to === town
  const shipments = r.shipments.filter(related).sort((a, b) => b.value - a.value)
  const gifts = r.gifts.filter(related).sort((a, b) => b.value - a.value)
  const city = (i: number) => `<button data-town="${i}">${r.towns[i].name}</button>`
  const account = (label: string, v: string) => `<div class="account">${label}<b>${v}</b></div>`
  let balance =
    town < 0 ? '' : account(r.realms[selected.realm].name, selected.specialty ?? 'Year ' + r.year)
  if (t.cash != null) balance += account('Silver on hand', format(t.cash))
  if (t.debt > 0)
    balance += account(
      town < 0 ? 'Grain debt' : `Owed to ${r.towns[selected.creditor].name} by ${selected.due}`,
      format(t.debt),
    )
  const list = [...shipments, ...gifts].map(
    (
      s,
    ) => `<div class="cargo"><svg viewBox="0 0 32 32" shape-rendering="crispEdges" aria-hidden="true">${glyph[s.good ?? 'alms']}</svg>
 <div><strong>${city(s.from)} → ${city(s.to)}</strong><div class="invoice">${s.good ? format(s.units) + ' ' + s.good : 'Alms · ' + s.faith}</div></div>
 <div class="invoice">${format(s.value)} silver${s.credit ? '<br>' + format(s.credit) + ' on credit' : ''}</div></div>`,
  )
  $('#stamp').textContent = 'Year ' + r.year
  const message =
    r.year < opening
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
  const nearby = historyRows
    .filter((x) => x.year <= r.year)
    .flatMap((x) => x.events)
    .filter(
      (e) =>
        (town < 0 || e.site === town || e.other === town) &&
        [
          'market',
          'trade',
          'plague',
          'drought',
          'famine',
          'war',
          'migration',
          'invention',
          'alliance',
          'prophecy',
          'dispute',
        ].includes(e.type),
    )
    .reverse()
  const items = [...nearby.filter((e) => e.year === r.year || e.type === 'market'), ...nearby]
  $('#news').innerHTML =
    [...new Set(items)]
      .slice(0, 2)
      .map(
        (e) =>
          `<a class="note" href="${atlas}year=${e.year}&event=${e.id}">${seal(e.type)}<div><small>Year ${e.year} · ${category(e.type)}</small><b>${e.title}</b>${e.type === 'market' ? e.text : ''}</div></a>`,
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
        return `<button data-town="${t.id}" class="${town === t.id ? 'chosen' : ''}">${crest(last.realms[t.realm])}${t.name}<svg class="bands" viewBox="0 0 ${shown.length} 1" preserveAspectRatio="none">${rects}</svg></button>`
      })
      .join('')
}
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
    const i = pointer(e)
    pins = shown[i].year
    inspect(i)
  }
}
target.onkeydown = (e) => {
  const next = { ArrowLeft: active - 1, ArrowRight: active + 1, End: shown.length - 1, Home: 0 }[e.key]
  if (next == null || !axes) return
  e.preventDefault()
  const i = Math.max(0, Math.min(next, shown.length - 1))
  pins = shown[i].year
  inspect(i)
}
$('#reset').onclick = () => {
  pins = null
  inspect(shown.length - 1)
}
$<HTMLSelectElement>('#metric').onchange = (e) => {
  if (!(e.target instanceof HTMLSelectElement) || !isMetric(e.target.value)) return
  metric = e.target.value
  chart()
}
$<HTMLSelectElement>('#place').onchange = (e) => {
  if (!(e.target instanceof HTMLSelectElement)) return
  town = Number(e.target.value)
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
    town = Number(d.town)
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
  if (shown.length) resizeTimer = setTimeout(chart, 150)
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
  if (!historyRows[0].towns[town]) town = -1
  metric ??= end - opening >= 15 ? 'price' : 'reserve'
  $<HTMLSelectElement>('#place').innerHTML =
    '<option value="-1">Whole world</option>' +
    [...historyRows[0].towns]
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((t) => `<option value="${t.id}">${t.name}</option>`)
      .join('')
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
    if (!document.hidden) refresh()
  }, 300000)

import { menu } from './desktop.js'
menu('ledger')
import { readLedger } from './accounts.js'
import { crest, icon, seal, category } from './art.js'
import { studyArchive } from './study.js'
const $ = (q) => document.querySelector(q)
const params = new URLSearchParams(location.search)
const divineSample = params.get('sample') === 'oracle'
const sample = divineSample || params.get('sample') === '1'
const sampleSeed = divineSample ? 714 : params.get('seed') === '7' ? 7 : 2
const atlas = divineSample
  ? './?study=oracle&'
  : sample
    ? './?study=markets&seed=' + sampleSeed + '&'
    : './?'
const format = (n, d = 0) =>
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
}
const minis = ['price', 'trade', 'debt', 'reserve', 'pop', 'alms']
let metric =
  measures[params.get('metric')] && Object.hasOwn(measures, params.get('metric'))
    ? params.get('metric')
    : null
let town = params.has('town') ? Number(params.get('town')) : -1
let packet
const winters = new Map()
let historyRows = [],
  span = 100,
  shown = [],
  pins = Number(params.get('year')) || null,
  active,
  axes,
  opening
const scope = (r) => (town < 0 ? r.all : r.towns[town])
const val = (r, k = metric) => scope(r)[k]
const line = (arr, x, y) =>
  arr.map((v, i) => (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(v).toFixed(1)).join(' ')
function spark(k) {
  const values = shown.map((r) => val(r, k)).filter(Number.isFinite)
  if (values.length < 2) return ''
  const low = Math.min(...values),
    high = Math.max(...values)
  return `<svg viewBox="0 0 100 34" preserveAspectRatio="none" aria-hidden="true"><path d="${line(
    values,
    (i) => 2 + (i * 96) / (values.length - 1),
    (v) => (high === low ? 17 : 30 - ((v - low) * 26) / (high - low)),
  )}" stroke="${['debt', 'price'].includes(k) ? '#e3a66d' : '#6ec5b2'}" fill="none" stroke-linejoin="round" stroke-width="1.6" vector-effect="non-scaling-stroke"/></svg>`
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
  const tick = (v) => format(v, d || (hi - lo < 6 ? 1 : 0))
  const left = Math.max(42, Math.max(tick(lo).length, tick(hi).length) * 7 + 13)
  const right = width - 14,
    base = height - 28
  const x = (i) => left + (right - left) * (shown.length === 1 ? 0.5 : i / (shown.length - 1))
  const y = (v) => base - ((base - 18) * (v - lo)) / (hi - lo)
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
  el.setAttribute('aria-valuemin', shown[0].year)
  el.setAttribute('aria-valuemax', shown.at(-1).year)
  $('#legend').innerHTML =
    about +
    (compare ? ' The dashed line shows the world value.' : '') +
    (dots
      ? ' ◆ marks ' +
        (town >= 0 ? 'local market events and shocks.' : 'grain bonds, defaults and repayments.')
      : '') +
    (!sample && shown.at(-1).year - opening < 25
      ? ` <a href="?sample=1">Explore 152 years of sample markets →</a>`
      : '')
}
function chart() {
  const end = historyRows.at(-1).year
  shown = historyRows.filter((r) => r.year >= end - span && val(r) != null)
  if (!shown.length) {
    $('#plot').innerHTML =
      `<p class="empty">No observations for this measure yet. Markets open in year ${opening}. Annual flows and prices begin the following year.</p><a href="?sample=1&metric=${metric}">Explore this measure in the sample world →</a>`
    $('#legend').textContent = measures[metric][3]
    shown = historyRows.filter((r) => r.year >= end - span)
    axes = null
  } else plot()
  $('#metric').value = metric
  $('#place').value = town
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
function inspect(index) {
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
    $('#cursor circle').setAttribute('cy', axes.y(n))
    $('#plot').setAttribute('aria-valuenow', row.year)
    $('#plot').setAttribute('aria-valuetext', `Year ${row.year}, ${format(n, d)} ${unit}`)
  }
  for (const k of minis) $('#v-' + k).textContent = format(val(row, k), measures[k][2])
  register(row)
  compare(row)
}
function compare(row) {
  const box = $('#compare')
  box.innerHTML = ''
  if (pins == null) return
  const item =
    row.events.find((e) => e.type === 'market' && e.site === town) ??
    row.events.find((e) => e.type === 'market' && (town < 0 || e.site === town || e.other === town))
  if (!item) return
  const year = item.kind === 'loan' ? row.year : item.causeYear
  const normal = historyRows.find((r) => r.year === year)
  if (!normal || year <= packet.initial.year) return
  if (!winters.has(year)) winters.set(year, readLedger(packet, year).at(-1))
  const alt = winters.get(year)
  const city = normal.towns[item.site]
  const other = alt.towns[item.site]
  const famine = alt.events.find((e) => e.site === item.site && e.type === 'famine')
  const outcome = historyRows
    .flatMap((r) => r.events)
    .find((e) => e.site === item.site && e.causeYear === year && e.type === 'market' && e.kind !== 'loan')
  const title = item.kind === 'loan' ? outcome : item
  const scale = Math.max(city.pop, other.pop)
  const bar = (tag, n) =>
    `<div class="result"><span>${tag}</span><div><b style="width:${(100 * n) / scale}%"></b></div>${format(n)}</div>`
  box.innerHTML = `<div class="cap">One winter replayed ◆ Year ${year}</div><h2>What if ${city.name} had to pay cash?</h2>
 <p>Residents at winter’s end, including migration. The replay blocks all new grain loans for this year and keeps earlier debts and divine decisions.</p>
 ${bar('Recorded', city.pop)}${bar('Cash only', other.pop)}
 <p>${famine ? 'With cash only, ' + city.name + ' faced famine. ' + famine.text : ''} ${title ? '<a href="' + atlas + 'year=' + title.year + '&event=' + title.id + '">' + title.title + ' in ' + title.year + ' ↗</a>' : ''}</p>`
}

const glyph = {
  grain:
    '<path d="M13 4h6v4h-6zm-1 7h8l6 8v7H6v-7z" fill="#c88849"/><path d="M12 3h3v4h-3zm3 8h4v3h-4zm-4 4h4v4h-4zm-3 5h4v4H8z" fill="#ffe4a1"/><path d="M11 8h10v3H11zM7 25h18v3H7zm15-8h2v7h-4v-3h2z" fill="#865637"/><path d="M14 17h4v6h-4z" fill="#eec56f"/>',
  timber:
    '<path d="M3 17l14-12h7v6l-14 13H3z" fill="#a4683e"/><path d="M11 21L23 9h6v7L17 28h-6z" fill="#865339"/><path d="M3 16h7v7H3zm8 5h6v6h-6z" fill="#fbd19a"/><path d="M5 18h3v3H5zm8 5h2v2h-2z" fill="#ae7643"/><path d="M3 16L17 4h4L7 16zm8 5L23 9h4L15 21z" fill="#d9995b"/>',
  tools:
    '<path d="M7 25L22 8l3 3-15 17z" fill="#d19352"/><path d="M6 5h11l8 7-5 6L9 8H6z" fill="#899da9"/><path d="M7 4h11l8 7-2 2-8-7H7z" fill="#d1e4e7"/>',
  alms: '<path d="M4 15h15v11H4zm11-7h13v17H15z" fill="#9c743b"/><path d="M5 15h14v3H5zm0 5h12v2H5zm11-8h11v3H16zm0 6h11v3H16zm0 5h11v2H16z" fill="#e4b660"/><ellipse fill="#fff0a4" cx="21" cy="8" rx="7" ry="3"/>',
}
function register(r) {
  const t = scope(r)
  const related = (s) => town < 0 || s.from === town || s.to === town
  const shipments = r.shipments.filter(related).sort((a, b) => b.value - a.value)
  const gifts = r.gifts.filter(related).sort((a, b) => b.value - a.value)
  const city = (i) => `<button data-town="${i}">${r.towns[i].name}</button>`
  const account = (label, v) => `<div class="account">${label}<b>${v}</b></div>`
  let balance = town < 0 ? '' : account(r.realms[t.realm].name, t.specialty ?? 'Year ' + r.year)
  if (t.cash != null) balance += account('Silver on hand', format(t.cash))
  if (t.debt > 0)
    balance += account(
      town < 0 ? 'Grain debt' : `Owed to ${r.towns[t.creditor].name} by ${t.due}`,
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
function pointer(e) {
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
$('#metric').onchange = (e) => {
  metric = e.target.value
  chart()
}
$('#place').onchange = (e) => {
  town = Number(e.target.value)
  chart()
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('button')
  if (!b) return
  const d = b.dataset
  if (d.page !== undefined) {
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
  } else if (d.measure) metric = d.measure
  else if (d.years) span = Number(d.years)
  else return
  chart()
})
let resizeTimer
window.onresize = () => {
  clearTimeout(resizeTimer)
  if (shown.length) resizeTimer = setTimeout(chart, 150)
}
async function load() {
  if (divineSample) {
    const tape = await (await fetch('oracle-tape.json')).json()
    const w = studyArchive(false, 714, tape)
    const until = Math.max(0, Math.min(900, Number.parseInt(params.get('until') ?? '900', 10) || 0))
    const start = Math.max(0, until - 160)
    packet = {
      initial: w.year(start),
      epoch: 128,
      markets: 128,
      divine: 128,
      tape: Array.from({ length: until - start }, (_, i) => tape[start + i - 128] ?? []),
    }
  } else if (sample) {
    const w = studyArchive(true, sampleSeed)
    packet = {
      initial: w.year(140),
      epoch: 128,
      markets: 148,
      tape: Array.from({ length: 160 }, () => []),
    }
  } else {
    const res = await fetch(
      '/api/ledger' + (params.has('until') ? '?until=' + encodeURIComponent(params.get('until')) : ''),
      { cache: 'no-store' },
    )
    if (!res.ok) throw Error('Ledger unavailable')
    packet = await res.json()
  }
  opening = packet.markets
  const end = packet.initial.year + packet.tape.length
  if (end === historyRows.at(-1)?.year) {
    $('#error').hidden = true
    return
  }
  winters.clear()
  historyRows = readLedger(packet)
  if (!historyRows[0].towns[town]) town = -1
  metric ??= end - opening >= 15 ? 'price' : 'reserve'
  $('#place').innerHTML =
    '<option value="-1">Whole world</option>' +
    [...historyRows[0].towns]
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((t) => `<option value="${t.id}">${t.name}</option>`)
      .join('')
  $('#metric').innerHTML = Object.entries(measures)
    .map(([k, v]) => `<option value="${k}">${v[0]}</option>`)
    .join('')
  $('#era').textContent =
    (sample ? 'Sample world · Seed ' + sampleSeed : params.has('until') ? 'Archive' : 'Live world') +
    '  ◆  Year ' +
    end
  $('#archive').textContent = 'Prices in silver · Markets opened in year ' + opening
  $('#error').hidden = true
  $('.page').hidden = false
  chart()
}
document.querySelectorAll('[data-icon]').forEach((n) => (n.innerHTML = icon(n.dataset.icon)))
if (sample) {
  $('#source').textContent = 'Live ledger'
  $('#source').href = 'ledger.html'
}
function refresh() {
  load().catch((err) => {
    console.error(err)
    $('#error').hidden = false
    $('#error').innerHTML = 'Could not open these years. <a href="ledger.html">Open the live ledger</a>'
  })
}
refresh()
if (!sample && !params.has('until'))
  setInterval(() => {
    if (!document.hidden) refresh()
  }, 300000)

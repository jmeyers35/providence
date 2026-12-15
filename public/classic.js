import { menu } from './desktop.js'
menu('classic')
import { district, animate } from './borough.js'
import { geography, generate } from './terrain.js'
import { readLedger } from './accounts.js'

const $ = (q) => document.querySelector(q)
const fmt = (n) => n.toLocaleString('en-US')
const small = matchMedia('(max-width:760px)')
const reduced = matchMedia('(prefers-reduced-motion:reduce)')
const scene = $('#scene'),
  ctx = scene.getContext('2d'),
  mini = $('#mini')
let id = Number(new URLSearchParams(location.search).get('town') ?? 21)
let w,
  rows = [],
  view,
  points = [],
  story = 0,
  metric = 0,
  zoom = 2,
  dx = 0,
  dy = 0,
  tick = 0,
  z = 1
const metrics = { pop: 'Population', food: 'Grain stores', reserve: 'Months of food' }
function draw() {
  if (!view) return
  const k = Math.max(zoom, scene.width / 1300, scene.height / 820)
  const clamp = (v, limit) => Math.min(limit, Math.max(-limit, v))
  dx = clamp(dx, (view.layer.width * k - scene.width) / 2)
  dy = clamp(dy, (view.layer.height * k - scene.height) / 2)
  ctx.setTransform(k, 0, 0, k, Math.round(scene.width / 2 + dx), Math.round(scene.height / 2 + dy))
  ctx.translate(-660, -430)
  ctx.imageSmoothingEnabled = false
  ctx.drawImage(view.layer, 0, 0)
  animate(ctx, view, tick)
  $('#scale').textContent = Number(k.toFixed(1)) + '×'
}
function center() {
  dx = small.matches ? 14 : -70
  dy = small.matches ? -100 : 25
  draw()
}
function size() {
  scene.width = scene.clientWidth
  scene.height = scene.clientHeight
  center()
}
function magnify(d) {
  const previous = zoom
  zoom = Math.max(1, Math.min(5, zoom + d))
  dx *= zoom / previous
  dy *= zoom / previous
  draw()
}
$('#plus').onclick = () => magnify(1)
$('#minus').onclick = () => magnify(-1)
$('#home').onclick = () => {
  zoom = 2
  center()
}
scene.onwheel = (e) => {
  e.preventDefault()
  magnify(-Math.sign(e.deltaY))
}
function draggable(handle, drag) {
  handle.onpointerdown = (e) => {
    if (e.target.closest('button')) return
    const pos = handle.parentElement
    const a = pos.offsetLeft,
      b = pos.offsetTop,
      px = dx,
      py = dy
    handle.setPointerCapture(e.pointerId)
    handle.onpointermove = (p) => drag(p.clientX - e.clientX, p.clientY - e.clientY, a, b, px, py)
    handle.onlostpointercapture = () => (handle.onpointermove = null)
  }
}
draggable(scene, (a, b, _, __, x, y) => {
  dx = x + a
  dy = y + b
  draw()
})
for (const panel of document.querySelectorAll('section')) {
  panel.onpointerdown = () => (panel.style.zIndex = ++z)
  draggable(panel.querySelector('h2'), (u, v, a, b) => {
    const x = Math.min(scene.width - panel.offsetWidth, Math.max(0, a + u))
    const y = Math.min(scene.height - panel.offsetHeight, Math.max(0, b + v))
    Object.assign(panel.style, { left: x + 'px', top: y + 'px', right: 'auto', bottom: 'auto' })
  })
}
for (const b of document.querySelectorAll('section h2 button'))
  b.onclick = () => (b.closest('section').hidden = true)
for (const b of document.querySelectorAll('[data-open]'))
  b.onclick = () => {
    const panel = $('#' + b.dataset.open)
    panel.hidden = !panel.hidden
    panel.style.zIndex = ++z
    if (small.matches && !panel.hidden) $(panel.id === 'world' ? '#report' : '#world').hidden = true
  }
$('#about').onclick = () => $('dialog').showModal()
function worldMap() {
  const c = mini.getContext('2d'),
    { width, height } = mini
  const elev = geography(w.seed)
  points = generate(w.seed).sites.map(({ x, y }) => [Math.floor(x * width), Math.floor(y * height)])
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const h = elev(x / width, y / height)
      c.fillStyle =
        h < -0.2
          ? '#21498a'
          : h < 0
            ? '#2476ac'
            : h < 0.07
              ? '#fcd774'
              : h < 0.36
                ? '#82b344'
                : h < 0.62
                  ? '#438844'
                  : h < 0.84
                    ? '#856b41'
                    : '#ffedca'
      c.fillRect(x, y, 1, 1)
    }
  points.forEach(([x, y], i) => {
    c.fillStyle = '#100f1c'
    c.fillRect(x - 2, y - 2, 5, 5)
    c.fillStyle = i === id ? '#ff3712' : '#fffce6'
    c.fillRect(x - 1, y - 1, 3, 3)
  })
  const [x, y] = points[id]
  c.strokeStyle = 'white'
  c.lineWidth = 2
  c.strokeRect(x - 7, y - 6, 14, 12)
}
mini.onclick = (e) => {
  const p = points.map(([x, y]) =>
    Math.hypot(
      (e.offsetX * mini.width) / mini.clientWidth - x,
      (e.offsetY * mini.height) / mini.clientHeight - y,
    ),
  )
  choose(p.indexOf(Math.min(...p)))
}
function graph() {
  if (!rows.length) return
  const key = Object.keys(metrics)[metric],
    series = rows.map((r) => r.towns[id][key])
  const min = Math.min(...series),
    max = Math.max(...series)
  const c = $('#graph').getContext('2d')
  c.clearRect(0, 0, 224, 72)
  c.fillStyle = '#385451'
  for (let x = 0; x < 224; x += 14) c.fillRect(x, 0, 1, 72)
  for (let y = 0; y < 72; y += 14) c.fillRect(0, y, 224, 1)
  c.fillStyle = '#87fc68'
  let last
  series.forEach((v, i) => {
    const y = 65 - Math.round((60 * (v - min)) / (max - min || 1))
    const x = Math.round((222 * i) / Math.max(1, series.length - 1))
    if (last) {
      const [a, b] = last
      const steps = Math.max(x - a, Math.abs(y - b))
      for (let j = 0; j <= steps; j++)
        c.fillRect(a + Math.round(((x - a) * j) / steps), b + Math.round(((y - b) * j) / steps), 2, 2)
    }
    last = [x, y]
  })
  const change = series.at(-1) / series[0] - 1
  $('#metric').textContent = metrics[key] + ' ▸'
  $('#trend').textContent = Number.isFinite(change)
    ? (change > 0 ? '+' : '') + (change * 100).toFixed(1) + '%'
    : '—'
  $('#trend').style.color = change < 0 ? '#ffa28a' : '#99ff77'
  $('#period').innerHTML =
    '<span>Y' +
    rows[0].year +
    '</span><span>' +
    fmt(Math.floor(min)) +
    '–' +
    fmt(Math.ceil(max)) +
    '</span><span>Y' +
    rows.at(-1).year +
    '</span>'
}
$('#metric').onclick = $('#graph').onclick = () => {
  metric = (metric + 1) % Object.keys(metrics).length
  graph()
}
function bulletin() {
  const e = w.events.at(-1 - story)
  if (!e) return
  $('#news').textContent = 'Y' + e.year + ' • ' + e.title + ' — ' + e.text
  $('#news').href = './?year=' + e.year + '&event=' + e.id
}
$('#more').onclick = () => {
  if (w) {
    story = (story + 1) % w.events.length
    bulletin()
  }
}
function render() {
  const t = w.towns[id],
    realm = w.realms[t.realm]
  try {
    const key = 'providence-' + w.seed
    const last = localStorage.getItem(key)
    if (last === null) localStorage.setItem(key, w.year)
    $('#recap').classList.toggle('new', last !== null && Number(last) < w.year)
  } catch {}
  $('#place').textContent = t.name
  $('#realm').textContent = realm.name + ' · ' + t.market.specialty
  $('#town').value = id
  $('#inspect').href = './?year=' + w.year + '&town=' + id
  $('#books').href = $('#ledger').href = './ledger.html?town=' + id
  const stats = {
    Residents: fmt(t.pop),
    'Grain reserve': ((12 * t.food) / t.pop).toFixed(1) + ' mo',
    Silver: fmt(t.market.cash),
    'Grain price': t.market.price.toFixed(2),
  }
  $('dl').replaceChildren()
  for (const [key, value] of Object.entries(stats)) {
    const k = document.createElement('dt'),
      v = document.createElement('dd')
    k.textContent = key
    v.textContent = value
    $('dl').append(k, v)
  }
  worldMap()
  graph()
  view = district(t, realm, w.seed)
  draw()
}
function choose(i) {
  if (!w) return
  id = (i + w.towns.length) % w.towns.length
  history.replaceState(null, '', '?town=' + id)
  if (small.matches) {
    $('#world').hidden = true
    $('#report').hidden = false
  }
  render()
  center()
}
$('#town').onchange = (e) => choose(Number(e.target.value))
$('#prev').onclick = () => choose(id - 1)
$('#next').onclick = $('#forward').onclick = () => choose(id + 1)
async function read(path) {
  const r = await fetch('./api/' + path)
  if (!r.ok) throw Error('World unavailable')
  return r.json()
}
async function refresh() {
  try {
    const live = await read('world')
    if (live.year !== w?.year) {
      const log = await read('ledger?start=' + Math.max(0, live.year - 60) + '&until=' + live.year)
      rows = readLedger(log)
      w = live
      if (!Number.isInteger(id) || !w.towns[id]) id = 0
      $('#town').replaceChildren(...w.towns.map((t) => new Option(t.name, t.id)))
      story = 0
      bulletin()
      render()
    }
    $('#date').textContent = 'Year ' + w.year
    $('#date').className = ''
  } catch (err) {
    console.error(err)
    $('#date').textContent = w ? 'Y' + w.year + ' offline' : 'Offline'
    $('#date').className = 'offline'
  } finally {
    setTimeout(refresh, 60000)
  }
}
$('#world').hidden = small.matches
window.onresize = () => {
  for (const p of document.querySelectorAll('section')) p.removeAttribute('style')
  $('#world').hidden = small.matches
  size()
}
size()
refresh()
setInterval(() => {
  if (!document.hidden && !reduced.matches && view) {
    tick++
    draw()
  }
}, 150)

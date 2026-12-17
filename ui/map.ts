import type { Terrain, Town, World } from './engine.js'
import { customs, secondTradition } from './culture.js'
import { heights, moisture, noise, random } from './kernel.js'

type Point = [number, number]
type Position = { magnification: number; centerX: number; centerY: number }

const W = 792,
  H = 600,
  apron = 168
const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value))
function surface(w = W, h = H) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return c.getContext('2d')
}

// Compute distance from the coast on both sides. Trace water downhill along
// the least uphill path to sea. Bucket costs favor long valleys over ridges.
function watershed(height: Float32Array) {
  const n = W * H,
    rng = random(873)
  const distance = new Uint16Array(n).fill(65535)
  const flow = new Int32Array(n)
  const cost = new Uint32Array(n).fill(0xffffffff)
  const rain = new Uint32Array(n)
  const order = []
  const queues: number[][] = [[]]
  const offsets = [-W, 1, W, -1, W + 1, W - 1, -W + 1, -W - 1]
  const coast = []
  for (let i = W; i < n - W; i++) {
    if (height[i] <= 0 && offsets.some((d) => height[i + d] > 0)) {
      cost[i] = distance[i] = 0
      queues[0].push(i)
      coast.push(i)
    }
  }
  for (const i of coast)
    for (const d of offsets) {
      const j = i + d
      if (Math.abs((i % W) - (j % W)) > 1) continue
      if (distance[j] > distance[i] + 1) {
        distance[j] = distance[i] + 1
        coast.push(j)
      }
    }
  for (let k = 0; k < queues.length; k++) {
    if (!queues[k]) continue
    for (const i of queues[k]) {
      if (k !== cost[i]) continue
      order.push(i)
      for (let d = 0; d < 8; d++) {
        const j = i + offsets[d]
        if (height[j] <= 0) continue
        const c = k + (d < 4 ? 5 : 7) + Math.round(Math.max(0, height[i] - height[j]) * 850 + rng() * 9)
        if (cost[j] > c) {
          cost[j] = c
          flow[j] = i
          ;(queues[c] ??= []).push(j)
        }
      }
    }
  }
  for (let k = order.length - 1; k >= 0; k--) {
    const i = order[k]
    if (height[i] > 0) rain[flow[i]] += ++rain[i]
  }
  return { distance, rain }
}

function pine(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  n: number,
  rng: () => number,
  dry: boolean,
) {
  const tones = dry
    ? ['#665a38', '#948440', '#c8af50', '#efca63']
    : ['#224940', '#306444', '#61833e', '#a2ae4d']
  c.fillStyle = '#3a492b68'
  c.fillRect(x - 1, y, (n * 0.8) | 0, 1)
  c.fillStyle = '#533a2b'
  c.fillRect(x, y - 2, 1, 3)
  for (let i = 0; i < n; i++) {
    const r = Math.floor(i * 0.29 + rng() * 0.6 + (i % 3 === 0 ? 0.4 : 0))
    c.fillStyle = tones[0]
    c.fillRect(x - r, y + i - n, 2 * r + 1, 1)
    c.fillStyle = tones[1]
    c.fillRect(x - r, y + i - n, Math.ceil(1.6 * r), 1)
    c.fillStyle = tones[rng() > 0.25 ? 2 : 3]
    if (i < n - 2) c.fillRect(x - r, y + i - n, Math.max(1, r), 1)
  }
}

function mountain(c: CanvasRenderingContext2D, x: number, y: number, h: number, rng: () => number) {
  const skew = rng() * 0.5 - 0.25
  const ridge = rng() * 0.24 - 0.02
  const snow = h > 20 ? 0.2 + rng() * 0.24 : 0
  const tones = ['#534b45', '#70685c', '#8c816a', '#b3a280', '#d8c29b', '#f0dfbb']
  for (let i = 0; i <= h; i++) {
    const mid = (x + skew * (h - i)) | 0
    const left = Math.round(i * 0.79 + rng() * 1.6)
    const right = Math.round(i * 0.94 + rng() * 2)
    for (let j = -left; j <= right; j++) {
      const t = i / h,
        a = j / (i + 1)
      const rough = noise(a * 4, t * 4, x * y) * 0.65 + noise(a * 12, t * 7, x) * 0.43
      let shade = a < ridge + 0.17 * rough ? (rough > 0 ? 4 : 3) : rough > 0 ? 2 : 1
      if (rough > 0.42) shade++
      if (rough < -0.35) shade--
      if (t - 0.32 * rough < snow && snow > 0) shade = a < ridge ? 7 : 6
      if (j === -left || j === right) shade = 0
      if (t < 0.8 + Math.abs(a) * 0.18 + rng() * 0.15) {
        c.fillStyle = shade === 7 ? '#fff8df' : shade === 6 ? '#bac6bb' : tones[shade]
        c.fillRect(mid + j, y - h + i, 1, 1)
      }
    }
  }
}

function relief({ seed, sites }: Terrain) {
  const c = surface(W + apron * 2, H + apron * 2),
    rng = random(seed + 1)
  c.translate(apron, apron)
  const elevations = Float32Array.from(heights(seed, W, H))
  const { distance, rain } = watershed(elevations)
  const land = new Uint8Array(W * H).fill(255)
  const water = [
    '#185a9a',
    '#1b64a8',
    '#1e6eb6',
    '#2079bc',
    '#2287c4',
    '#2996cd',
    '#38acd7',
    '#5cc8e4',
    '#91deed',
    '#e5f7ed',
  ]
  const grass = [
    '#679c33',
    '#74a839',
    '#87b843',
    '#95bd4d',
    '#b1bf57',
    '#d5c578',
    '#e1c77c',
    '#dcb46a',
    '#cba064',
  ]
  const sea = (x: number, y: number, depth: number, grain: number) => {
    const ripple = noise(x / 16, y / 6, seed) + 0.28 * grain
    const d = depth * (1 + ripple * 0.17 + noise(x / 6, y / 6, seed + 71) * 0.08)
    const swell = noise(x / 70, y / 65, seed + 5) + ripple * 0.28
    const shade =
      d === 0
        ? 9
        : d < 2
          ? 8
          : d < 4
            ? 7
            : d < 7
              ? 6
              : d < 12
                ? 5
                : d < 19
                  ? 4
                  : clamp((3.7 - d / 34 + swell * 1.23) | 0, 0, 4)
    c.fillStyle = water[shade]
    c.fillRect(x, y, 1, 1)
    if (d > 3 && rng() < 0.007) waves.push([x, y, rng() * 7])
  }
  const trees: [number, number, number, boolean][] = []
  const waves: [number, number, number][] = []
  const peaks: Point[] = []
  for (let i = 0; i < W * H; i++) {
    const x = i % W,
      y = (i / W) | 0,
      h = elevations[i]
    const grain = rng() - 0.5
    const tuft = noise(x / 6, y / 6, seed + 71)
    if (h <= 0) {
      sea(x, y, distance[i], grain)
      continue
    }
    const hum = moisture(seed, x / W, y / H)
    const warpX = x + noise(x / 21, y / 21, seed + 12) * 10 + tuft * 3
    const warpY = y + noise(x / 19, y / 19, seed + 7) * 10 + noise(x / 6, y / 6, seed + 33) * 3
    let min = Infinity
    for (let j = 0; j < sites.length; j++) {
      const d = (sites[j].x * W - warpX) ** 2 + (sites[j].y * H - warpY) ** 2
      if (d < min) {
        min = d
        land[i] = j
      }
    }
    const hill = clamp((elevations[i + 2 * W + 2] - elevations[i - 2 * W - 2]) * 5, -1.3, 1.3)
    const shade = Math.round(
      3.1 - hum * 3.2 + hill + grain * 1.18 + tuft * 0.9 + noise(x / 16, y / 16, seed + 313),
    )
    c.fillStyle =
      distance[i] === 1
        ? elevations[i + W] <= 0
          ? '#615137'
          : '#fae09a'
        : distance[i] <= 3 + tuft
          ? '#ead08a'
          : grass[clamp(shade, 0, 8)]
    if (min < 1100 && min > 40 && distance[i] > 4 && h < 0.59) {
      const row = Math.floor((y + x * 0.35) / 5),
        u = x + Math.floor(y * 0.32)
      const v = noise(Math.floor((u + row * 3) / 9), row, seed)
      if (v > 0.035) {
        c.fillStyle = u % 3 === 0 ? (v > 0.44 ? '#d6a346' : '#8a933c') : v > 0.44 ? '#eac16b' : '#b8bf62'
      }
    }
    if (rain[i] > 310) c.fillStyle = rain[i] > 960 ? '#267083' : '#4396a1'
    c.fillRect(x, y, 1, 1)
    if (rain[i] > 740) {
      c.fillStyle = '#277997'
      c.fillRect(x - 1, y, 1, 1)
    }
    if (distance[i] < 5 || min < 135 || rain[i] > 100) continue
    const grove = noise(x / 17, y / 18, seed + 15) + hum * 0.69 + 0.24 * tuft
    if (h > 0.68 && rng() < 0.017 && peaks.every(([px, py]) => (px - x) ** 2 + (py - y) ** 2 > 125)) {
      const size = Math.round(9 + 33 * (h - 0.57) + rng() * 9)
      peaks.push([x, y])
      trees.push([x, y, size, false])
    } else if (rng() < (grove > 0.36 ? 0.072 : 0.0025)) {
      trees.push([x, y, 4 + Math.floor(5 * rng()), hum < -0.2])
    }
  }
  for (const [x, y, n, dry] of trees) {
    if (n > 9) mountain(c, x, y, n, rng)
    else pine(c, x, y, n, rng, dry)
  }
  // Let deep water continue past the chart on wide or portrait viewports.
  for (let y = -apron; y < H + apron; y++)
    for (let x = -apron; x < W + apron; x++) {
      if (x >= 0 && x < W && y >= 0 && y < H) continue
      const u = clamp(x, 0, W - 1),
        v = clamp(y, 0, H - 1)
      const d = distance[u + v * W] + Math.max(Math.abs(x - u), Math.abs(y - v))
      sea(x, y, d, rng() - 0.5)
    }
  const vessels: [number, number, number][] = []
  for (let k = 0; k < 600 && vessels.length < 9; k++) {
    const x = (rng() * W) | 0,
      y = (rng() * H) | 0
    if (land[x + y * W] !== 255 || distance[x + y * W] < 20) continue
    if (vessels.every(([a, b]) => (x - a) ** 2 + (y - b) ** 2 > 10200)) vessels.push([x, y, rng() * 6])
  }
  let bay: { x?: number; y?: number; name?: string; score: number } = { score: 0 }
  for (let y = H * 0.35; y < H * 0.65; y += 2)
    for (let x = Math.round(W * 0.35); x < W * 0.65; x += 2) {
      if (land[x + y * W] !== 255) continue
      const score = Math.min(
        distance[x + y * W],
        distance[x - 28 + (y + 14) * W],
        distance[x + 28 + (y - 14) * W],
      )
      if (score > bay.score) bay = { x, y, score }
    }
  bay.name = ['Sea of Glass', 'Sea of Mists', 'Sea of Sails', 'The Azure Sea', 'Sea of Stars'][
    Math.abs(seed) % 5
  ]
  return { base: c.canvas, land, waves, vessels, bay }
}

function borders(land: Uint8Array, colors: string[], towns: Town[]) {
  const c = surface()
  const img = c.createImageData(W, H)
  const rgba = img.data
  const shades = colors.map((color) => parseInt(color.slice(1), 16))
  const wash = towns.map((t, i) =>
    t.stress ? 0xad4a0d : t.ward ? 0x1080aa : t.plague ? 0x584054 : shades[i],
  )
  for (let i = 0; i < land.length; i++) {
    if (land[i] === 255) continue
    const color = shades[land[i]]
    const edge = [i - 1, i + 1, i - W, i + W].some((j) => land[j] !== 255 && shades[land[j]] !== color)
    const halo =
      edge ||
      [i - 2, i + 2, i - W * 2, i + W * 2].some((j) => land[j] !== 255 && shades[land[j]] !== color)
    const ink = edge ? color : wash[land[i]]
    rgba[i * 4] = halo && !edge ? 255 : ink >> 16
    rgba[i * 4 + 1] = halo && !edge ? 239 : (ink >> 8) & 255
    rgba[i * 4 + 2] = halo && !edge ? 185 : ink & 255
    rgba[i * 4 + 3] = edge ? 247 : halo ? 168 : ink === color ? 44 : 72
  }
  c.putImageData(img, 0, 0)
  return c.canvas
}

function village(town: Town, color: string) {
  const rng = random(town.id * 550091)
  const custom = town.culture?.custom
  const other = custom && secondTradition(town)
  const ink = '#302634'
  // Use a fixed scale across years, bounded for legibility and spacing.
  const width = clamp(8 + town.pop / 150, 17, 52)
  const large = width >= 40
  const medium = width >= 28 && !large
  const spread = large ? 15 : medium ? 9 : 5
  const peak = large ? 25 : medium ? 17 : 11
  // Each outer roof extends four pixels either side of its center.
  const c = surface(2 * spread + 9, peak + 3)
  c.translate(spread + 4, peak)
  const rect = (x: number, y: number, w: number, h: number, fill: string) => {
    c.fillStyle = fill
    c.fillRect(x, y, w, h)
  }
  const house = (x: number, y: number, width: number, height: number, roof: number) => {
    const style = other && x < 0 ? other : custom
    const tiles = style ? customs[style].colors[1] : color
    const w = width * 2 + 1
    rect(x - width - 1, y - height - 1, w + 2, height + 2, ink)
    rect(x - width, y - height, w, height, '#fce3ae')
    rect(x + 1, y - height, width, height, '#be9975')
    rect(x - 1, y - 3, 2, 3, '#573735')
    for (let i = 4; i < height - 1; i += 4) {
      rect(x - 1, y - i - 1, 1, 2, '#312636')
      rect(x + 1, y - i - 1, 1, 2, '#553738')
    }
    for (let i = 0; i <= roof; i++) {
      const r = Math.round((1 - i / roof) * (width + 1))
      rect(x - r - 1, y - height - i - 1, r * 2 + 3, 2, ink)
      rect(x - r, y - height - i, r * 2 + 1, 1, tiles)
      rect(x - r, y - height - i, 1, 1, '#ffe5ac')
      rect(x + 1, y - height - i, r, 1, '#2b182e66')
    }
  }
  rect(-spread - 3, -1, 2 * spread + 7, 3, '#2c301c77')
  rect(-spread, 2, 2 * spread + 1, 1, '#3b291754')
  if (large) {
    const style = town.origin % 3
    house(-8, -3, 3, style === 1 ? 15 : 11, style === 2 ? 7 : 5)
    house(7, -4, 3, style === 2 ? 14 : 10, style === 1 ? 4 : 7)
    house(0, -2, style === 0 ? 5 : 4, style === 0 ? 18 : 16, style === 0 ? 4 : 6)
    rect(-10, -8, 21, 9, ink)
    rect(-9, -7, 19, 7, '#d8b793')
    for (let x = -9; x < 10; x += 3) {
      rect(x, -9, 3, 3, ink)
      rect(x, -8, 2, 2, '#fff3cd')
    }
    rect(-2, -4, 5, 4, ink)
    rect(-1, -5, 3, 3, ink)
    house(-10, 0, 2, 8, 4)
    house(10, 0, 2, 8, 4)
  } else if (medium) {
    house(-5, -3, 3, 7, 5)
    house(5, -3, 3, 8, 4)
    house(0, -1, 4, 10, 5)
  } else {
    house(0, -2, 3, 5, 3)
  }
  for (const i of [-1, 1]) house(spread * i, 0, 2, 3 + Math.floor(rng() * 3), 3)
  return { image: c.canvas, width, marker: marker(town.capital, color) }
}

// Crowns and flags stay legible even on the smallest towns.
function marker(capital: boolean, color: string) {
  const c = surface(13, 10)
  const palette: Record<string, string> = {
    '#': '#302634',
    '*': '#ffe366',
    '+': '#df8c24',
    '=': color,
    '-': '#ffedc0',
  }
  const pixels = capital
    ? [
        '      #      ',
        '##   #*#   ##',
        '#*#  #*#  #*#',
        '#**##***##**#',
        ' #*********# ',
        ' #+++*#*+++# ',
        ' ########### ',
        ' #*********# ',
        ' ########### ',
      ]
    : [
        '*      ----',
        '#-    -====',
        '#=----====#',
        '#=========#',
        '#========#',
        '#========#',
        '#======##',
        '##====#',
        '# ####',
        '#',
      ]
  pixels.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      if (row[x] === ' ') continue
      c.fillStyle = palette[row[x]]
      c.fillRect(x, y, 1, 1)
    }
  })
  return c.canvas
}

const faithColors: Record<string, string> = {
  'The Pale Stag': '#ab873c',
  'Mother of Wells': '#1d7292',
  'The Salt Choir': '#525f99',
  'The Ember Sun': '#c04c23',
  'The Seven Lamps': '#633e97',
  'The Willow Veil': '#385231',
  'The Copper Moon': '#943c5a',
  Eira: '#268160',
  Vael: '#82252f',
  Ione: '#2f3d78',
}

export function faithColor(name: string) {
  let seed = 0
  for (const c of name) seed = (Math.imul(seed, 31) + c.charCodeAt(0)) | 0
  return (
    faithColors[name] ??
    ['#ac553d', '#35748c', '#883068', '#844b8b', '#aa7640', '#356564', '#a63858', '#608439'][
      Math.abs(seed) % 8
    ]
  )
}

function weather(ctx: CanvasRenderingContext2D, town: Town, x: number, y: number, t: number) {
  if (!town.ward && !town.stress && !town.plague) return
  ctx.save()
  ctx.translate(Math.round(x), Math.round(y))
  if (town.ward) {
    ctx.fillStyle = '#c5efffd9'
    for (let i = 0; i < 28; i++) {
      const offset = ((i * 13 + t * 24) % 41) | 0
      ctx.fillRect(((i * 37) % 51) - 20 - (offset >> 2), offset - 40, 1, 3)
    }
  } else {
    const dust = town.stress
    ctx.fillStyle = dust ? '#df8a2f88' : '#624b6677'
    for (let i = 0; i < 14; i++) {
      const shift = ((i * 17 + t * 7) % 37) | 0
      const dx = dust ? shift - 20 : ((i * 11) % 23) - 12 + Math.round(4 * Math.sin(t + i))
      const dy = dust ? ((i * 13) % 23) - 19 : -shift - 5
      ctx.fillRect(dx, dy, dust ? 7 : 4, dust ? 1 : 3)
    }
  }
  ctx.restore()
}

function route([a, b]: Point, sites: Terrain['sites']) {
  const x = sites[a].x * W,
    y = sites[a].y * H
  const dx = sites[b].x * W - x,
    dy = sites[b].y * H - y
  return (t: number): Point => [
    x + dx * t + dy * 0.36 * t * (1 - t),
    y + dy * t - dx * 0.36 * t * (1 - t),
  ]
}

export function realmLabel(town: Town, world: World) {
  return (town.capital ? 'Capital of ' : 'Realm of ') + world.realms[town.realm].name
}

export function mount(
  canvas: HTMLCanvasElement,
  terrain: Terrain,
  onSelect: (id: number) => void,
  onHover: (id: number | null, x: number, y: number) => void,
) {
  const ctx = canvas.getContext('2d')
  const { sites } = terrain
  const { base, land, waves, vessels, bay } = relief(terrain)
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  const abort = new AbortController()
  const pointer = new Map<number, Point>()
  let width: number, height: number, ratio: number, scale: number, left: number, top: number
  let magnification = 1,
    centerX = W / 2,
    centerY = H / 2
  let world: World,
    renderedYear: number,
    layer: string,
    selected: number,
    overlay: HTMLCanvasElement,
    hover: number = null,
    dragged = false,
    press: ReturnType<typeof gesture>,
    previous: ReturnType<typeof gesture>
  let sprites: ReturnType<typeof village>[] = [],
    routes: ReturnType<typeof route>[] = [],
    hits: { x: number; y: number; rx: number; above: number; below: number; i: number }[] = [],
    loop: number,
    stamp = 0

  function view() {
    if (!width || !height) return
    const fit = Math.min((width / W) * 1.035, (height / H) * (width < 600 ? 0.88 : 1.015))
    scale = fit * magnification
    centerX = clamp(
      centerX,
      Math.min(W / 2, (width / scale) * 0.34),
      Math.max(W / 2, W - (width / scale) * 0.34),
    )
    centerY = clamp(
      centerY,
      Math.min(H / 2, (height / scale) * 0.34),
      Math.max(H / 2, H - (height / scale) * 0.34),
    )
    left = width / 2 - centerX * scale
    top = height / 2 - centerY * scale + (width < 600 && magnification === 1 ? 9 : 0)
    draw(performance.now())
  }

  function draw(now: number) {
    if (!world || !width || !height) return
    const t = reduced ? 0 : now / 1000
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
    ctx.fillStyle = '#185a9a'
    ctx.fillRect(0, 0, width, height)
    ctx.save()
    ctx.translate(left, top)
    ctx.scale(scale, scale)
    ctx.imageSmoothingEnabled = false
    ctx.drawImage(base, -apron, -apron)
    if (overlay) ctx.drawImage(overlay, 0, 0)
    for (const [x, y, phase] of waves) {
      if (
        x * scale + left < 0 ||
        y * scale + top < 0 ||
        x * scale + left > width ||
        y * scale + top > height
      )
        continue
      const pulse = Math.sin(phase + t * 0.97 + y / 8)
      if (pulse < 0) continue
      ctx.globalAlpha = 0.4 * pulse
      ctx.fillStyle = '#d8ffff'
      ctx.fillRect(x + Math.round(Math.cos(phase + t)), y, 1 + Math.floor(3 * pulse), 1)
    }
    ctx.globalAlpha = 1
    for (const [x, y, phase] of vessels) {
      const bob = Math.round(Math.sin(t * 1.1 + phase) * 0.6)
      const drift = Math.round(Math.sin(t * 0.11 + phase) * 9)
      ctx.save()
      ctx.translate(x + drift, y + bob)
      ctx.fillStyle = '#c5d9ba80'
      ctx.fillRect(-8, 2, 13, 1)
      ctx.fillStyle = '#362533'
      ctx.fillRect(-5, -1, 10, 2)
      ctx.fillRect(-4, 1, 7, 1)
      ctx.fillRect(0, -10, 1, 10)
      ctx.fillStyle = '#db8e47'
      ctx.fillRect(1, -10, 3, 1)
      ctx.fillStyle = '#fff2c1'
      for (let i = 0; i < 6; i++) {
        const w = 1 + Math.round(3.5 * Math.sin(i * 0.43))
        ctx.fillRect(-w, -8 + i, w, 1)
        ctx.fillRect(1, -7 + i, 1 + Math.floor(i * 0.55), 1)
      }
      ctx.restore()
    }
    for (const town of world.towns) {
      const site = sites[town.id]
      weather(ctx, town, site.x * W, site.y * H, t)
    }
    if (layer !== 'terrain') {
      ctx.setLineDash([2.5, 3])
      for (const path of routes) {
        ctx.beginPath()
        for (let j = 0; j <= 16; j++) ctx.lineTo(...path(j / 16))
        ctx.strokeStyle = '#453122e0'
        ctx.lineWidth = 2
        ctx.stroke()
        ctx.lineWidth = 1
        ctx.strokeStyle = '#fff3be'
        ctx.stroke()
        const [x, y] = path((t * 0.033 + 0.4) % 1)
        ctx.fillStyle = '#51382c'
        ctx.fillRect(x - 2, y - 2, 4, 4)
        ctx.fillStyle = '#ffe4a3'
        ctx.fillRect(x - 1, y - 1, 2, 2)
      }
    }
    ctx.restore()
    const size = clamp(scale ** 0.55, 0.55, 2.8)
    const markerSize = Math.max(1, size)
    hits = []
    const labels = []
    if (bay.score > 22 && scale > 0.76) {
      ctx.save()
      ctx.translate(bay.x * scale + left, bay.y * scale + top)
      ctx.rotate(-0.46)
      ctx.font = 'bold ' + Math.round(clamp(12 * scale, 12, 22)) + 'px monospace'
      ctx.textAlign = 'center'
      ctx.letterSpacing = 1.5 * scale + 'px'
      ctx.fillStyle = '#c5e4d7'
      ctx.shadowBlur = 3
      ctx.shadowColor = '#002343'
      ctx.fillText(bay.name, 0, 0)
      ctx.restore()
    }
    ctx.lineJoin = 'round'
    ctx.textAlign = 'center'
    ctx.imageSmoothingEnabled = false
    for (const town of world.towns) {
      const i = town.id
      const x = sites[i].x * W * scale + left,
        y = sites[i].y * H * scale + top
      const major = town.capital
      const sprite = sprites[i]
      const span = size * sprite.width
      const roof = span * 0.64
      const above = roof + 10 * markerSize
      if (i === selected || i === hover) {
        ctx.strokeStyle = '#fff5bf'
        ctx.lineWidth = 2
        ctx.shadowColor = '#452f1b'
        ctx.shadowBlur = 4
        ctx.beginPath()
        ctx.arc(x, y - above * 0.4, Math.max(span, above) * 0.68 + Math.sin(t * 3), 0, Math.PI * 2)
        ctx.stroke()
        ctx.shadowBlur = 0
      }
      ctx.drawImage(sprite.image, x - span / 2, y - roof, span, roof + 3 * size)
      const mast = x - (major ? 6 : 0) * markerSize
      ctx.drawImage(sprite.marker, mast, y - above, 13 * markerSize, 10 * markerSize)
      hits.push({ i, x, y, rx: span / 2, above, below: 5 * size })
      if (i === selected || i === hover || major || scale > 1.65) labels.push({ town, x, y })
    }
    const subtitles = []
    const rightInset = (y: number) => (y > height - 155 ? 62 : 4)
    const overlaps = (id: number, x: number, rx: number, top: number, bottom: number) =>
      hits.some(
        (h) =>
          h.i !== id && Math.abs(h.x - x) < h.rx + rx && h.y + h.below > top && h.y - h.above < bottom,
      )
    labels.sort((a, b) => Number(b.town.capital) - Number(a.town.capital))
    for (const { town, x: anchor, y } of labels) {
      if (anchor < 0 || anchor > width || y < 0 || y > height) continue
      const major = town.capital
      const label = layer === 'faith' ? town.faith.replace(/^The /, '') : town.name
      const fontSize = clamp(size * (major ? 17 : 13), major ? 14 : 12, major ? 26 : 19)
      ctx.font = 'bold ' + Math.round(fontSize * 0.92) + 'px Arial'
      const text = major ? label.toUpperCase() : label
      const rx = ctx.measureText(text).width / 2 + 3
      const by = y + fontSize + 6 * size
      const x = clamp(anchor, rx + 4, width - rx - rightInset(by))
      if (by > height - 4 || Math.abs(x - anchor) > rx) continue
      if (town.id !== hover && town.id !== selected && overlaps(town.id, x, rx, by - fontSize, by + 4))
        continue
      ctx.fillStyle = '#131b26'
      ctx.fillRect(
        Math.round(x - rx) - 1,
        Math.round(by - fontSize) + 1,
        Math.ceil(rx * 2) + 2,
        Math.ceil(fontSize) + 4,
      )
      ctx.fillStyle = major ? '#f6efcb' : '#dae8ef'
      ctx.fillRect(
        Math.round(x - rx),
        Math.round(by - fontSize) + 2,
        Math.ceil(rx * 2),
        Math.ceil(fontSize) + 2,
      )
      ctx.fillStyle = '#11172a'
      ctx.fillText(text, x, by)
      hits.push({ i: town.id, x, y: by, rx, above: fontSize, below: 5 })
      if (major && layer === 'realms' && scale > 0.76) subtitles.push({ town, x, y: Math.round(by) + 4 })
    }
    const subtitleHeight = 17
    ctx.font = 'bold 12px Arial'
    for (const { town, x, y } of subtitles) {
      const text = realmLabel(town, world)
      const rx = Math.ceil(ctx.measureText(text).width / 2) + 4
      const bottom = y + subtitleHeight
      const underMenu = y < 68 && x - rx < 160
      const underHint = bottom > height - 44 && x - rx < 205
      if (
        bottom > height - 4 ||
        x - rx < 4 ||
        x + rx > width - rightInset(bottom) ||
        underMenu ||
        underHint ||
        overlaps(town.id, x, rx, y, bottom)
      )
        continue
      ctx.fillStyle = '#131b26'
      ctx.fillRect(Math.round(x) - rx, y, rx * 2, subtitleHeight)
      ctx.fillStyle = '#fff5bf'
      ctx.fillText(text, x, y + 13)
      hits.push({ i: town.id, x, y, rx, above: 0, below: subtitleHeight })
    }
  }
  function animate(now: number) {
    if (now - stamp > 80) {
      stamp = now
      draw(now)
    }
    loop = requestAnimationFrame(animate)
  }
  function resize() {
    width = canvas.clientWidth
    height = canvas.clientHeight
    ratio = Math.min(devicePixelRatio, 2)
    canvas.width = Math.round(width * ratio)
    canvas.height = Math.round(height * ratio)
    view()
  }
  const observer = new ResizeObserver(resize)
  observer.observe(canvas)
  if (!reduced) loop = requestAnimationFrame(animate)
  document.fonts.ready.then(resize)
  canvas.style.touchAction = 'none'

  function zoom(factor: number, x = width / 2, y = height / 2) {
    if (!scale) return
    const initial = magnification
    magnification = clamp(magnification * factor, 1, 5)
    centerX += ((x - width / 2) / scale) * (1 - initial / magnification)
    centerY += ((y - height / 2) / scale) * (1 - initial / magnification)
    if (magnification === 1) {
      centerX = W / 2
      centerY = H / 2
    }
    view()
  }
  function target(x: number, y: number) {
    for (const h of hits) {
      if (Math.abs(x - h.x) <= h.rx + 3 && y >= h.y - h.above - 2 && y <= h.y + h.below + 3) return h.i
    }
    const a = Math.floor((x - left) / scale),
      b = Math.floor((y - top) / scale)
    if (a < 0 || a >= W || b < 0 || b >= H) return null
    const id = land[b * W + a]
    return id === 255 ? null : id
  }
  const listen = <K extends keyof HTMLElementEventMap>(
    name: K,
    handler: (e: HTMLElementEventMap[K]) => void,
  ) => canvas.addEventListener(name, handler, { passive: false, signal: abort.signal })
  listen('wheel', (e) => {
    e.preventDefault()
    zoom(Math.exp(clamp(-e.deltaY * 0.002, -0.5, 0.5)), e.offsetX, e.offsetY)
  })
  function gesture() {
    const [a, b = a] = pointer.values()
    return { x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, d: Math.hypot(a[0] - b[0], a[1] - b[1]) }
  }
  function clearHover(e: PointerEvent) {
    hover = null
    onHover(null, e.clientX, e.clientY)
    canvas.style.cursor = 'grab'
    draw(performance.now())
  }
  listen('pointerleave', clearHover)
  listen('pointerdown', (e) => {
    clearHover(e)
    canvas.setPointerCapture(e.pointerId)
    pointer.set(e.pointerId, [e.offsetX, e.offsetY])
    dragged = pointer.size > 1
    press = previous = gesture()
    canvas.style.cursor = 'grabbing'
  })
  listen('pointermove', (e) => {
    if (!pointer.has(e.pointerId)) {
      const id = target(e.offsetX, e.offsetY)
      if (id !== hover) {
        hover = id
        draw(performance.now())
      }
      canvas.style.cursor = id === null ? 'grab' : 'pointer'
      onHover(id, e.clientX, e.clientY)
      return
    }
    pointer.set(e.pointerId, [e.offsetX, e.offsetY])
    const g = gesture()
    if (Math.hypot(press.x - g.x, press.y - g.y) > 4) dragged = true
    if (dragged) {
      centerX -= (g.x - previous.x) / scale
      centerY -= (g.y - previous.y) / scale
      if (g.d && previous.d) zoom(g.d / previous.d, g.x, g.y)
      else view()
      previous = g
    }
  })
  function release(e: PointerEvent) {
    if (!pointer.delete(e.pointerId)) return
    if (pointer.size) {
      previous = gesture()
      return
    }
    canvas.style.cursor = 'grab'
    const id = target(e.offsetX, e.offsetY)
    if (e.type === 'pointerup' && !dragged && id !== null) onSelect(id)
  }
  listen('pointerup', release)
  listen('pointercancel', release)
  resize()
  return {
    update(w: World, mode: string, site: number | null) {
      if (world !== w || renderedYear !== w.year || layer !== mode) {
        renderedYear = w.year
        world = w
        layer = mode
        const colors = w.towns.map((t) =>
          mode === 'faith' ? faithColor(t.faith) : w.realms[t.realm].color,
        )
        overlay = mode === 'terrain' ? null : borders(land, colors, w.towns)
        sprites = w.towns.map((t) => village(t, colors[t.id]))
        routes = w.routes.map((r) => route(r, sites))
      }
      selected = site
      draw(performance.now())
    },
    zoom,
    position() {
      return { magnification, centerX, centerY }
    },
    restore(position: Position) {
      ;({ magnification, centerX, centerY } = position)
      view()
      draw(performance.now())
    },
    reset() {
      zoom(1 / magnification)
    },
    focus(i: number) {
      if (!sites[i]) return
      magnification = Math.max(magnification, 2)
      centerX = sites[i].x * W
      centerY = sites[i].y * H
      view()
    },
    destroy() {
      observer.disconnect()
      abort.abort()
      cancelAnimationFrame(loop)
    },
  }
}

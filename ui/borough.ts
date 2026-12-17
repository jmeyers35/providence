import type { Realm, Town } from './engine.js'
import { customs, secondTradition } from './culture.js'
import { random, noise } from './kernel.js'

// One tile is 40×20 pixels. These streets illustrate a town's census.
export function district(t: Town, realm: Realm, seed: number) {
  const layer = document.createElement('canvas')
  layer.width = 1320
  layer.height = 860
  const ctx = layer.getContext('2d')
  const dark = '#292b31',
    stone = '#65594e',
    blue = '#2e4a74',
    light = '#fff5cc'
  const moving: ['water' | 'mill' | 'flag' | 'smoke', number, number][] = []
  let rng = random(seed),
    x: number,
    y: number
  const int = (n: number) => Math.floor(rng() * n)
  function rect(i: number, j: number, w: number, h: number, c: string) {
    ctx.fillStyle = c
    ctx.fillRect(x + Math.round(i), y + Math.round(j), w, h)
  }
  function line(a: number, b: number, c: number, d: number, col: string) {
    const n = Math.max(Math.abs(c - a), Math.abs(d - b), 1)
    for (let k = 0; k <= n; k++) rect(a + ((c - a) * k) / n, b + ((d - b) * k) / n, 1, 1, col)
  }
  function poly(col: string, ...p: number[]) {
    const ys = p.filter((_, i) => i % 2)
    for (let v = Math.min(...ys); v < Math.max(...ys); v++) {
      let hits = []
      for (let k = 0; k < p.length; k += 2) {
        let l = (k + 2) % p.length
        const a = p[k + 1],
          b = p[l + 1]
        if (v >= a != v >= b) hits.push(p[k] + ((p[l] - p[k]) * (v - a)) / (b - a))
      }
      const left = Math.round(Math.min(...hits))
      rect(left, v, Math.round(Math.max(...hits)) - left + 1, 1, col)
    }
  }
  const diamond = (c: string, r = 20) => poly(c, -r, 0, 0, -r / 2, r, 0, 0, r / 2)
  function scatter(n: number, colors: string[], width = 19) {
    for (let k = 0; k < n; k++) {
      const i = int(width * 2) - width
      rect(i, (rng() - 0.5) * (width - Math.abs(i)), 1 + int(3), 1, colors[int(colors.length)])
    }
  }
  function shadow(a: number, b: number, r: number) {
    poly('#263d31a0', a - r, b, a, b - r / 2, a + r + 5, b - 2, a + 4, b + r / 2)
  }
  function tree(i: number, j: number) {
    const h = 8 + int(11)
    shadow(i + 2, j, 6)
    rect(i - 1, j - 6, 2, 7, stone)
    const g = int(3)
    const palettes = [
      ['#143f35', '#217044', '#4f9b40', '#95bb42'],
      ['#133b32', '#255636', '#47883b', '#6aab45'],
      ['#344629', '#50762c', '#78a731', '#bdd145'],
    ]
    const [d, m, b, l] = palettes[g]
    for (let k = 0; k < 3; k++) {
      let r = 5 - k,
        end = j - 2 - k * 4,
        top = j - h - k
      poly(d, i - r, end - 1, i, top, i + r, end - 1, i + 1, end + 2)
      poly(m, i - r, end - 1, i, top, i + 2, end - 3, i, end + 1)
      line(i - r, end - 2, i, top, b)
      rect(i - r + 1, end - 3, 2, 2, l)
    }
  }
  function box(i: number, j: number, r: number, h: number, bright: string, shade: string) {
    poly(
      dark,
      i - r - 1,
      j - h,
      i,
      j - h - r / 2 - 1,
      i + r + 1,
      j - h,
      i + r + 1,
      j + 1,
      i,
      j + r / 2 + 2,
      i - r - 1,
      j + 1,
    )
    poly(bright, i - r, j - h, i, j - h + r / 2, i, j + r / 2, i - r, j)
    poly(shade, i, j - h + r / 2, i + r, j - h, i + r, j, i, j + r / 2)
    poly(light, i - r, j - h, i, j - h - r / 2, i + r, j - h, i, j - h + r / 2)
    for (let v = 0; v < h - 2; v += 3) {
      const d = int(r - 2) + 1
      rect(i - d, j + Math.floor((r - d) / 2) - v - 1, 2, 1, '#75593a69')
      rect(i + d, j + Math.floor((r - d) / 2) - v - 1, 2, 1, '#3b313755')
    }
  }
  function roof(i: number, j: number, r: number, h: number, colors: string[]) {
    const [sun, mid, shade] = colors
    poly(dark, i - r - 1, j, i, j - h - 1, i + r + 1, j, i, j + r / 2 + 2)
    poly(mid, i - r, j, i, j - h, i, j + r / 2)
    poly(shade, i, j + r / 2, i, j - h, i + r, j)
    line(i - r, j, i, j - h, sun)
    line(i, j - h, i, j + r / 2 - 1, sun)
    for (let k = 0; k < h / 3; k++) {
      const d = int(r - 1)
      rect(i - d, j + Math.floor(r / 2 - ((h + r / 2) * d) / r) - int(4), 2, 1, sun)
    }
  }
  const red = ['#ffc667', '#cb5633', '#803337'],
    slate = ['#b9d8ed', '#6182ab', '#31446c'],
    hay = ['#ffe47b', '#dc982d', '#975325']
  const custom = t.culture?.custom
  const other = custom && secondTradition(t)
  function house(i: number, j: number, r = 8, top = red) {
    const style = other && r === 6 ? other : custom
    const timber = style && t.market.specialty === 'Timber'
    const h = 6 + int(6)
    shadow(i + 3, j, r + 2)
    box(i, j, r, h, timber ? '#d09e5e' : '#f5db9e', timber ? '#875234' : '#b38a63')
    if (timber) {
      for (const k of [-1, 1]) rect(i + k * (r - 1), j - h, 2, h, '#583a2f')
    }
    rect(i, j - h + 2, 1, h + r / 2 - 2, '#67422c')
    rect(i - r + 2, j - 4, 3, 6, '#583a2f')
    rect(i + r - 4, j - 4, 2, 3, dark)
    rect(i - 3, j - 3, 2, 2, blue)
    if (style) {
      const palette = customs[style].colors
      const [sun, mid, shade] = palette
      const base = j - h
      if (t.tech >= 3) {
        rect(i + r - 5, j - 5, 4, 1, light)
        rect(i + r - 4, j - 4, 1, 2, '#ffc14d')
      }
      switch (style) {
        case 'invasion':
          box(i, base + 2, r + 1, 4, mid, shade)
          for (let k = -r; k <= r; k += 4) {
            const y = base - 5 + (r - Math.abs(k)) / 2
            rect(i + k - 1, y, 3, 4, dark)
            rect(i + k - 1, y, 2, 3, sun)
          }
          return
        case 'revolt':
          for (let tier = 0; tier < 3; tier++) box(i, base - tier * 3, r + 1 - tier * 2, 3, mid, shade)
          return
        case 'abandonment':
          roof(i, base, r + 1, 2 * r, palette)
          rect(i - 1, base - 2 * r - 2, 3, 3, '#ffdb65')
          return
        case 'trade':
          roof(i, base, r + 3, r - 1, palette)
          for (let k = -r - 2; k <= r + 2; k++)
            rect(i + k, base + (r + 2 - Math.abs(k)) / 2, 1, 3, Math.abs(k) % 4 < 2 ? light : mid)
          return
        case 'isolation':
          roof(i, base, r + 3, r - 1, palette)
          roof(i, base - 4, r - 1, r, palette)
          return
        case 'scarcity':
          top = palette
      }
    }
    roof(i, j - h, r + 2, r + 1, top)
    if (int(3)) {
      rect(i + 3, j - h - r, 3, 5, dark)
      rect(i + 3, j - h - r, 2, 4, '#c98a5a')
      rect(i + 2, j - h - r, 4, 1, stone)
      if (!int(4)) moving.push(['smoke', x + i + 4, y + j - h - r])
    }
  }
  function tower(i: number, j: number, r: number, h: number, cap = true) {
    shadow(i + 2, j, r + 4)
    box(i, j, r, h, '#e9dbc2', '#9b918a')
    for (let k = 8; k < h - 2; k += 9) {
      rect(i - 4, j - k + 2, 2, 4, dark)
      rect(i + 3, j - k + 2, 2, 4, dark)
    }
    box(i, j - h + 2, r + 2, 5, '#fff0d4', '#afa59e')
    if (cap) roof(i, j - h - 3, r + 4, 2 * r + 4, slate)
    else
      for (let a = -r; a <= r; a += 3)
        rect(i + a, j - h + Math.floor((r - Math.abs(a)) / 2) - 6, 2, 4, a < 0 ? light : '#cec5ad')
  }
  function flag(i: number, j: number, h: number) {
    rect(i, j - h, 1, h, dark)
    rect(i - 1, j - h - 1, 3, 2, '#ffdc35')
    moving.push(['flag', x + i + 1, y + j - h + 2])
  }
  function keep() {
    shadow(5, 3, 34)
    tower(0, -9, 10, 39)
    flag(0, -74, 14)
    tower(-19, 0, 6, 25, false)
    tower(19, 0, 6, 25, false)
    box(0, 0, 18, 17, '#d7c9b2', '#9e9285')
    roof(0, -17, 18, 17, slate)
    tower(-11, 7, 6, 23)
    tower(11, 7, 6, 23)
    tower(0, 13, 6, 13, false)
    rect(-2, 10, 5, 7, dark)
    rect(-1, 9, 3, 2, dark)
    rect(-1, 12, 3, 5, '#774231')
    if (custom) {
      const style = customs[custom]
      rect(-5, -16, 11, 11, dark)
      rect(-4, -15, 9, 9, style.colors[2])
      style.glyph.forEach((row, v) => {
        for (let u = 0; u < row.length; u++)
          if (row[u] === '#') rect(u - 3, v - 14, 1, 1, style.colors[0])
      })
    }
  }
  function mill() {
    box(0, 0, 8, 19, '#fcf2d9', '#bbad99')
    roof(0, -19, 10, 10, red)
    rect(-5, -3, 3, 6, stone)
    moving.push(['mill', x - 3, y - 16])
  }
  function path(i: number, j: number, bridge: boolean) {
    const a = i === 2 || (i === -3 && j >= -2 && j <= 3),
      b = j === -2 || (j === 3 && i >= -3 && i <= 2)
    for (const s of [...(a ? [1] : []), ...(b ? [-1] : [])]) {
      for (let u = -6; u <= 6; u++)
        line(
          -10,
          5 * s + u,
          10,
          -5 * s + u,
          Math.abs(u) === 6 ? '#806139' : bridge ? '#9d6746' : '#d7bd81',
        )
      for (let k = -10; k < 11; k += bridge ? 3 : 5) {
        if (bridge) {
          line(k - 4, (-k * s) / 2 - 3, k + 4, (-k * s) / 2 + 3, '#edbf7d')
          for (const r of [-5, 5]) rect(k, (-k * s) / 2 + r - 3, 2, 4, '#62452f')
        } else rect(k, (-k * s) / 2 + int(5) - 3, 3, 1, '#b49966')
      }
    }
  }
  function field() {
    diamond('#97692f')
    const crop = int(4)
    for (let k = -17; k <= 0; k += 3) {
      const m = k + 17
      line(k, k / 2 + 8, m, m / 2 - 8, crop ? '#f0c444' : '#52962b')
      line(k, k / 2 + 7, m, m / 2 - 9, crop ? '#ffe587' : '#a8ce38')
    }
    scatter(18, crop ? ['#ffe178', '#d69222'] : ['#96c641', '#48752a'], 16)
  }
  const tiles = []
  const size = Math.max(3, Math.min(6, Math.round(t.pop / 950)))
  for (let z = -46; z <= 46; z++)
    for (let i = -42; i <= 42; i++) {
      const j = z - i,
        u = (i - j) * 20,
        v = z * 10
      if (Math.abs(u) > 682) continue
      x = 660 + u
      y = 430 + v
      const key = seed + t.id * 851
      rng = random(key * 34101 + i * 719314 + j * 4293)
      const dist = Math.hypot(i, j)
      const shore =
        Math.abs(
          u + 172 + Math.sin(v / 59 + (t.id % 7) * 0.8) * 62 - v * 0.18 + noise(i / 5, j / 5, key) * 26,
        ) - 55
      const water = shore < 0
      const wild = noise(i / 4, j / 4, key + 129)
      const road =
        i === 2 || j === -2 || (i === -3 && j >= -2 && j <= 3) || (j === 3 && i >= -3 && i <= 2)
      let type = 'grass'
      if (water) {
        diamond(shore < -33 ? '#2071b8' : shore < -16 ? '#208cca' : '#33aed3')
        scatter(12, ['#2185c1', '#51bbdf', '#1463af'])
        if (!road && rng() < 0.65) moving.push(['water', x, y])
        if (!road && shore < -30 && rng() < 0.058) type = 'boat'
      } else if (shore < 14) {
        diamond('#e2c680')
        scatter(28, ['#eedd9d', '#b7ac67', '#fbdd81'])
      } else {
        diamond(wild < -0.28 ? '#88b841' : wild > 0.27 ? '#70a736' : '#7fb33e')
        scatter(38, ['#95c450', '#64982e', '#a7c749', '#679f35'])
        if (!road) {
          if (!i && !j) type = 'keep'
          else if ((i === -1 && j === -1) || (i === 1 && j === 1)) type = 'square'
          else if (i === -4 && j === 0) type = 'temple'
          else if ((i === 4 && j === 0) || (i === -1 && j === -6)) type = 'mill'
          else if (dist <= size + 1 && rng() < 0.97 - dist * 0.067) type = 'home'
          else if (dist >= size && dist < 11 && wild < 0.03) type = 'field'
          else if (wild > -0.11 && dist > 2) type = 'trees'
        }
      }
      if (type === 'field') field()
      if (type === 'square' || type === 'keep') {
        diamond('#bcb39c')
        scatter(23, ['#d9c8a3', '#a29980'])
      }
      if (road) path(i, j, water)
      tiles.push({ x, y, type, seed: key * 837 + i * 30393 + j * 147, dist })
    }
  for (const tile of tiles) {
    x = tile.x
    y = tile.y
    rng = random(tile.seed)
    switch (tile.type) {
      case 'keep':
        keep()
        break
      case 'mill':
        mill()
        break
      case 'trees':
        for (let k = 0; k < 4; k++) tree(int(22) - 11, k * 3 - 5)
        break
      case 'home':
        house(-7, 0, 8, [red, slate, red, hay][int(4)])
        if (tile.dist < 4 || int(2)) house(6, 3, 6, int(3) ? red : hay)
        else tree(7, 2)
        break
      case 'temple':
        house(3, 0, 12, slate)
        tower(-6, 1, 6, 31)
        flag(-6, -46, 8)
        break
      case 'square':
        for (let k = -1; k <= 1; k++) {
          box(8 * k, 2 * k, 4, 4, stone, dark)
          for (let l = -4; l <= 4; l++) rect(k * 8 + l, k * 2 - 6, 1, 5, l % 2 ? light : '#de5532')
        }
        break
      case 'boat':
        poly('#643324', -8, 0, 9, -2, 5, 3, -4, 4)
        rect(0, -16, 1, 17, stone)
        poly(light, 1, -15, 1, -2, 7, -4)
        poly('#ffeab8', -1, -11, -1, -2, -6, -2)
        break
    }
  }
  return { layer, moving, flag: realm.color }
}

type District = ReturnType<typeof district>
export function animate(ctx: CanvasRenderingContext2D, district: District, tick: number) {
  for (const [kind, x, y] of district.moving) {
    const p = tick + x + y
    const dot = (u: number, v: number, w: number, h: number, c: string) => {
      ctx.fillStyle = c
      ctx.fillRect(x + Math.round(u), y + Math.round(v), w, h)
    }
    if (kind === 'water') dot(5 * Math.sin(p * 0.25), 0, 3 + Math.round(2 * Math.sin(p)), 1, '#a6ecff')
    if (kind === 'flag')
      for (let i = 0; i < 12; i++) {
        let v = Math.sin(i * 0.48 + tick * 0.7)
        dot(i, v, 1, 6, '#342829')
        dot(i, v, 1, 5, district.flag)
        dot(i, v, 1, 1, '#ffdf74')
      }
    if (kind === 'smoke')
      for (let i = 0; i < 3; i++) {
        const h = (tick + 5 * i) % 15
        dot(h * 0.45, -h, 2, 2, '#f2f1dcac')
      }
    if (kind === 'mill') {
      for (let i = 0; i < 4; i++) {
        const a = tick * 0.07 + (i * Math.PI) / 2
        for (let k = 1; k < 16; k++) {
          dot(Math.sin(a) * k - 1, Math.cos(a) * k - 1, 3, 3, '#62452c')
          if (k > 4) dot(Math.sin(a) * k, Math.cos(a) * k, 2, 2, '#fffada')
        }
      }
      dot(-1, -1, 3, 3, '#321d22')
    }
  }
}

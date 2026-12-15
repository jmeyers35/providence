export function random(seed) {
  let state = seed | 0
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) | 0
    return (state >>> 0) / 4294967296
  }
}

function hash(x, y, seed) {
  let v = Math.imul(x, 3266489917) ^ Math.imul(y, 668265263) ^ seed
  v = Math.imul(v ^ (v >>> 16), 0x7feb352d)
  v = Math.imul(v ^ (v >>> 15), 0x846ca68b)
  return (v ^ (v >>> 16)) / 2147483648
}

export function noise(x, y, seed) {
  const i = Math.floor(x),
    j = Math.floor(y)
  x -= i
  y -= j
  x *= x * (3 - 2 * x)
  y *= y * (3 - 2 * y)
  return (
    (hash(i, j, seed) * (1 - x) + hash(i + 1, j, seed) * x) * (1 - y) +
    (hash(i, j + 1, seed) * (1 - x) + hash(i + 1, j + 1, seed) * x) * y
  )
}

export function geography(seed) {
  const rng = random(seed ^ 209013)
  const plates = []
  for (let i = 0; i < 7; i++) {
    const angle = ((i + rng() * 0.4) * Math.PI * 2) / 7
    plates.push([
      0.5 + Math.cos(angle) * (0.22 + rng() * 0.085),
      0.5 + Math.sin(angle) * (0.24 + rng() * 0.095),
      0.122 + rng() * 0.086,
      0.147 + rng() * 0.082,
    ])
  }
  return (x, y) => {
    const u = x * 1.32
    const dx = noise(u * 7, y * 7, seed + 2) * 0.068 + noise(u * 28, y * 28, seed + 5) * 0.021
    const dy = noise(u * 7, y * 7, seed + 3) * 0.089 + noise(u * 24, y * 24, seed + 6) * 0.023
    let dist = 16
    for (const p of plates)
      dist = Math.min(dist, ((x + dx - p[0]) / p[2]) ** 2 + ((y + dy - p[1]) / p[3]) ** 2)
    const rim = 18 * Math.min(x, y, 1 - x, 1 - y) - 0.2
    return Math.min(
      rim,
      1 -
        Math.sqrt(dist) +
        noise(u * 11, y * 11, seed) * 0.32 +
        noise(u * 30, y * 30, seed) * 0.139 +
        noise(u * 73, y * 73, seed) * 0.071 +
        noise(u * 181, y * 181, seed) * 0.052,
    )
  }
}

export function moisture(seed, x, y) {
  return noise(x * 5, y * 5, seed + 831) + noise(x * 16, y * 13, seed + 44) * 0.4 - (y - 0.5) * 0.48
}

export function generate(seed) {
  const elevation = geography(seed)
  const rng = random(seed)
  const candidates = []
  for (let i = 0; i < 700 || candidates.length < 48; i++) {
    const x = 0.07 + rng() * 0.86,
      y = 0.105 + rng() * 0.79
    const h = elevation(x, y)
    if (h < 0.11 || h > 0.79) continue
    const quality = Math.max(0.7, Math.min(1.3, 1.15 + moisture(seed, x, y) * 0.24 - h * 0.33))
    candidates.push({ x, y, quality, distance: 2 })
  }
  const sites = []
  while (sites.length < 24) {
    let best = null,
      score = -1
    for (const c of candidates) {
      const merit = c.distance * (1 + 0.1 * c.quality)
      if (merit > score) {
        best = c
        score = merit
      }
    }
    const { x, y, quality } = best
    sites.push({ x, y, quality })
    for (const c of candidates) c.distance = Math.min(c.distance, ((x - c.x) * 1.32) ** 2 + (y - c.y) ** 2)
  }
  return { seed, sites }
}

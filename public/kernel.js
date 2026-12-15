const encoder = new TextEncoder()
const decoder = new TextDecoder()
let api

export function install(module) {
  const instance = new WebAssembly.Instance(module, {
    math: { pow: Math.pow, sin: Math.sin, cos: Math.cos },
  })
  if (instance.exports.abi_version?.() !== 2)
    throw Error('Incompatible world.wasm. Rebuild with npm run wasm.')
  api = instance.exports
}

export function memoryBytes() {
  return api.memory.buffer.byteLength
}

export function run(request) {
  const bytes = encoder.encode(JSON.stringify(request))
  const input = api.allocate(bytes.length)
  new Uint8Array(api.memory.buffer, input, bytes.length).set(bytes)
  const result = api.run(input, bytes.length)
  if (!result) throw new TypeError('Invalid world request or malformed Unicode')
  const start = Number(result & 0xffffffffn)
  const length = Number(result >> 32n)
  try {
    return JSON.parse(decoder.decode(new Uint8Array(api.memory.buffer, start, length)))
  } finally {
    api.release(start, length)
  }
}

export const noise = (x, y, seed) => api.noise(x, y, seed)
export const moisture = (seed, x, y) => api.moisture(seed, x, y)
export function random(seed) {
  return () => {
    seed = api.next_seed(seed) >>> 0
    return seed / 4294967296
  }
}
export function heights(seed, width, height) {
  const start = api.heights(seed, width, height)
  const length = width * height * 8
  try {
    return new Float64Array(api.memory.buffer.slice(start, start + length))
  } finally {
    api.release(start, length)
  }
}

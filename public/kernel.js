const encoder = new TextEncoder()
const decoder = new TextDecoder()
let api
let resident

export function install(module) {
  const instance = new WebAssembly.Instance(module, {
    math: { pow: Math.pow, sin: Math.sin, cos: Math.cos },
  })
  if (instance.exports.abi_version?.() !== 3)
    throw Error('Incompatible world.wasm. Rebuild with npm run wasm.')
  resident = undefined
  api = instance.exports
}

export function memoryBytes() {
  return api.memory.buffer.byteLength
}

function send(operation, text) {
  const bytes = encoder.encode(text)
  const input = api.allocate(bytes.length)
  new Uint8Array(api.memory.buffer, input, bytes.length).set(bytes)
  return operation(input, bytes.length)
}

function receive(result) {
  if (!result) throw new TypeError('Invalid world request or malformed Unicode')
  const start = Number(result & 0xffffffffn)
  const length = Number(result >> 32n)
  try {
    return decoder.decode(new Uint8Array(api.memory.buffer, start, length))
  } finally {
    api.release(start, length)
  }
}

export function run(request) {
  return JSON.parse(receive(send(api.run, JSON.stringify(request))))
}

export function simulate(request) {
  return JSON.parse(receive(send(api.simulate, JSON.stringify(request))))
}

export function replayState(state, tape) {
  return receive(send(api.simulate, `{"op":"replay","w":${state},"tape":${JSON.stringify(tape)}}`))
}

function restore(state) {
  if (state === resident) return
  if (!send(api.restore, state)) throw new TypeError('Invalid archived world')
  resident = state
}

export function proposal(state) {
  restore(state)
  return JSON.parse(receive(api.proposal()))
}

export function tick(state, count, decisions, spacing) {
  restore(state)
  resident = undefined
  const rows = JSON.parse(receive(send(api.tick, JSON.stringify({ count, decisions, spacing }))))
  resident = receive(api.save())
  return { rows, state: resident }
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

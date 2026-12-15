import { install } from './kernel.js'

const response = await fetch(new URL('./world.wasm', import.meta.url))
if (!response.ok) throw Error('Cannot load world.wasm')
install(await WebAssembly.compile(await response.arrayBuffer()))

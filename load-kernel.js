import { readFileSync } from 'node:fs'
import { install } from './public/kernel.js'
export const wasm = new WebAssembly.Module(readFileSync(new URL('./public/world.wasm', import.meta.url)))
install(wasm)

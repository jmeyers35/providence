import { DurableObject } from 'cloudflare:workers'
import genesis from './artifacts/genesis.json'
import { Archive } from './archive.js'
import { inkling } from './inference.js'
import { openrouter } from './openrouter.js'

import wasm from './public/world.wasm'
import { install } from './public/kernel.js'
install(wasm)

const activeWorld = (env) => env.PROV_WORLD || 'providence'

export class World extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env)
    // An alarm from a retired timeline must leave its database and clock alone.
    if (!ctx.id.equals(env.WORLD.idFromName(activeWorld(env)))) return
    const storage = ctx.storage
    storage.sql.exec(
      'CREATE TABLE IF NOT EXISTS inference (id INTEGER PRIMARY KEY, calls INTEGER, input INTEGER, output INTEGER)',
    )
    const report = (input, output) =>
      storage.sql.exec(
        'INSERT INTO inference VALUES (1,1,?,?) ON CONFLICT(id) DO UPDATE SET calls=calls+1,input=input+excluded.input,output=output+excluded.output',
        input,
        output,
      )
    const key = env.OPENROUTER_API_KEY?.trim()
    const model =
      env.PROV_LLM === 'openrouter' && key
        ? openrouter(key, fetch, env.PROV_LORE_MODEL, report)
        : inkling(env, fetch, report)
    this.archive = new Archive(
      {
        genesis,
        log: (event) => console.log({ message: 'Providence', ...event }),
        editor: env.PROV_HISTORIAN === '1' ? model : null,
        sql: (query, ...params) => [...storage.sql.exec(query, ...params)],
        atomic: (fn) => storage.transactionSync(fn),
      },
      Number(env.YEAR_MS || 300000),
      model,
    )
  }

  async fetch(request) {
    if (!this.archive) return new Response(null, { status: 410 })
    const storage = this.ctx.storage
    if ((await storage.getAlarm()) === null) await storage.setAlarm(this.archive.due())
    const response = this.archive.read(request)
    response.headers.set('X-Providence-Engine', 'rust-wasm')
    if (new URL(request.url).pathname === '/api/world') {
      const [stats] = storage.sql.exec('SELECT calls,input,output FROM inference')
      if (stats) response.headers.set('X-Providence-Tokens', JSON.stringify(stats))
    }
    return response
  }

  async alarm() {
    if (!this.archive) return
    const storage = this.ctx.storage
    // A fresh alarm survives a crash or a model timeout.
    await storage.setAlarm(Date.now() + 90000)
    let due
    try {
      due = await this.archive.advance(Date.now(), 8)
    } catch (error) {
      console.error({ message: 'Providence', job: 'clock', outcome: 'failed' })
      throw error
    }
    await storage.setAlarm(Math.max(Date.now() + 100, due))
  }
}

export default {
  fetch(request, env) {
    const path = new URL(request.url).pathname
    if (
      path !== '/api/world' &&
      path !== '/api/status' &&
      path !== '/api/events' &&
      path !== '/api/ledger' &&
      path !== '/api/gazette' &&
      path !== '/api/lorebook'
    )
      return new Response(null, { status: 404 })
    if (request.method !== 'GET') return new Response(null, { status: 405, headers: { Allow: 'GET' } })
    return env.WORLD.getByName(activeWorld(env)).fetch(request)
  },
}

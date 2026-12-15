import { DurableObject } from 'cloudflare:workers'
import genesis from './artifacts/genesis.json'
import { Archive } from './archive.js'
import { inkling } from './inference.js'

export class World extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env)
    const storage = ctx.storage
    this.archive = new Archive(
      {
        genesis,
        sql: (query, ...params) => [...storage.sql.exec(query, ...params)],
        atomic: (fn) => storage.transactionSync(fn),
      },
      Number(env.YEAR_MS || 300000),
      inkling(env),
    )
  }

  async fetch(request) {
    const storage = this.ctx.storage
    if ((await storage.getAlarm()) === null) await storage.setAlarm(this.archive.due())
    return this.archive.read(request)
  }

  async alarm() {
    const storage = this.ctx.storage
    // A fresh alarm survives a crash or a model timeout.
    await storage.setAlarm(Date.now() + 60000)
    const due = await this.archive.advance(Date.now(), 8)
    await storage.setAlarm(Math.max(Date.now() + 100, due))
  }
}

export default {
  fetch(request, env) {
    const path = new URL(request.url).pathname
    if (path !== '/api/world' && path !== '/api/events' && path !== '/api/ledger')
      return new Response(null, { status: 404 })
    if (request.method !== 'GET') return new Response(null, { status: 405, headers: { Allow: 'GET' } })
    return env.WORLD.getByName('providence').fetch(request)
  },
}

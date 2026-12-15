import assert from 'node:assert/strict'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { createRequire, registerHooks } from 'node:module'
import { cpus } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { gzipSync } from 'node:zlib'
import { database } from './database.js'

const { chromium } = createRequire(import.meta.url)('playwright-core')
const [, , baseline, output] = process.argv
assert(baseline, 'Usage: node measure-wasm.js <baseline directory> [output.json]')
const current = import.meta.dirname
assert.notEqual(resolve(baseline), current, 'Use a separate checkout for the baseline')
const interval = 300000
const rounds = 32
const warmup = 4
const cpu = () => {
  const { user, system } = process.threadCpuUsage()
  return user + system
}

async function worker(root) {
  const url = pathToFileURL(join(root, 'load-kernel.js'))
  const imports = {
    'cloudflare:workers': 'export class DurableObject { constructor(ctx){this.ctx=ctx} }',
    './artifacts/genesis.json': 'export default null',
    './public/world.wasm': 'export {wasm as default} from ' + JSON.stringify(url.href),
  }
  const hooks = registerHooks({
    resolve(name, context, next) {
      if (!Object.hasOwn(imports, name)) return next(name, context)
      return { url: 'data:text/javascript,' + encodeURIComponent(imports[name]), shortCircuit: true }
    },
  })
  try {
    return await import(pathToFileURL(join(root, 'worker.js')))
  } finally {
    hooks.deregister()
  }
}

async function arm(root, browser) {
  const { World, default: router } = await worker(root)
  const { memoryBytes, install } = await import(pathToFileURL(join(root, 'public/kernel.js')))
  const bytes = readFileSync(join(root, 'public/world.wasm'))
  const module = new WebAssembly.Module(bytes)
  const db = database(':memory:')
  const changes = () => db.sql('SELECT total_changes() AS n')[0].n
  let reads = 0,
    sqlUs = 0,
    alarm
  const storage = {
    sql: {
      exec(...args) {
        const start = cpu()
        const rows = db.sql(...args)
        sqlUs += cpu() - start
        reads += rows.length
        return rows
      },
    },
    transactionSync: db.atomic,
    getAlarm: () => alarm,
    setAlarm: (due) => {
      alarm = due
    },
  }
  const world = new World({ storage }, { YEAR_MS: interval })
  db.sql('INSERT INTO inference VALUES(1,0,0,0)')
  const head = () => db.sql('SELECT year,state FROM head')[0]
  const opening = head().year
  await world.archive.advance(world.archive.due() + 159 * interval, 160)
  let year = opening + 160
  assert.equal(head().year, year)
  const request = (path) => new Request('https://local.test/api/' + path)
  const stub = { fetch: (r) => r }
  const env = { WORLD: { getByName: (name) => name === 'providence' && stub } }
  const page = await browser.newPage()
  await page.route('**/*', (route) => {
    const path = new URL(route.request().url()).pathname
    if (path === '/') return route.fulfill({ contentType: 'text/html', body: '<!doctype html>' })
    if (!/^\/[\w.-]+\.(js|wasm)$/.test(path)) return route.abort()
    return route.fulfill({ path: join(root, 'public', path) })
  })
  await page.goto('https://local.test/')
  await page.evaluate(
    async (boot) => {
      if (boot) await import('/browser.js')
      window.ledger = (await import('/accounts.js')).readLedger
      window.wasmBytes = (await import('/kernel.js')).memoryBytes
    },
    existsSync(join(root, 'public/browser.js')),
  )
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Performance.enable', { timeDomain: 'threadTicks' })
  async function metrics() {
    const { metrics } = await cdp.send('Performance.getMetrics')
    return Object.fromEntries(metrics.map((m) => [m.name, m.value]))
  }
  function measure() {
    const before = changes()
    reads = sqlUs = 0
    const start = cpu()
    return () => {
      const us = cpu() - start
      return { us, sqlUs, reads, writes: changes() - before }
    }
  }
  async function sample(reload = false) {
    const times = {}
    if (reload) install(module)
    if (!reload) {
      const req = request('world?year=' + (year - 1))
      const start = cpu()
      let sent
      for (let i = 0; i < 100; i++) sent = router.fetch(req, env)
      times.router = { us: (cpu() - start) / 100 }
      assert.equal(sent, req)
    }
    const results = {}
    const alarms = reload
      ? [['restoredTick', 1]]
      : [
          ['tick', 1],
          ['catchUp', 8],
        ]
    for (const [kind, count] of alarms) {
      db.sql('UPDATE head SET due=?', Date.now() - (count - 1) * interval)
      const finish = measure()
      await world.alarm()
      times[kind] = finish()
      const row = head()
      year += count
      assert.equal(row.year, year)
      results[kind] = JSON.parse(row.state)
      const records = db.sql(
        'SELECT events, decisions FROM history WHERE year>? ORDER BY year',
        year - count,
      )
      assert.equal(records.length, count)
      results[kind + 'History'] = records.map((r) => [JSON.parse(r.events), JSON.parse(r.decisions)])
    }
    if (reload) return { times, results }
    for (const [kind, url] of [
      ['poll', 'world'],
      ['history', 'world?year=' + (year - 31)],
      ['ledgerRead', 'ledger'],
    ]) {
      const r = request(url)
      const finish = measure()
      const response = await world.fetch(r)
      times[kind] = finish()
      assert.equal(response.status, 200)
      results[kind] = await response.json()
    }
    assert.equal(results.history.year, year - 31)
    assert.equal(results.poll.year, year)
    assert.equal(results.ledgerRead.tape.length, 160)
    await page.evaluate((data) => {
      window.input = data
    }, results.ledgerRead)
    const before = await metrics()
    await page.evaluate(() => {
      window.rows = window.ledger(window.input)
    })
    const after = await metrics()
    const us = Math.round((after.ThreadTime - before.ThreadTime) * 1e6)
    assert(us > 0, 'Chrome renderer thread CPU counter unavailable')
    times.ledgerReplay = { us, heapBytes: after.JSHeapUsedSize }
    results.ledgerReplay = JSON.parse(await page.evaluate(() => JSON.stringify(window.rows)))
    assert.equal(results.ledgerReplay.length, 161)
    assert.equal(results.ledgerReplay.at(-1).year, year)
    return { times, results }
  }
  async function memory() {
    return {
      wasmBytes: bytes.length,
      wasmGzipBytes: gzipSync(bytes).length,
      sqliteBytes: db.sql('PRAGMA page_count')[0].page_count * db.sql('PRAGMA page_size')[0].page_size,
      serverLinearBytes: memoryBytes
        ? memoryBytes()
        : new WebAssembly.Instance(new WebAssembly.Module(bytes), { math: Math }).exports.memory.buffer
            .byteLength,
      browserLinearBytes: await page.evaluate(() => window.wasmBytes?.() ?? 0),
    }
  }
  return { sample, memory, close: db.close }
}
function summary(values) {
  const sorted = values.toSorted((a, b) => a - b)
  const mid = sorted.length / 2
  return {
    min: sorted[0],
    median: (sorted[mid - 1] + sorted[mid]) / 2,
    p95: sorted[Math.ceil(sorted.length * 0.95) - 1],
    max: sorted.at(-1),
  }
}
const browser = await chromium.launch({ channel: 'chrome' })
const arms = {}
try {
  arms.baseline = await arm(resolve(baseline), browser)
  arms.current = await arm(current, browser)
  const pairs = Array.from({ length: rounds }, () => ({ baseline: {}, current: {} }))
  async function compare(reload) {
    for (let i = -warmup; i < rounds; i++) {
      const [a, b] = i % 2 ? ['baseline', 'current'] : ['current', 'baseline']
      const first = await arms[a].sample(reload)
      const second = await arms[b].sample(reload)
      assert.deepEqual(first.results, second.results)
      if (i < 0) continue
      Object.assign(pairs[i][a], first.times)
      Object.assign(pairs[i][b], second.times)
    }
  }
  await compare(false)
  const memory = {}
  for (const [key, runner] of Object.entries(arms)) memory[key] = await runner.memory()
  await compare(true)
  const calls = { tick: 86400000 / interval, poll: 50 * 1440, history: 10000 }
  const report = {
    node: process.version,
    chrome: browser.version(),
    cpu: cpus()[0].model,
    unit: 'microseconds of local thread CPU',
    warmup,
    rounds,
    summary: {},
    memory,
    daily: { calls },
    pairs,
  }
  const rows = []
  for (const key of Object.keys(pairs[0].baseline)) {
    const row = (report.summary[key] = {})
    for (const label of ['baseline', 'current']) {
      const samples = pairs.map((p) => p[label][key])
      row[label] = Object.fromEntries(
        Object.keys(samples[0]).map((k) => [k, summary(samples.map((s) => s[k]))]),
      )
    }
    row.deltaUs = summary(pairs.map((p) => p.current[key].us - p.baseline[key].us))
    rows.push({
      key,
      base: row.baseline.us.median,
      current: row.current.us.median,
      baseP95: row.baseline.us.p95,
      currentP95: row.current.us.p95,
      pairedDelta: row.deltaUs.median,
      reads: row.current.reads?.median,
      writes: row.current.writes?.median,
    })
  }
  for (const key of Object.keys(arms)) {
    const total = (metric) =>
      Object.entries(calls).reduce(
        (sum, [kind, n]) => sum + (n * pairs.reduce((s, p) => s + p[key][kind][metric], 0)) / rounds,
        0,
      )
    report.daily[key] = {
      routerRequests: calls.poll + calls.history,
      objectRequests: calls.poll + calls.history + calls.tick,
      objectLocalCpuSeconds: total('us') / 1e6,
      objectLocalCpuSecondsWithReload:
        (total('us') +
          (calls.tick * pairs.reduce((sum, p) => sum + p[key].restoredTick.us - p[key].tick.us, 0)) /
            rounds) /
        1e6,
      sqlRowsReturned: total('reads'),
      sqlRowsChanged: total('writes'),
    }
  }
  console.log(rounds, 'paired samples per workload, outputs matched.', report.unit)
  console.table(rows)
  console.table(report.memory)
  console.log('Daily local projection with inference off, excluding scheduler storage', report.daily)
  if (output) writeFileSync(output, JSON.stringify(report, null, 2) + '\n')
} finally {
  for (const runner of Object.values(arms)) runner.close()
  await browser.close()
}

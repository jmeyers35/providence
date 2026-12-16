import './load-kernel.js'
import { createServer } from 'node:http'
import { mkdirSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { dirname, extname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Archive } from './archive.js'
import { inkling } from './inference.js'
import { openrouter } from './openrouter.js'
import { routerKey } from './router-key.js'
import { database } from './database.js'

const root = fileURLToPath(new URL('./public/', import.meta.url))
const mime = {
  '.wasm': 'application/wasm',
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.woff2': 'font/woff2',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.json': 'application/json',
}
async function providers(routed) {
  if (routed) {
    const decide = openrouter(await routerKey(), fetch, process.env.PROV_LORE_MODEL)
    return { decide, editor: process.env.PROV_HISTORIAN === '0' ? null : decide }
  }
  const serving = inkling(process.env)
  const fallback = process.env.PROV_LOCAL_MODEL ? (await import('./local-model.js')).localDecide : serving
  const watched =
    process.env.PROV_WATCH_TINKER === '1'
      ? async (choice) => {
          let key
          try {
            key = (await readFile('data/tinker.key', 'utf8')).trim()
          } catch (error) {
            if (error.code !== 'ENOENT') throw error
          }
          if (!key) return (choice.edition || choice.lore ? serving : fallback)?.(choice)
          return inkling({ PROV_LLM: 'inkling', PROV_TINKER_KEY: key })(choice)
        }
      : null
  return {
    decide: watched ?? fallback,
    editor: process.env.PROV_HISTORIAN === '1' ? (watched ?? serving) : null,
  }
}

async function local() {
  const routed = process.env.PROV_LLM === 'openrouter'
  const { decide, editor } = await providers(routed)
  const filename =
    process.env.PROVIDENCE_DB || (routed ? 'data/openrouter.sqlite' : 'data/providence.sqlite')
  mkdirSync(dirname(filename), { recursive: true })
  const archive = new Archive(
    {
      ...database(filename),
      editor,
      log: process.env.PROV_DIAGNOSTICS === '1' ? (event) => console.log(JSON.stringify(event)) : null,
    },
    Number(process.env.YEAR_MS || 300000),
    decide,
  )

  async function tick() {
    try {
      const due = await archive.advance()
      setTimeout(tick, Math.max(10, Math.min(30000, due - Date.now())))
    } catch (error) {
      console.error('Could not advance world', error)
      setTimeout(tick, 5000)
    }
  }

  tick()
  return (request) => archive.read(request)
}
const mirror = process.argv.includes('--mirror')
const read = mirror
  ? (await import('./mirror.js')).mirror()
  : process.argv.includes('--gazette-trial')
    ? await (await import('./research/historian.js')).preview()
    : await local()

const port = Number(process.env.PORT || 8791)
const server = createServer(async (req, res) => {
  try {
    if (req.method !== 'GET' && req.method !== 'HEAD') return res.writeHead(405, { Allow: 'GET' }).end()
    const url = new URL(req.url, 'http://localhost')
    if (url.pathname.startsWith('/api/')) {
      if (mirror) {
        url.protocol = 'https:'
        url.hostname = 'providence-atlas.jacobmeyers065.workers.dev'
        url.port = ''
      }
      const headers = new Headers()
      if (req.headers['if-none-match']) headers.set('if-none-match', req.headers['if-none-match'])
      const result = await read(new Request(url, { method: req.method, headers }))
      if (mirror) {
        res.writeHead(result.status, {
          'Content-Type': 'application/json',
          'Cache-Control': 'no-cache',
          ...(result.headers.has('etag') ? { etag: result.headers.get('etag') } : {}),
        })
        return res.end(Buffer.from(await result.arrayBuffer()))
      }
      res.writeHead(result.status, Object.fromEntries(result.headers))
      res.end(Buffer.from(await result.arrayBuffer()))
      return
    }
    const path = resolve(
      root,
      '.' + (url.pathname === '/' ? '/index.html' : decodeURIComponent(url.pathname)),
    )
    if (!path.startsWith(root) || !mime[extname(path)]) return res.writeHead(404).end()
    const bytes = await readFile(path)
    res.writeHead(200, { 'Content-Type': mime[extname(path)], 'Cache-Control': 'no-cache' }).end(bytes)
  } catch (e) {
    if (e.code === 'ENOENT' || e instanceof URIError) return res.writeHead(404).end()
    console.error(e)
    res.writeHead(500).end()
  }
}).listen(port, '127.0.0.1', () => {
  console.log('Providence at http://127.0.0.1:' + server.address().port)
})

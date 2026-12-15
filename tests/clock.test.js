import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { setTimeout as delay } from 'node:timers/promises'
import assert from 'node:assert/strict'
import test from 'node:test'

test(
  'A local clock advances unobserved, survives a process exit and recovers elapsed years',
  { timeout: 12000 },
  async (t) => {
    const dir = mkdtempSync(join(tmpdir(), 'providence-'))
    const env = { PORT: '0', YEAR_MS: '200' }
    let child
    async function start() {
      child = spawn(process.execPath, [fileURLToPath(new URL('../server.js', import.meta.url))], {
        cwd: dir,
        env,
      })
      const [line] = await once(child.stdout, 'data', { signal: AbortSignal.timeout(3000) })
      return line.toString().trim().split(' ').at(-1)
    }
    async function stop() {
      if (!child || child.exitCode !== null || child.signalCode !== null) return
      const done = once(child, 'exit')
      child.kill('SIGTERM')
      await done
    }
    t.after(async () => {
      await stop()
      rmSync(dir, { recursive: true })
    })
    const readURL = async (url) => (await fetch(url, { signal: AbortSignal.timeout(1500) })).json()
    const first = await start()
    assert.equal((await fetch(first + '/server.js')).status, 404)
    assert.equal((await fetch(first + '/..%2fdata%2ftinker.key')).status, 404)
    await delay(680)
    const recorded = await readURL(first + '/api/world')
    assert(recorded.year >= 130)
    await stop()
    await delay(650)
    const next = await start()
    const current = await readURL(next + '/api/world')
    assert(current.year >= recorded.year + 2)
    assert.deepEqual(await readURL(next + '/api/world?year=' + recorded.year), recorded)
  },
)

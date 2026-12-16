import './load-kernel.js'
import { chromium } from 'playwright-core'
import { mkdirSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { enableCultures, advance, create } from './public/engine.js'
import { localName } from './public/culture.js'
import { directoryFor, matches } from './public/finder.js'

const base = process.env.ATLAS_URL ?? 'http://127.0.0.1:8791'
mkdirSync('artifacts', { recursive: true })
const browser = await chromium.launch({ channel: 'chrome' })
try {
  const world = await (await fetch(base + '/api/world')).json()
  const town = world.towns.find((t) => t.culture?.custom && t.culture.memories[t.culture.custom].id)
  assert.ok(town, 'Use a local archive with an event-backed custom')
  const key = town.culture.custom
  const source = town.culture.memories[key]
  const alias = localName(town, key)
  const errors = []
  const p = await browser.newPage({ reducedMotion: 'reduce' })
  p.on('pageerror', (e) => errors.push(e.message))
  p.setDefaultTimeout(6000)
  for (const width of [1366, 390, 320]) {
    await p.setViewportSize({ width, height: 844 })
    await p.goto(base + '/?town=' + town.id)
    const record = p.locator('#panel .custom')
    await record.waitFor()
    if (width < 760) await p.click('.expand')
    assert.ok((await record.textContent()).includes(alias))
    await record.evaluate((el) => el.scrollIntoView({ block: 'center' }))
    assert.ok(await p.locator('#panel').evaluate((el) => el.scrollWidth <= el.clientWidth + 1))
    await p.screenshot({ path: 'artifacts/custom-' + width + '.png' })
    await record.locator('[data-do^="visit:"]').click()
    await p.waitForSelector('[data-do="watch:' + source.id + '"]')
    assert.equal(await p.innerText('#date'), 'Year ' + source.year)
    await p.goBack()
    await record.waitFor()
    await p.click('[data-do="classic:' + town.id + '"]')
    await p.waitForSelector('#dialect svg')
    assert.equal((await p.textContent('#dialect')).trim(), alias)
    assert.ok(await p.evaluate(() => document.body.scrollWidth <= innerWidth))
    await p.screenshot({ path: 'artifacts/custom-streets-' + width + '.png' })
  }

  const samples = []
  let priorNames = 0
  for (const seed of [714, 1, 42]) {
    const w = enableCultures(create(seed, { trade: seed !== 42 }))
    for (const year of [32, 160, 320]) {
      advance(w, year - w.year)
      const rows = directoryFor(w, [])
      for (const t of w.towns) {
        for (const old of t.culture.past) {
          if (old === t.culture.custom) continue
          const results = matches(rows, 'Towns', localName(t, old))
          assert.ok(results.some((r) => r.command === 'town:' + t.id))
          priorNames++
        }
      }
      const towns = w.towns.filter((t) => t.culture.custom)
      const t =
        towns.find((t) => !samples.some((s) => s.t.culture.custom === t.culture.custom)) ?? towns[0]
      samples.push(structuredClone({ seed, year, t, realm: w.realms[t.realm] }))
    }
  }
  assert.ok(priorNames > 0)
  assert.equal(new Set(samples.map(({ t }) => t.culture.custom)).size, 6)
  const sheet = await p.evaluate(async (samples) => {
    const { district } = await import('./borough.js')
    const grid = document.createElement('canvas')
    grid.width = 1200
    grid.height = 840
    const ctx = grid.getContext('2d')
    ctx.imageSmoothingEnabled = false
    for (const [i, { t, realm, seed }] of samples.entries()) {
      const { layer } = district(t, realm, seed)
      ctx.drawImage(layer, 560, 360, 200, 140, (i % 3) * 400, Math.floor(i / 3) * 280, 398, 278)
    }
    return grid.toDataURL().split(',')[1]
  }, samples)
  writeFileSync('artifacts/custom-roofs.png', Buffer.from(sheet, 'base64'))
  console.table(
    samples.map(({ seed, year, t }) => ({ seed, year, town: t.name, custom: t.culture.custom })),
  )
  assert.deepEqual(errors, [])
  console.log('Checked town evidence, survey, earlier names and unlabeled roofs')
} finally {
  await browser.close()
}

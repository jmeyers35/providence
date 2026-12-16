import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright-core'

const base = process.env.ATLAS_URL ?? 'http://127.0.0.1:8791'
mkdirSync('artifacts', { recursive: true })
const browser = await chromium.launch({ channel: 'chrome' })
try {
  for (const width of [1366, 390]) {
    const p = await browser.newPage({ viewport: { width, height: 900 } })
    const errors = []
    p.on('pageerror', (e) => errors.push(e.message))
    p.setDefaultTimeout(20000)
    await p.goto(base + '/?view=atlas')
    await p.waitForSelector('#panel .event')
    await p.getByRole('link', { name: 'Lorebook' }).click()
    await p.waitForSelector('article h1')
    await p.evaluate(() => document.fonts.ready)
    assert.equal(await p.innerText('h1'), 'The Roads Between Towns')
    assert.equal(await p.locator('article h1 + p').count(), 1)
    assert.equal(await p.locator('article .byline').count(), 0)
    assert.match(await p.locator('article p').last().innerText(), /year 64/)
    assert((await p.locator('article p').count()) >= 8)
    await p.screenshot({ path: 'artifacts/lorebook-' + width + '.png', fullPage: true })
    assert.equal(await p.locator('#contents').evaluate((el) => el.open), width > 760)
    await p.click('a[rel="next"]')
    await p.waitForSelector('h1')
    assert.equal(await p.innerText('h1'), 'Bread and Banners')
    await p.reload()
    await p.waitForSelector('h1')
    if (width <= 760) await p.click('#contents summary')
    await p.click('#contents a[href="?chapter=64"]')
    await p.click('sup a[href="#note-1"]')
    const link = p.locator('#note-1 a').first()
    await link.waitFor()
    assert.equal(await link.getAttribute('href'), './?year=2&event=2')
    await link.click()
    await p.waitForSelector('#panel h1')
    assert.match(await p.innerText('#panel'), /Mares falls to Doran/)
    await p.goBack()
    await p.waitForSelector('article h1')
    if (process.env.LIVE_HISTORY) {
      await p.goto(base + '/lorebook.html?chapter=256')
      await p.waitForSelector('h1')
      assert.equal(await p.innerText('h1'), 'The Grain of the Gods')
      assert.equal(await p.locator('a[href="./?year=204&event=357"]').count(), 1)
    }
    const first = await p.evaluate(async () => (await fetch('/api/lorebook')).json())
    const chapter = { ...first.chapter, since: 1, until: 100 }
    const pending = { since: 101, until: 200, lastAttempt: { year: 217, reason: 'rejected' } }
    await p.route('**/api/lorebook', (route) =>
      route.fulfill({ json: { chapter, contents: [chapter], sources: first.sources, pending } }),
    )
    await p.goto(base + '/lorebook.html')
    await p.waitForSelector('article h1')
    assert.equal(await p.innerText('#position'), 'Chapter 1 of 1')
    assert.match(await p.innerText('#status'), /Years 101–200 .*year 217.*revision/)
    assert.equal(await p.locator('a[rel="next"]').count(), 0)
    await p.screenshot({ path: 'artifacts/lorebook-pending-' + width + '.png' })
    for (const size of [320, 360, 390, 761, 901, 1061, 1221, 1351]) {
      await p.setViewportSize({ width: size, height: 900 })
      const overflow = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth)
      assert.equal(overflow, 0, 'Overflow at ' + size)
    }
    assert.deepEqual(errors, [])
    console.log('Lorebook verified at', width)
    await p.close()
  }
} finally {
  await browser.close()
}

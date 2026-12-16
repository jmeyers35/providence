import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright-core'

const base = process.env.ATLAS_URL ?? 'http://127.0.0.1:8791'
mkdirSync('artifacts', { recursive: true })
const browser = await chromium.launch({ channel: 'chrome' })
try {
  for (const width of [1366, 390]) {
    const p = await browser.newPage({ viewport: { width, height: 900 }, hasTouch: width === 390 })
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
    const town = p.locator('.mention[href="./?year=64&town=6"]').first()
    const god = p.locator('.mention[href="./?year=64&god=0"]').first()
    const card = p.locator('#gloss')
    await town.waitFor()
    assert.equal(await town.innerText(), 'Tern')
    assert.equal(await god.innerText(), 'Eira')
    assert.equal(
      await p.getByText('Orsa of House Mist', { exact: true }).getAttribute('href'),
      './?year=64&realm=6',
    )
    await p.screenshot({ path: 'artifacts/lorebook-' + width + '.png', fullPage: true })
    if (width === 390) {
      await god.tap()
      await card.waitFor()
      assert.match(await card.innerText(), /Harvest/)
      await p.tap('h1')
      await card.waitFor({ state: 'hidden' })
      await town.tap()
    } else {
      await god.focus()
      await card.waitFor()
      assert.match(await card.innerText(), /Harvest/)
      await p.keyboard.press('Escape')
      await card.waitFor({ state: 'hidden' })
      await town.hover()
    }
    await card.waitFor()
    assert.match(await card.innerText(), /Tern/)
    const box = await card.boundingBox()
    assert(box.x >= 0 && box.x + box.width <= width && box.y >= 0 && box.y + box.height <= 900)
    await p.screenshot({ path: 'artifacts/lorebook-gloss-' + width + '.png' })
    if (width === 390) await card.tap()
    else await card.click()
    await p.waitForSelector('#panelHead h2')
    assert.match(await p.innerText('#panelHead h2'), /Tern/)
    await p.goBack()
    await p.waitForSelector('article h1')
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
    const pending = { since: 101, until: 200 }
    await p.route('**/api/lorebook', (route) =>
      route.fulfill({ json: { chapter, contents: [chapter], sources: first.sources, pending } }),
    )
    await p.goto(base + '/lorebook.html')
    await p.waitForSelector('article h1')
    assert.equal(await p.innerText('#position'), 'Chapter 1 of 1')
    assert.match(await p.innerText('#status'), /Years 101–200 .*Awaiting publication/)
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

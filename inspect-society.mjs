import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
const base = process.env.ATLAS_URL ?? 'http://127.0.0.1:8791'
const browser = await chromium.launch({ channel: 'chrome' })
mkdirSync('artifacts', { recursive: true })
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  const errors = []
  page.setDefaultTimeout(5000)
  page.on('pageerror', (e) => {
    errors.push(e.message)
    console.log(e.message)
  })
  async function open(path = '') {
    await page.goto(base + path)
    await page.locator('#date').getAttribute('title')
    await page.waitForSelector('#panelHead h2')
  }
  const click = (q) => page.locator(q).first().click()
  const cmd = (n) => click('[data-do="' + n + '"]')
  async function shot(name) {
    await page.waitForTimeout(200)
    assert.equal(
      await page.evaluate(
        () =>
          document.querySelector('#panel').scrollWidth <=
          document.querySelector('#panel').clientWidth + 1,
      ),
      true,
    )
    await page.screenshot({ path: 'artifacts/' + name + '.png' })
  }
  await open('/?view=faiths')
  await page.waitForSelector('.faith-row')
  await shot('congregations')
  await click('.faith-row')
  await page.waitForSelector('#panel blockquote')
  await shot('scripture')
  if (process.env.LIVE_HISTORY) {
    await open('/?year=165')
    await page.waitForSelector('#date:text("Year 165")')
  }
  await cmd('realms')
  await click('#panel .row')
  await click('.relative')
  await page.waitForSelector('.profile')
  await shot('ruler')
  if (process.env.LIVE_HISTORY || (await page.locator('.relative').count())) await click('.relative')
  await cmd('gods')
  await page.waitForSelector('.celestial')
  await click('.celestial')
  await page.waitForSelector('.divinity')
  await shot('vows')
  if (process.env.LIVE_HISTORY) {
    await open('/?year=153&event=206')
    await page.waitForSelector('[data-do="watch:206"]')
    await shot('schism')
    await click('#panel [data-do^="rite:"]')
    await page.waitForSelector('#panel h4')
    await shot('branch')
  }
  await page.setViewportSize({ width: 390, height: 844 })
  await cmd('faiths')
  await shot('mobile-faiths')
  await cmd('realms')
  await click('#panel .row')
  await click('.relative')
  await shot('mobile-person')
  await page.locator('#time').fill('34')
  await page.waitForTimeout(450)
  await cmd('faiths')
  await click('.faith-row')
  assert.equal(await page.locator('body').evaluate((e) => e.scrollWidth), 390)
  await open('/?study=1&year=141&event=203')
  assert.equal(new URL(page.url()).search, '?view=atlas')
  assert.equal(await page.locator('dialog[open]').count(), 0)
  await open('/?year=114&event=141')
  await page.waitForSelector('[data-do="watch:141"]')
  assert.match(await page.locator('#panel').innerText(), /Mother of Wells/)
  assert.deepEqual(errors, [])
  console.log(
    'Passed faith directory, doctrine, heir and family, divine goals, schism, legacy links, mobile, pre-upgrade replay',
  )
} finally {
  await browser.close()
}

import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
const base = process.env.ATLAS_URL ?? 'http://127.0.0.1:8791'
const browser = await chromium.launch({ channel: 'chrome' })
mkdirSync('artifacts', { recursive: true })
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 950 } })
  const errors = []
  page.setDefaultTimeout(7000)
  page.on('pageerror', (e) => {
    errors.push(e.message)
    console.error(e.message)
  })
  const shot = async (name) => {
    await page.evaluate(() => document.fonts.ready)
    await page.waitForTimeout(180)
    await page.screenshot({ path: 'artifacts/' + name + '.png' })
    assert.ok(
      await page.evaluate(
        () =>
          document.body.scrollWidth <= innerWidth &&
          document.querySelector('#panel').scrollWidth <=
            document.querySelector('#panel').clientWidth + 1,
      ),
      'Overflow on ' + name,
    )
  }
  const click = (s) => page.locator(s).first().click()
  const cmd = (s) => click('[data-do="' + s + '"]')
  const visit = async (year, event) => {
    await page.goto(base + '/?study=oracle&year=' + year + '&event=' + event)
    await page.waitForSelector('[data-do="watch:' + event + '"]')
  }
  await page.goto(base + '/?view=gods')
  await page.waitForSelector('.celestial')
  await shot('gods-live')
  await click('.celestial')
  await page.waitForSelector('.divinity')
  await shot('divine-person')
  await cmd('gods')
  await cmd('divineSample')
  await page.waitForSelector('dialog[open]')
  await shot('oracle-tour')
  await click('article [data-do^="visit:133,"]')
  await page.waitForSelector('[data-do="watch:170"]')
  await cmd('god:3')
  await page.waitForSelector('.divinity')
  assert.match(await page.locator('#panel').innerText(), /Lysava/)
  await shot('lysava')

  await visit(156, 223)
  await cmd('town:12')
  await page.waitForSelector('.sanctuary')
  await page.locator('.sanctuary').scrollIntoViewIfNeeded()
  await shot('temple')
  await cmd('ledger:12')
  await page.waitForSelector('#plot svg')
  assert.match(await page.locator('#stamp').innerText(), /156/)
  await visit(206, 362)
  await shot('grief')
  await cmd('god:3')
  await page.waitForSelector('.divine-bond')
  await visit(523, 1137)
  await shot('death')
  await click('#panel [data-do^="rite:"]')
  await page.waitForSelector('#panel h4')
  assert.match((await page.locator('#panel').innerText()).toLowerCase(), /departed/)
  await shot('afterlife')
  await cmd('gods')
  await page.waitForSelector('.departed')
  await shot('old-gods')
  await page.setViewportSize({ width: 390, height: 844 })
  await shot('mobile-heaven')
  await click('.celestial')
  await shot('mobile-numen')
  await page.locator('#time').fill('96')
  await page.waitForTimeout(500)
  await cmd('gods')
  assert.equal(await page.locator('.oracle').count(), 0)
  assert.deepEqual(errors, [])
  console.log(
    'Passed live, sample, birth, command, shrine, ledger, grief, death, surviving church, mobile and historic traversal',
  )
} finally {
  await browser.close()
}

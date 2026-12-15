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
  await cmd('realms')
  await click('#panel .row')
  await click('.relative')
  await page.waitForSelector('.profile')
  await shot('ruler')
  await click('.relative')
  await cmd('gods')
  await page.waitForSelector('.plan')
  await shot('vows')
  await cmd('god:0')
  await shot('eira')
  await open('/?study=1')
  await page.waitForSelector('dialog[open]')
  await shot('sample')
  await click('article [data-do^="visit:141,"]')
  await page.waitForSelector('[data-do="watch:203"]')
  await shot('schism')
  await click('#panel [data-do^="rite:"]')
  await page.waitForSelector('.memory')
  await shot('branch')
  await click('.memory')
  await cmd('event:195')
  await page.waitForSelector('[data-do="watch:195"]')
  await cmd('study')
  await click('article [data-do^="visit:170,"]')
  await click('#panel [data-do^="realm:"]')
  assert.match(await page.locator('#panelHead').innerText(), /Fenia/i)
  await shot('founding')
  await cmd('study')
  await click('article [data-do^="visit:204,"]')
  await cmd('gods')
  await page.waitForSelector('.memory')
  await shot('negotiation')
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
  await page.waitForSelector('[data-do="watch:203"]')
  assert.match(await page.locator('#panel').innerText(), /Omri Fern/)
  await open('/?year=114&event=141')
  await page.waitForSelector('[data-do="watch:141"]')
  assert.match(await page.locator('#panel').innerText(), /Mother of Wells/)
  assert.deepEqual(errors, [])
  console.log(
    'Passed faith directory, doctrine, heir and family, divine goals, schism, prophecy, founding, negotiation, mobile, pre-upgrade replay',
  )
} finally {
  await browser.close()
}

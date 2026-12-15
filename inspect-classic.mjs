import { chromium } from 'playwright-core'
import { mkdirSync } from 'node:fs'
import assert from 'node:assert/strict'
mkdirSync('artifacts', { recursive: true })
const browser = await chromium.launch({ channel: 'chrome' })
try {
  const p = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  const errors = []
  p.on('pageerror', (e) => {
    errors.push(e.message)
    console.error(e.message)
  })
  p.on('console', (m) => {
    if (m.type() === 'error') console.error(m.text())
  })
  p.setDefaultTimeout(4500)
  const base = process.env.ATLAS_URL ?? 'http://127.0.0.1:8791'
  await p.goto(base)
  await p.waitForSelector('#panel .event')
  assert.equal(new URL(p.url()).pathname, '/')
  await p.click('nav [data-do="classic"]')
  await p.waitForFunction(() => document.querySelector('#place').innerText === 'Mirea')
  const shot = async (name) => {
    await p.screenshot({ path: 'artifacts/' + name + '.png' })
    assert(await p.evaluate(() => document.body.scrollWidth <= innerWidth))
  }
  assert.doesNotMatch(await p.innerText('body'), /sample|demo|experiment/i)
  await shot('classic')
  await p.click('#plus')
  await p.selectOption('#town', '0')
  assert.equal(await p.innerText('#place'), 'Solun')
  await p.click('#metric')
  assert.match(await p.innerText('#metric'), /Grain/)
  await p.click('#more')
  await shot('classic-zoom')
  await p.click('#home')
  await p.click('#mini', { position: { x: 65, y: 61 } })
  await p.click('#report h2 button')
  await p.click('[data-open=report]')
  await p.setViewportSize({ width: 390, height: 844 })
  await p.goto(base + '/classic.html')
  await p.waitForFunction(() => document.querySelector('#place').innerText === 'Mirea')
  assert.equal(await p.locator('header nav > :visible').count(), 7)
  assert.equal(await p.getAttribute('header nav a:has-text("Gazette")', 'href'), './?view=gazette')
  await shot('classic-phone')
  await p.click('[data-open=world]')
  await p.click('#forward')
  assert.equal(await p.innerText('#place'), 'Fen')
  await p.click('#inspect')
  await p.waitForSelector('.sanctuary')
  await p.click('nav [data-do="classic"]')
  await p.waitForSelector('#place:not(:empty)')
  await p.click('#recap')
  await p.waitForSelector('dialog[open] article .event')
  await shot('mobile-return')
  await p.click('[data-do="close"]')
  await p.click('nav [data-do="gods"]')
  await p.waitForSelector('.celestial')
  await shot('mobile-pantheon')
  assert.deepEqual(errors, [])
  console.log('Town, map, census, bulletin, zoom, mobile and atlas link passed')
} finally {
  await browser.close()
}

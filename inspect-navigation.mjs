import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
const base = process.env.ATLAS_URL ?? 'http://127.0.0.1:8791'
mkdirSync('artifacts', { recursive: true })
const browser = await chromium.launch({ channel: 'chrome' })
try {
  const p = await browser.newPage({ viewport: { width: 1366, height: 850 } })
  const errors = []
  p.on('pageerror', (e) => {
    errors.push(e.message)
    console.error(e.message)
  })
  p.setDefaultTimeout(6500)
  const shot = (name) => p.screenshot({ path: 'artifacts/' + name + '.png' })
  const click = (selector) => p.locator(selector).first().click()
  const headerFits = async () => {
    const widths = await p.evaluate(() => [
      innerWidth,
      document.body.scrollWidth,
      document.querySelector('header').scrollWidth,
      Math.ceil(document.querySelector('header .actions').getBoundingClientRect().right),
    ])
    assert(Math.max(...widths) <= widths[0] + 1, JSON.stringify(widths) + ' at ' + p.url())
  }
  const ready = () => p.waitForSelector('#panel .event')
  const find = async (q) => {
    await p.keyboard.press('/')
    await p.fill('#query', q)
    await p.waitForSelector('#found:text("Events from year")')
  }
  await p.goto(base)
  await ready()
  assert.equal(await p.innerText('nav [aria-current]'), 'Atlas')
  await find('Aster')
  await shot('find')
  await p.keyboard.press('Enter')
  await p.waitForSelector('#panelHead h2:text("Town of Aster")')
  await click('#panel .row')
  await p.waitForSelector('[data-do^="follow:"]')
  await click('#panelHead [aria-label="Back"]')
  await p.waitForSelector('#panelHead h2:text("Town of Aster")')
  await p.goForward()
  await p.waitForSelector('[data-do^="follow:"]')
  await p.goBack()
  await p.waitForSelector('.town-links')
  await p.reload()
  await p.waitForSelector('#panelHead h2:text("Town of Aster")')
  await click('nav [data-do="home"]')
  await p.locator('#panel').evaluate((el) => (el.scrollTop = 420))
  await click('#panel .event:nth-of-type(7)')
  await p.waitForSelector('#panel [data-do^="watch:"]')
  await click('#panelHead [aria-label="Back"]')
  await ready()
  assert.equal(await p.locator('#panel').evaluate((el) => el.scrollTop), 420)
  await find('64')
  await p.keyboard.press('Enter')
  await p.waitForSelector('#date:text("Year 64")')
  await find('Serreis')
  await p.waitForSelector('#results .empty')
  await p.fill('#query', '')
  await p.selectOption('#scope', 'Events')
  assert((await p.locator('#results button').count()) > 0)
  await p.keyboard.press('Escape')
  await click('#live')
  await p.waitForSelector('#live.now')
  await p.setViewportSize({ width: 390, height: 844 })
  await find('Eira')
  await p.selectOption('#scope', 'Gods')
  await shot('find-mobile')
  await click('#results [data-do="god:0"]')
  await p.waitForSelector('#panel .divinity')
  await click('.expand')
  await p.waitForSelector('main.reading')
  await shot('reading-mobile')
  await click('.expand')
  await click('#panelHead [aria-label="Back"]')
  await p.waitForSelector('dialog[open] #query')
  assert.equal(await p.inputValue('#query'), 'Eira')
  assert.equal(await p.inputValue('#scope'), 'Gods')
  await p.keyboard.press('Escape')
  await click('nav [data-do="home"]')
  await ready()
  if (process.env.LIVE_HISTORY) {
    await find('Serreis mourns')
    await click('#results [data-do="event:353"]')
    await p.waitForSelector('[data-do="watch:353"]')
    await p.reload()
    await p.waitForSelector('[data-do="watch:353"]')
  }
  for (const [path, ready] of [
    ['/', '#panel .event'],
    ['/classic.html', '#place:not(:empty)'],
    ['/ledger.html', '#plot svg'],
  ]) {
    await p.goto(base + path)
    await p.waitForSelector(ready)
    for (const width of [320, 360, 390, 430, 760, 761, 921, 1081, 1251, 1400]) {
      await p.setViewportSize({ width, height: 800 })
      await headerFits()
    }
  }
  assert.deepEqual(errors, [])
  console.log('Atlas entry, finder, history, deep links, scroll, and all header widths passed')
} finally {
  await browser.close()
}

import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
const base = process.env.ATLAS_URL ?? 'http://127.0.0.1:8791'
mkdirSync('artifacts', { recursive: true })
const browser = await chromium.launch({ channel: 'chrome' })
try {
  const p = await browser.newPage({ viewport: { width: 1366, height: 900 } })
  const errors = []
  p.on('pageerror', (e) => {
    errors.push(e.message)
    console.error(e.message)
  })
  p.on('console', (m) => {
    if (m.type() === 'error') console.log(m.text())
  })
  p.setDefaultTimeout(6000)
  const click = (selector) => p.locator(selector).first().click()
  const shot = (name) => p.screenshot({ path: 'artifacts/gazette-' + name + '.png' })
  await p.goto(base + '/?view=atlas')
  await p.waitForSelector('#panel .event')
  await click('nav [data-do="gazette"]')
  await p.waitForSelector('#issue')
  const latest = Number(await p.inputValue('#issue'))
  assert.equal(latest, Math.floor(Number((await p.innerText('#date')).split(' ')[1]) / 10) * 10)
  await shot('publication')
  await click('.issues [data-do^="edition:"]')
  await p.waitForSelector('.issues [data-do="gazette"]')
  assert.equal(Number(await p.inputValue('#issue')), latest - 10)
  await p.reload()
  await p.waitForSelector('#issue')
  assert.equal(Number(await p.inputValue('#issue')), latest - 10)
  await click('.issues [data-do="gazette"]')
  await p.waitForSelector('.issues span')
  assert.equal(Number(await p.inputValue('#issue')), latest)
  await p.goto(base + '/?view=away')
  await p.waitForSelector('.sheet')
  await p.keyboard.press('Escape')
  await p.evaluate(() => localStorage.setItem('providence-714', '164'))
  await p.goto(base)
  await p.waitForSelector('#date:not(:empty)')
  if (Number((await p.innerText('#date')).split(' ')[1]) <= 164) await click('#recap')
  await p.waitForSelector('.lead')
  await shot('desktop')
  const recorded = Number((await p.innerText('#date')).split(' ')[1]) >= 228 && !!process.env.LIVE_HISTORY
  if (recorded) {
    if ((await p.innerText('#date')) !== 'Year 228') await p.goto(base + '/?edition=210')
    await p.waitForSelector('.lead')
    const lead = await p.innerText('.lead')
    assert(lead.includes('Yorren') && lead.includes('Cael'))
    await click('[data-do^="compare:"]')
    await p.waitForSelector('#comparison h3')
    assert.match(await p.innerText('#comparison'), /Yorrenon/)
    await click('.lead [data-do^="story:"]')
    await p.waitForSelector('.sheet ol')
    for (const id of [301, 357, 359, 361, 367])
      assert(await p.locator('.sheet ol button[data-do$=",' + id + '"]').count())
    await click('.sheet [data-do="visit:180,301"]')
    await p.waitForSelector('#date:text("Year 180")')
    await click('#panelHead [aria-label="Back"]')
    await p.waitForSelector('.sheet ol')
    await p.goBack()
    await p.waitForSelector('.lead')
    if (await p.locator('[data-do="edition:210"]').count()) await click('[data-do="edition:210"]')
    else await p.goto(base + '/?edition=210')
    await p.waitForSelector('.dateline:has-text("210")')
    await p.waitForSelector('.lead')
  }
  if (process.env.AI_ISSUE) {
    await p.goto(base + '/?view=gazette')
    await p.selectOption('#issue', '150')
    await p.waitForSelector('.lead .article-copy')
    assert.match(await p.textContent('.lead .article-copy small'), /By Sable Rook/)
    assert.doesNotMatch(await p.textContent('.briefs .brief:first-child'), /By Sable Rook/)
    await shot('inkling')
    for (const [year, id] of [
      [148, 189],
      [148, 190],
      [150, 196],
    ]) {
      await click('.lead .article-copy p [data-do="visit:' + year + ',' + id + '"]')
      await p.waitForSelector('#date:text("Year ' + year + '")')
      await p.goBack()
      await p.waitForSelector('.lead .article-copy')
      assert.equal(await p.inputValue('#issue'), '150')
    }
  }
  await p.setViewportSize({ width: 350, height: 800 })
  await p.locator('dialog').evaluate((d) => (d.scrollTop = 0))
  await shot('phone')
  await p.locator('.lead h2').evaluate((el) => (el.textContent = 'House ' + 'Alexandria'.repeat(10)))
  assert(await p.locator('dialog').evaluate((d) => d.scrollWidth <= d.clientWidth))
  await shot('long')
  await p.keyboard.press('Escape')
  await p.focus('#recap')
  await p.keyboard.press('Enter')
  await p.waitForSelector('.sheet')
  await p.keyboard.press('Tab')
  assert(await p.evaluate(() => !!document.activeElement.closest('dialog')))
  await click('.lead .subscription')
  await p.waitForSelector('.lead .subscription:text("Unfollow")')
  await click('.sheet [data-do="live"]')
  await p.waitForSelector('#live.now')
  if (recorded) {
    for (const [path, selector] of [
      ['year=180&person=15', 'Ulan'],
      ['year=204&god=1', 'Vael'],
      ['year=180&realm=1', 'House Heron'],
      ['year=153&event=206', ''],
    ]) {
      await p.goto(base + '/?' + path)
      if (!selector) {
        await p.waitForSelector('[data-do="watch:206"]')
        await click('#panel [data-do^="rite:"]')
      }
      const target = p.locator('#panel .subscription').filter({ hasText: selector }).first()
      await target.click()
      await p.reload()
      await p.waitForSelector('#panel .subscription:text("Unfollow")')
      await target.click()
      await p.waitForSelector('#panel .subscription:text("Follow")')
    }
  }
  assert.deepEqual(errors, [])
  console.log('Gazette passed', { recorded })
} finally {
  await browser.close()
}

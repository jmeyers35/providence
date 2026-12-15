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
    await page.goto(base + '/?year=' + year + '&event=' + event)
    await page.waitForSelector('[data-do="watch:' + event + '"]')
  }
  await page.goto(base + '/?view=gods')
  await page.waitForSelector('.celestial')
  await shot('gods-live')
  await click('.celestial')
  await page.waitForSelector('.divinity')
  await shot('divine-person')
  await cmd('gods')
  assert.doesNotMatch(await page.locator('#panel').innerText(), /sample|demo|experiment/i)
  if (process.env.LIVE_HISTORY) {
    await visit(163, 242)
    await cmd('god:3')
    await page.waitForSelector('.divinity')
    assert.match(await page.locator('#panel').innerText(), /Serreis/)
    await shot('serreis')
    await visit(162, 241)
    await cmd('town:12')
    await page.waitForSelector('.sanctuary')
    await page.locator('.sanctuary').scrollIntoViewIfNeeded()
    await shot('temple')
    await cmd('ledger:12')
    await page.waitForSelector('#plot svg')
    assert.match(await page.locator('#stamp').innerText(), /162/)
  }
  await page.goto(base + '/?study=oracle&year=523&event=1137')
  await page.waitForSelector('#live.now')
  await cmd('gods')
  await page.waitForSelector('.celestial')
  await page.setViewportSize({ width: 390, height: 844 })
  await shot('mobile-heaven')
  await click('.celestial')
  await shot('mobile-numen')
  await page.locator('#time').fill('96')
  await page.waitForTimeout(500)
  await cmd('gods')
  assert.equal(await page.locator('.oracle').count(), 0)
  const records = await (await fetch(base + '/api/events')).json()
  for (const [status, width, height] of [
    ['kept', 1440, 950],
    ['broken', 390, 844],
  ]) {
    const outcome = records.find((e) => e.pact === status && e.actionId && e.rival)
    if (!outcome) continue
    await page.setViewportSize({ width, height })
    await visit(outcome.year, outcome.id)
    if (width < 760 && (await page.locator('.expand[aria-label="Expand panel"]').count()))
      await click('.expand')
    await cmd('god:' + outcome.god)
    const letter = page.locator(
      '.divinity .testimony[data-do="visit:' + outcome.year + ',' + outcome.id + '"]',
    )
    await letter.waitFor()
    assert.ok((await letter.innerText()).includes('Against ' + outcome.rival))
    await letter.scrollIntoViewIfNeeded()
    await shot('letters-' + status)
    await letter.click()
    await page.waitForSelector('[data-do="watch:' + outcome.id + '"]')
    const panel = page.locator('#panel')
    assert.match(await panel.innerText(), /Private letter/i)
    assert.ok((await panel.innerText()).includes(outcome.title))
    assert.equal(await panel.locator('[data-do="event:' + outcome.cause + '"]').count(), 1)
    await shot('promise-' + status)
    await cmd('visit:' + outcome.year + ',' + outcome.actionId)
    await page.waitForSelector('[data-do="watch:' + outcome.actionId + '"]')
    await cmd('event:' + outcome.id)
    await cmd('event:' + outcome.cause)
    await page.waitForSelector('[data-do="watch:' + outcome.cause + '"]')
    assert.match(await panel.innerText(), /promises .* rain at/)
    await cmd('story:' + outcome.cause)
    const chain = page.locator('.sheet ol')
    await chain.waitFor()
    assert.match(await chain.innerText(), /Private letter/)
    await click('.sheet ol [data-do="visit:' + outcome.year + ',' + outcome.actionId + '"]')
    await page.waitForSelector('[data-do="watch:' + outcome.actionId + '"]')
    console.log('Traced', outcome.title)
  }
  const milestone =
    records.find((e) => e.type === 'ambition' && e.kind === 'miracle') ??
    records.find((e) => e.type === 'ambition')
  const finding =
    records.find((e) => e.type === 'evidence' && e.kind === 'accepted' && e.text.includes('Trust')) ??
    records.find((e) => e.type === 'evidence')
  const succession = records.find((e) => e.type === 'birth' && e.predecessor && e.claimant)
  for (const [width, height] of [
    [1440, 950],
    [390, 844],
  ]) {
    await page.setViewportSize({ width, height })
    const open = async (e) => {
      await visit(e.year, e.id)
      if (width < 760 && (await page.locator('.expand[aria-label="Expand panel"]').count()))
        await click('.expand')
    }
    const trace = async (section, e, name) => {
      const link = page.locator(section + ' [data-do="visit:' + e.year + ',' + e.id + '"]')
      await link.scrollIntoViewIfNeeded()
      await shot(name + '-' + width)
      await link.click()
      await page.waitForSelector('[data-do="watch:' + e.id + '"]')
      assert.ok((await page.locator('#panel').innerText()).includes(e.title))
      console.log('Traced', e.title, width)
    }
    if (milestone) {
      await open(milestone)
      await cmd('god:' + milestone.god)
      await trace('.ambition', milestone, 'ambition')
    }
    if (finding) {
      await open(finding)
      await cmd('town:' + finding.site)
      await trace('.sanctuary', finding, 'inquiry')
      await shot('evidence-' + width)
    }
    if (succession) {
      await open(succession)
      await cmd('rite:' + encodeURIComponent(succession.predecessor))
      assert.ok((await page.locator('.relic').innerText()).includes(succession.claimant))
      await trace('.relic', succession, 'succession')
      await cmd('rite:' + encodeURIComponent(succession.predecessor))
      await cmd('visit:' + succession.causeYear + ',' + succession.cause)
      await page.waitForSelector('[data-do="watch:' + succession.cause + '"]')
      await cmd('gods')
      await click('.readings summary')
      assert.ok((await page.locator('.readings').innerText()).includes(succession.predecessor))
      await shot('oracle-' + width)
    }
  }
  assert.deepEqual(errors, [])
  console.log('Passed live, legacy links, birth, shrine, ledger, mobile and historic traversal')
} finally {
  await browser.close()
}

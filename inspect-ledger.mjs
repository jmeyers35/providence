import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
const base = process.env.ATLAS_URL ?? 'http://127.0.0.1:8791'
const browser = await chromium.launch({ channel: 'chrome' })
mkdirSync('artifacts', { recursive: true })
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 930 } })
  const errors = []
  page.setDefaultTimeout(7000)
  page.on('pageerror', (e) => {
    errors.push(e.message)
    console.log(e.message)
  })
  const shot = async (name) => {
    await page.evaluate(() => document.fonts.ready)
    await page.waitForTimeout(220)
    await page.screenshot({ path: 'artifacts/' + name + '.png' })
    assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth), 'Overflow on ' + name)
  }
  const click = (s) => page.locator(s).first().click()
  const ready = () => page.waitForSelector('#plot svg')
  await page.goto(base + '/?view=atlas')
  await page.waitForSelector('#panel .event')
  await click('[data-do="ledger"]')
  await ready()
  await shot('ledger')
  assert.doesNotMatch(await page.locator('body').innerText(), /demo|sample|experiment/i)
  const latest = await page.locator('#stamp').innerText()
  await page.selectOption('#metric', 'pop')
  await page.locator('#plot').press('ArrowLeft')
  assert.notEqual(await page.locator('#stamp').innerText(), latest)
  await click('#reset')
  await page.locator('#plot').hover({ position: { x: 240, y: 100 } })
  assert.notEqual(await page.locator('#stamp').textContent(), latest)
  await page.locator('#plot').click({ position: { x: 260, y: 100 } })
  const stamp = await page.locator('#stamp').textContent()
  await page.mouse.move(80, 50)
  assert.equal(await page.locator('#stamp').textContent(), stamp)
  await click('[data-years="50"]')
  await click('[data-measure="trade"]')
  await page.selectOption('#place', '-1')
  await page.selectOption('#metric', 'toolPrice')
  await click('[data-years="160"]')
  await shot('workshops')
  await page.selectOption('#metric', 'realGdp')
  await page.selectOption('#compare', '-2')
  await page.locator('#plot').press('End')
  await page.locator('#previous').press('Enter')
  const pinned = await page.locator('#plot').getAttribute('aria-valuenow')
  assert.match(await page.locator('#plot').getAttribute('aria-valuetext'), /Real GDP, Whole world.*realm/)
  assert.match(await page.locator('#news .note').first().innerText(), new RegExp(pinned))
  await shot('observatory')
  await click('#records')
  assert.equal(await page.locator('#stamp').textContent(), 'Year ' + pinned)
  const [entry] = await Promise.all([page.waitForEvent('popup'), click('#news .note')])
  await entry.waitForSelector('#panel [data-do^="watch:"]')
  assert.equal(new URL(entry.url()).searchParams.get('year'), pinned)
  await entry.close()
  assert.equal(new URL(page.url()).searchParams.get('until'), latest.match(/\d+/)[0])
  await page.reload()
  await page.waitForSelector('#plot[aria-valuenow]')
  assert.equal(await page.locator('#plot').getAttribute('aria-valuenow'), pinned)
  assert.equal(await page.locator('#compare').inputValue(), '-2')
  assert.equal(await page.locator('#metric').inputValue(), 'realGdp')
  await page.selectOption('#place', '7')
  for (const measure of ['gdp', 'netTrade', 'gini', 'temple', 'wage', 'realWage']) {
    await page.selectOption('#metric', measure)
    assert.equal(await page.locator('#stamp').textContent(), 'Year ' + pinned)
    assert.doesNotMatch(await page.locator('#plot').innerHTML(), /NaN|Infinity/)
  }
  await page.setViewportSize({ width: 390, height: 844 })
  await page.evaluate(() => window.scrollTo(0, 0))
  await shot('mobile-observatory')
  await page.setViewportSize({ width: 1440, height: 930 })
  await page.locator('#heat').scrollIntoViewIfNeeded()
  await shot('winters')
  await click('#heat button:nth-child(3) .bands')
  assert.equal(await page.locator('#metric').inputValue(), 'reserve')
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(base + '/ledger.html?sample=1&town=7&year=249&metric=price')
  await ready()
  assert.equal(new URL(page.url()).search, '')
  assert.match(await page.innerText('#era'), /Live world/i)
  await page.selectOption('#place', '7')
  await shot('mobile-ledger')
  await page.setViewportSize({ width: 320, height: 690 })
  await shot('narrow-ledger')
  const opening = Number((await page.innerText('#archive')).match(/\d+/)[0])
  const end = Number(latest.match(/\d+/)[0])
  if (end > opening) {
    await page.goto(base + '/ledger.html?metric=realGdp&year=' + opening + '&until=' + (opening + 1))
    await ready()
    assert.match(await page.locator('#plot').getAttribute('aria-valuetext'), /no data/)
    assert.ok(await page.locator('#plot .trace').evaluate((path) => path.getTotalLength() > 0))
    await page.locator('#plot').press('ArrowRight')
    assert.doesNotMatch(await page.locator('#plot').getAttribute('aria-valuetext'), /no data/)
  }
  const events = await (
    await page.request.get(base + '/api/events?since=' + Math.max(0, end - 160) + '&until=' + end)
  ).json()
  const loss = events.find((e) => e.kind === 'bankLoss')
  if (loss) {
    await page.goto(
      base +
        '/ledger.html?metric=loss&compare=-1&town=' +
        loss.site +
        '&year=' +
        loss.year +
        '&until=' +
        end,
    )
    await ready()
    const world = await (await page.request.get(base + '/api/world?year=' + loss.year)).json()
    const bank = world.towns[loss.site].market.bank
    assert.equal(
      await page.locator('#reading').evaluate((el) => el.firstChild.textContent.trim()),
      bank.loss.toLocaleString('en-US'),
    )
    await click('#register summary')
    assert.match(await page.innerText('#register'), /Losses this year/)
    const bond = page.locator(`#news .bond[href$="event=${loss.cause}"]`).first()
    const [origin] = await Promise.all([page.waitForEvent('popup'), bond.click()])
    await origin.waitForSelector(`[data-do="watch:${loss.cause}"]`)
    await origin.close()
    assert.equal(await page.locator('#compare').inputValue(), '-1')
    await page.setViewportSize({ width: 1440, height: 930 })
    await page.evaluate(() => window.scrollTo(0, 0))
    await shot('bank-loss')
    assert.match(await page.innerText('#register'), /Losses this year/)
  }
  await page.goto(base + '/ledger.html?until=' + Math.min(80, opening))
  await ready()
  await click('[data-measure="price"]')
  assert.match(await page.locator('#plot').innerText(), /No observations/)
  await click('#plot [data-measure="pop"]')
  await ready()
  await click('#era a')
  await ready()
  assert.match(await page.innerText('#era'), /Live world/i)
  if (process.env.LIVE_HISTORY) {
    await page.setViewportSize({ width: 1440, height: 940 })
    await page.goto(base + '/?year=150&event=195')
    await page.waitForSelector('[data-do="watch:195"]')
    await shot('mali')
    await click('[data-do="ledger:1,150"]')
    await ready()
    await shot('rill')
    assert.match(await page.locator('#news').innerText(), /Mali Crow/)
    await page.goto(base + '/ledger.html?until=150&year=150&town=18&metric=reserve')
    await ready()
    assert.match(await page.locator('#register').innerText(), /753/)
    assert.match(await page.locator('#news').innerText(), /Thalos/)
    await shot('ilia')
  }
  assert.deepEqual(errors, [])
  console.log(
    'Ledger live, legacy links, trade register, atlas and back, pointer, keyboard, comparisons, heatmap, legacy, phone passed',
  )
} finally {
  await browser.close()
}

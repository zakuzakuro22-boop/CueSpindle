import { chromium, firefox, webkit } from 'playwright-core'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
import { once } from 'node:events'

// Serve exactly the six staged assets at a nested path, as on GitHub Pages.
const prefix = '/test-project/'
const files = new Map([
  ['index.html', 'text/html'],
  ['style.css', 'text/css'],
  ['app.js', 'text/javascript'],
  ['cuespindle.global.js', 'text/javascript'],
  ['LICENSE.txt', 'text/plain'],
  ['THIRD_PARTY_NOTICES.txt', 'text/plain'],
])
const server = createServer((req, res) => {
  const name = req.url === prefix ? 'index.html' : req.url?.slice(prefix.length)
  if (!req.url?.startsWith(prefix) || !files.has(name)) {
    res.writeHead(404).end()
    return
  }
  res.writeHead(200, { 'Content-Type': files.get(name) + '; charset=utf-8' })
  res.end(readFileSync('_site/' + name))
})
const engines = {
  chrome: [
    chromium,
    process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' },
  ],
  chromium: [chromium, {}],
  firefox: [firefox, process.env.FIREFOX_PATH ? { executablePath: process.env.FIREFOX_PATH } : {}],
  webkit: [webkit, process.env.WEBKIT_PATH ? { executablePath: process.env.WEBKIT_PATH } : {}],
}
async function exercise(browser, url, hosted) {
  const page = await browser.newPage({ viewport: { width: 1366, height: 930 }, serviceWorkers: 'block' })
  const errors = [],
    remote = []
  page.setDefaultTimeout(10000)
  page.on('pageerror', (err) => errors.push(err.message))
  page.on('response', (r) => {
    if (r.status() >= 400) errors.push(r.status() + ' ' + r.url())
  })
  // WebKit offline emulation also rejects file: navigations on Windows.
  // Allow only local files or the transient loopback test site in each run.
  await page.route('**/*', (route) => {
    const dest = route.request().url()
    if (hosted ? dest.startsWith(url) : dest.startsWith('file:')) return route.continue()
    remote.push(dest)
    return route.abort()
  })
  await page.goto(url)
  const read = async () => JSON.parse(await page.textContent('#data'))
  assert.deepEqual(errors, [])
  assert.equal(await page.textContent('#lost'), '1 件')
  assert.equal(await page.textContent('#kept'), '5 / 5')
  assert.equal((await read()).result.sync[0].targetSpreadMs, '125/3')
  if (process.env.SCREENSHOT_DIR && !hosted)
    await page.screenshot({ path: process.env.SCREENSHOT_DIR + '/demo.png', fullPage: true })
  await page.locator('#threshold').fill('80')
  assert.ok(!(await read()).result.diagnostics.some((d) => d.code === 'TARGET_DRIFT'))
  for (const [scene, code] of [
    ['gap', 'BOUNDARY_MOVED'],
    ['overlap', 'SOURCE_OVERLAP'],
    ['range', 'OUT_OF_RANGE'],
    ['budget', 'INSUFFICIENT_FRAMES'],
  ]) {
    await page.selectOption('#scene', scene)
    assert.ok(
      (await read()).result.diagnostics.some((d) => d.code === code),
      scene,
    )
  }
  await page.selectOption('#to', '60')
  assert.ok((await read()).result.ok)
  await page.click('#reset')
  await page.selectOption('#from', '59.94')
  await page.selectOption('#to', '29.97')
  assert.equal(await page.textContent('#exact'), '60000/1001 → 30000/1001')
  await page.click('#reset')
  await page.locator('summary').first().click()
  assert.equal(await page.locator('tbody tr').count(), 5)
  for (const width of [320, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 850 })
    assert.ok(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      'overflow at ' + width,
    )
    if (width === 390 && process.env.SCREENSHOT_DIR && !hosted)
      await page.screenshot({ path: process.env.SCREENSHOT_DIR + '/phone.png', fullPage: true })
  }

  assert.deepEqual(
    await page.evaluate(() => [
      CueSpindle.normalizeFps('2997e-2'),
      CueSpindle.framesToSeconds(30000, 29.97),
      String(CueSpindle.convertFrame(9007199254740993n, 29.97, 59.94)),
      String(CueSpindle.secondsToFrames('0.4999999999999999999', 1)),
    ]),
    ['30000/1001', '1001', '18014398509481986', '0'],
  )
  if (hosted) {
    for (const [file, notice] of [
      ['THIRD_PARTY_NOTICES.txt', ['Robert Eisele', 'Evan Wallace']],
      ['LICENSE.txt', ['zakuzakuro22-boop']],
    ]) {
      const dest = await page.locator('a[href="./' + file + '"]').evaluate((el) => el.href)
      assert.equal(dest, url + file)
      const response = await page.request.get(dest)
      assert.equal(response.status(), 200)
      const terms = await response.text()
      for (const credit of notice) assert.ok(terms.includes(credit))
    }
  }
  assert.deepEqual(errors, [])
  assert.deepEqual(remote, [])
  await page.close()
}
server.listen(0, '127.0.0.1')
await once(server, 'listening')
try {
  for (const name of (process.env.BROWSERS ?? 'chrome').split(',')) {
    if (!Object.hasOwn(engines, name)) throw new Error('Unknown browser ' + name)
    const [engine, config] = engines[name]
    const browser = await engine.launch({ ...config, headless: true })
    try {
      await exercise(browser, new URL('../demo/index.html', import.meta.url).href, false)
      console.log('PASS', name, browser.version(), 'file demo')
      await exercise(browser, 'http://127.0.0.1:' + server.address().port + prefix, true)
      console.log(
        'PASS',
        name,
        browser.version(),
        'Pages subpath, 5 scenes, 5 widths, no remote page requests',
      )
    } finally {
      await browser.close()
    }
  }
} finally {
  server.close()
}

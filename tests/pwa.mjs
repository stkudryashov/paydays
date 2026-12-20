import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { preview } from 'vite'

// Without an argument, use a real subdirectory on a secure localhost origin.
// A deployment can also be tested with: node tests/pwa.mjs https://user.github.io/paydays/
const remote = process.argv[2] || process.env.PWA_URL
if (remote) {
  assert.equal(new URL(remote).protocol, 'https:')
  assert.ok(remote.endsWith('/'), 'Use the deployed app directory with a trailing slash')
}

const server = remote
  ? null
  : await preview({
      configFile: false,
      base: '/paydays/',
      appType: 'mpa',
      build: { outDir: 'docs' },
      preview: { host: '127.0.0.1', port: 4174 },
    })
const base = remote || server.resolvedUrls.local[0]
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM })
try {
  const context = await browser.newContext({ locale: 'ru-RU' })
  context.setDefaultTimeout(remote ? 45000 : 10000)
  const unexpected = []
  const errors = []
  context.on('request', (req) => {
    if (/^https?:/.test(req.url()) && !req.url().startsWith(base)) unexpected.push(req.url())
  })
  context.on('weberror', (err) => errors.push(err.error().message))
  const page = await context.newPage()
  const response = await page.goto(base)
  assert.equal(response.status(), 200)
  const manifestUrl = await page.locator('link[rel="manifest"]').evaluate((el) => el.href)
  assert.ok(manifestUrl.startsWith(base))
  const manifest = await page.evaluate(async (url) => (await fetch(url)).json(), manifestUrl)
  assert.match(manifest.name, /Оклад/)
  assert.equal(manifest.display, 'standalone')
  assert.equal(new URL(manifest.scope, manifestUrl).href, base)
  const start = new URL(manifest.start_url, manifestUrl).href
  assert.ok(start.startsWith(base))
  for (const size of [192, 512]) {
    const icon = manifest.icons.find(
      (i) => i.sizes === size + 'x' + size && (!i.purpose || i.purpose.includes('any')),
    )
    assert.ok(icon, 'Missing install icon ' + size)
    const src = new URL(icon.src, manifestUrl).href
    assert.ok(src.startsWith(base))
    const dimensions = await page.evaluate(async (url) => {
      const image = new Image()
      image.src = url
      await image.decode()
      return [image.naturalWidth, image.naturalHeight]
    }, src)
    assert.deepEqual(dimensions, [size, size])
  }
  await page.waitForFunction(async () => !!(await navigator.serviceWorker.getRegistration())?.active)
  const scope = await page.evaluate(async () => (await navigator.serviceWorker.ready).scope)
  assert.equal(scope, base)
  const openSettings = (p) => p.getByRole('button', { name: 'Настройки', exact: true }).click()
  const salary = (p) => p.getByLabel(/Месячный оклад/)
  await openSettings(page)
  await salary(page).fill('245100')
  await page.getByRole('button', { name: 'Сохранить настройки' }).click()
  await page.getByRole('dialog').waitFor({ state: 'hidden' })
  await page.reload()
  await openSettings(page)
  assert.equal(await salary(page).inputValue(), '245100')
  await page.close()

  // Use a new page in the same throwaway profile. Verify the service worker
  // serves the navigation so a browser HTTP cache hit cannot pass this test.
  await context.setOffline(true)
  const offline = await context.newPage()
  const navigation = await offline.goto(start)
  assert.equal(navigation.status(), 200)
  assert.ok(navigation.fromServiceWorker())
  await offline.locator('.grid').waitFor()
  await openSettings(offline)
  assert.equal(await salary(offline).inputValue(), '245100')
  await offline.keyboard.press('Escape')
  await offline.getByRole('button', { name: 'За год', exact: true }).click()
  await offline.locator('.annual').waitFor()
  assert.deepEqual(unexpected, [])
  assert.deepEqual(errors, [])
  console.log('Проверены манифест, иконки, область действия, сохранение оклада и запуск без сети', base)
} finally {
  await browser.close()
  server?.httpServer.close()
}

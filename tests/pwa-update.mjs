import { chromium } from 'playwright'
import { readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import assert from 'node:assert/strict'
import { once } from 'node:events'

const docs = new URL('../docs/', import.meta.url)
const types = {
  js: 'text/javascript',
  html: 'text/html',
  css: 'text/css',
  webmanifest: 'application/manifest+json',
  svg: 'image/svg+xml',
  png: 'image/png',
  woff2: 'font/woff2',
}
let revision = 'first'
const server = createServer(async (req, res) => {
  const path = new URL(req.url, 'http://localhost').pathname
  const file = path.slice('/paydays/'.length) || 'index.html'
  if (!path.startsWith('/paydays/') || !/^[a-zA-Z0-9_./-]+$/.test(file) || file.includes('..'))
    return res.writeHead(404).end()
  try {
    let data = await readFile(new URL(file, docs))
    if (file === 'sw.js')
      data = data.toString().replace(/const version = '[^']+'/, "const version = '" + revision + "'")
    if (revision === 'broken' && file === 'index.html') data = 'broken'
    res.writeHead(200, { 'Content-Type': types[file.split('.').pop()], 'Cache-Control': 'no-store' })
    res.end(data)
  } catch {
    res.writeHead(404).end()
  }
})
server.listen(0, '127.0.0.1')
await once(server, 'listening')
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM })
try {
  const page = await browser.newPage({ locale: 'ru-RU' })
  page.setDefaultTimeout(10000)
  await page.goto('http://127.0.0.1:' + server.address().port + '/paydays/')
  await page.waitForFunction(() => !!navigator.serviceWorker.controller)
  await page.getByTitle('Установить приложение').click()
  await page.getByText('Календарь готов к работе без интернета.').waitFor()
  await page.keyboard.press('Escape')
  const settings = page.getByRole('button', { name: 'Настройки', exact: true })
  const salary = page.getByLabel(/Месячный оклад/)
  await settings.click()
  await salary.fill('155750')
  await page.getByRole('button', { name: 'Сохранить настройки' }).click()
  const check = () =>
    page.evaluate(async () => {
      const worker = await navigator.serviceWorker.ready
      const status = new Promise((resolve) => {
        worker.addEventListener(
          'updatefound',
          () => {
            const next = worker.installing
            next.addEventListener('statechange', () => {
              if (['installed', 'redundant'].includes(next.state)) resolve(next.state)
            })
          },
          { once: true },
        )
      })
      await worker.update()
      return status
    })
  revision = 'broken'
  assert.equal(await check(), 'redundant')
  assert.ok((await page.reload()).fromServiceWorker())
  await page.locator('.grid').waitFor()
  revision = 'second'
  assert.equal(await check(), 'installed')
  await page.getByTitle('Обновить приложение').click()
  await Promise.all([page.waitForEvent('load'), page.getByText('Обновить сейчас').click()])
  await settings.click()
  assert.equal(await salary.inputValue(), '155750')
  assert.ok(await page.evaluate(async () => (await caches.keys()).some((k) => k.endsWith(':second'))))
  console.log('Обновление с ошибкой отклонено, новая версия установлена, настройки сохранились.')
} finally {
  await browser.close()
  server.close()
}

import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { preview } from 'vite'
import { readFile } from 'node:fs/promises'
const server = await preview({ preview: { host: '127.0.0.1', port: 4173 } })
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM })
try {
  const page = await browser.newPage({ locale: 'ru-RU', viewport: { width: 1280, height: 800 } })
  page.setDefaultTimeout(5000)
  const errors = []
  page.on('pageerror', (err) => errors.push(err.message))
  const click = (name) => page.getByRole('button', { name, exact: true }).click()
  const modal = page.getByRole('dialog')
  const url = server.resolvedUrls.local[0]
  if (process.env.OFFLINE) {
    await page.route('**/*', (route) =>
      route.request().url() === url
        ? route.fulfill({ path: 'release/Oklad.html', contentType: 'text/html; charset=utf-8' })
        : route.abort(),
    )
  }
  await page.goto(url)
  await click('Пример')
  await page.getByLabel(/Месячный оклад/).fill('250000')
  await page.getByLabel('День зарплаты').selectOption('10')
  await page.getByLabel('День аванса').selectOption('25')
  await click('Сохранить настройки')
  await page.reload()
  await page.locator('.dateButton').click()
  await click('2026')
  await click('Июнь')
  await click('Добавить отпуск')
  await page.getByLabel('Начало отпуска').fill('2026-06-08')
  await page.getByLabel('Оплачиваемых дней').fill('7')
  await page.getByLabel(/Средний дневной/).fill('7000')
  assert.match(await modal.innerText(), /15 июня 2026/)
  assert.match(await modal.innerText(), /4 июня 2026/)
  assert.match(await modal.innerText(), /42\s630/)
  await modal.getByRole('button', { name: 'Добавить отпуск' }).click()
  await page.locator('.chip.vacation').click()
  assert.match(await modal.innerText(), /42\s630/)
  await click('Открыть отпуск')
  await page.getByLabel('Начало отпуска').fill('2026-06-15')
  await click('Сохранить отпуск')
  assert.equal(await page.locator('.ribbon').count(), 7)
  await click('Добавить отпуск')
  await page.getByLabel('Начало отпуска').fill('2026-06-20')
  assert.match(await page.getByRole('alert').innerText(), /пересекаются/)
  await page.keyboard.press('Escape')
  await click('Отпуска')
  await page.getByTitle('Изменить отпуск').click()
  await click('Удалить отпуск')
  await click('Удалить')
  await page.locator('.empty').waitFor()
  await click('За год')
  await click('В календарь')
  const download = page.waitForEvent('download')
  await click('Скачать ICS')
  const ics = await readFile(await (await download).path(), 'utf8')
  assert.match(ics, /BEGIN:VCALENDAR/)
  assert.doesNotMatch(ics, /₽/)
  await page.locator('button.tr').nth(10).click()
  await page.locator('.chip.salary').click()
  assert.match(await modal.innerText(), /ставке 15%/)
  await click('Закрыть')
  await page.getByTitle('Скрыть суммы').click()
  assert.doesNotMatch(await page.locator('main').innerText(), /₽/)
  for (const width of [1440, 1024, 390]) {
    await page.setViewportSize({ width, height: 780 })
    assert.equal(await page.evaluate(() => document.body.scrollWidth), width)
  }
  assert.deepEqual(errors, [])
  console.log('Календарь, отпуск, НДФЛ, сохранение, приватность и экспорт проверены.')
} finally {
  await browser.close()
  server.httpServer.close()
}

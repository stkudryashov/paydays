import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { preview } from 'vite'

const published = process.argv[2]
const server = published
  ? null
  : await preview({
      configFile: false,
      base: '/paydays/',
      build: { outDir: 'docs' },
      preview: { host: '127.0.0.1', port: 4176 },
    })
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM })
try {
  const page = await browser.newPage({ locale: 'ru-RU', viewport: { width: 375, height: 760 } })
  page.setDefaultTimeout(published ? 30000 : 6000)
  const errors = []
  page.on('pageerror', (err) => errors.push(err.message))
  const click = (name) => page.getByRole('button', { name, exact: true }).click()
  const modal = page.getByRole('dialog')
  const date = page.getByLabel('Действует с')
  const salary = page.getByLabel('Новый оклад, ₽')
  const chooseJune = async () => {
    await page.locator('.dateButton').click()
    await click('2026')
    await click('Июнь')
  }
  // Existing local data from 1.0, with no salaryChanges field.
  await page.addInitScript(() => {
    if (localStorage.getItem('oklad-1') === null)
      localStorage.setItem(
        'oklad-1',
        JSON.stringify({
          salary: 210000,
          payDay: 10,
          advanceDay: 25,
          vacations: [{ id: 'a', start: '2026-09-10', days: 7 }],
        }),
      )
  })
  await page.goto(published || server.resolvedUrls.local[0])
  await chooseJune()
  const earlier = await page.locator('.chip.salary').innerText()
  await click('Изменить оклад')
  await date.fill('2026-06-08')
  await salary.fill('252000')
  await click('Добавить изменение')
  await date.last().fill('2026-06-08')
  await salary.last().fill('225000')
  assert.match(await page.getByRole('alert').innerText(), /одну дату/)
  assert.equal(await modal.locator('button.primary').isDisabled(), true)
  await date.last().fill('2026-07-01')
  assert.ok(await modal.evaluate((d) => d.scrollWidth === d.clientWidth))
  await click('Сохранить изменения')
  await page.reload()
  await chooseJune()
  assert.equal(await page.locator('.chip.salary').innerText(), earlier)
  await page.locator('.chip.advance').click()
  const detail = await modal.innerText()
  assert.match(detail, /110\s000/)
  assert.match(detail, /210\s000/)
  assert.match(detail, /252\s000/)
  assert.equal(detail.match(/5 дней/g)?.length, 2)
  await click('Закрыть')
  await page.getByTitle('Следующий месяц').click()
  await page.locator('.chip.salary').click()
  assert.match(await modal.innerText(), /132\s000/)
  await click('Закрыть')
  await page.locator('.salaryMarker').click()
  await salary.last().fill('240000')
  await click('Сохранить настройки')
  assert.match(await page.locator('.profile').innerText(), /240\s000/)
  await click('Настройки')
  await click('Удалить изменение 2')
  await click('Сохранить настройки')
  assert.match(await page.locator('.profile').innerText(), /252\s000/)
  await click('Отпуска')
  assert.match(await page.locator('.leaveItem').innerText(), /10 сентября/)
  assert.deepEqual(errors, [])
  console.log(
    'История оклада, старый профиль, сохранение, две ставки в авансе, выплата за предыдущий месяц, отпуск и правка проверены.',
  )
} finally {
  await browser.close()
  server?.httpServer.close()
}

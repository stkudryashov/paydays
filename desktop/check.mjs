// Run a built renderer or packaged app.asar in the host's Electron.
// A throwaway profile keeps real payroll settings out of the smoke test.
import assert from 'node:assert/strict'
import { mkdtemp, rm, readFile } from 'node:fs/promises'
import path from 'node:path'
import { tmpdir } from 'node:os'
import { _electron as electron } from 'playwright'

const profile = await mkdtemp(path.join(tmpdir(), 'oklad-test-'))
const entry = path.resolve(process.argv[2] ?? '.')
const headless = process.platform === 'linux' ? ['--ozone-platform=headless', '--disable-gpu'] : []

async function openAndCheck(firstRun) {
  const instance = await electron.launch({
    args: [...headless, '--user-data-dir=' + profile, entry],
  })
  try {
    const page = await instance.firstWindow()
    page.setDefaultTimeout(10000)
    const errors = []
    page.on('pageerror', (error) => errors.push(error.message))
    await page.getByRole('button', { name: 'Настройки', exact: true }).click()
    const salary = page.getByLabel(/Месячный оклад/)
    if (firstRun) {
      await salary.fill('249500')
      await page.getByRole('button', { name: 'Сохранить настройки' }).click()
      await page.getByRole('dialog').waitFor({ state: 'hidden' })
      await page.getByRole('button', { name: 'За год' }).click()
      // Electron uses a native save dialog. Route this download to the test profile.
      const csv = path.join(profile, 'calendar.csv')
      await instance.evaluate(({ session }, file) => {
        globalThis.downloadState = new Promise((resolve) => {
          setTimeout(() => resolve('timeout'), 10000).unref()
          session.defaultSession.once('will-download', (_, item) => {
            item.setSavePath(file)
            item.once('done', (_, state) => resolve(state))
          })
        })
      }, csv)
      await page.getByRole('button', { name: 'Скачать CSV' }).click()
      assert.equal(await instance.evaluate(() => globalThis.downloadState), 'completed')
      assert.match(await readFile(csv, 'utf8'), /Дата зачисления;Выплата;.+\r?\n\d{4}-/)
    } else {
      assert.equal(await salary.inputValue(), '249500')
    }
    assert.equal(await page.evaluate(() => typeof window.require), 'undefined')
    assert.deepEqual(errors, [])
  } finally {
    await instance.close()
  }
}

try {
  await openAndCheck(true)
  await openAndCheck(false)
  console.log('Electron запускается, выгрузка CSV работает, настройки сохранены после перезапуска.')
} finally {
  await rm(profile, { force: true, recursive: true, maxRetries: 3 })
}

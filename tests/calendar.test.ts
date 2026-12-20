import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { addDays, dayNote, holidayName, isWorkday } from '../src/calendar.ts'

const expectedWorkdays = {
  2023: [17, 18, 22, 20, 20, 21, 21, 23, 21, 22, 21, 21],
  2024: [17, 20, 20, 21, 20, 19, 23, 22, 21, 23, 21, 21],
  2025: [17, 20, 21, 22, 18, 19, 23, 21, 22, 23, 19, 22],
  2026: [15, 19, 21, 22, 19, 21, 23, 21, 22, 22, 20, 22],
  2027: [15, 19, 22, 22, 19, 21, 22, 22, 22, 21, 20, 22],
}

for (const [year, expected] of Object.entries(expectedWorkdays)) {
  test(`Производственный календарь РФ на ${year} год`, () => {
    const actual = Array<number>(12).fill(0)
    let holidays = 0
    for (let d = `${year}-01-01`; d.startsWith(year); d = addDays(d, 1)) {
      if (isWorkday(d)) actual[Number(d.slice(5, 7)) - 1]++
      if (holidayName(d)) {
        holidays++
        assert.equal(isWorkday(d), false)
      }
    }
    assert.deepEqual(actual, expected)
    assert.equal(holidays, 14)
  })
}

test('Перенесённый выходной засчитывается в отпуск, праздник исключается', () => {
  assert.equal(holidayName('2026-01-07'), 'Рождество Христово')
  assert.equal(holidayName('2026-01-09'), undefined)
  assert.equal(isWorkday('2026-01-09'), false)
  assert.equal(dayNote('2026-01-09'), 'Выходной перенесён с 3 января')
  assert.equal(dayNote('2026-05-11'), 'Выходной перенесён с 9 мая')
  assert.equal(dayNote('2026-05-09'), 'День Победы')
  assert.equal(dayNote('2026-05-12'), undefined)
})

test('Учитываются рабочие субботы и переносы между месяцами', () => {
  assert.equal(isWorkday('2024-04-30'), false)
  assert.equal(isWorkday('2024-11-02'), true)
  assert.equal(isWorkday('2025-11-01'), true)
  assert.equal(isWorkday('2025-11-03'), false)
  assert.equal(isWorkday('2027-02-20'), true)
  assert.equal(dayNote('2027-02-20'), 'Рабочая суббота за 22 февраля')
  assert.equal(isWorkday('2027-02-22'), false)
})

test('Дни отсчитываются через границы месяцев и лет', () => {
  assert.equal(addDays('2024-03-01', -1), '2024-02-29')
  assert.equal(addDays('2025-12-30', 13), '2026-01-12')
  assert.equal(addDays('2026-03-08', 1), '2026-03-09')
})

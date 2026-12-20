import assert from 'node:assert/strict'
import test from 'node:test'
import { isWorkday } from '../src/calendar.ts'
import {
  forecast,
  salaryOn,
  salaryParts,
  vacationEnd,
  taxableParts,
  type Settings,
} from '../src/payroll.ts'

const base: Settings = { salary: 150_000, advanceDay: 25, payDay: 10, vacations: [] }

test('individual salary changes apply on each date worked, including mid-month decreases', () => {
  const salaryChanges = [
    { date: '2026-06-20', salary: 315_000 }, // Saturday
    { date: '2026-06-08', salary: 252_000 },
    { date: '2026-07-01', salary: 400_000 },
    { date: '2026-06-16', salary: 210_000 },
    { date: '2026-06-15', salary: 168_000 },
  ]
  const settings = { ...base, salary: 210_000, salaryChanges }
  assert.equal(salaryOn(settings, '2026-06-07'), 210_000)
  assert.equal(salaryOn(settings, '2026-06-08'), 252_000)
  assert.equal(salaryOn(settings, '2026-06-20'), 315_000)
  assert.equal(salaryOn(settings, '2027-01-01'), 400_000)
  const [advance, balance] = forecast(settings, 2026).filter((p) => p.period === '2026-06')
  assert.deepEqual(salaryParts(settings, advance), [
    { salary: 210_000, days: 5 },
    { salary: 252_000, days: 4 },
    { salary: 168_000, days: 1 },
  ])
  assert.equal(advance.gross, 106_000)
  assert.deepEqual(salaryParts(settings, balance), [
    { salary: 210_000, days: 4 },
    { salary: 315_000, days: 7 },
  ])
  assert.equal(balance.date, '2026-07-10')
  assert.equal(balance.gross, 145_000)
  assert.equal(salaryChanges[0].date, '2026-06-20') // input was not sorted in place
})

test('a change during vacation affects worked days and the next vacation average', () => {
  const settings = {
    ...base,
    salary: 210_000,
    salaryChanges: [{ date: '2026-06-10', salary: 252_000 }],
    vacations: [
      { id: 'a', start: '2026-06-08', days: 7 },
      { id: 'b', start: '2026-07-01', days: 14 },
    ],
  }
  const result = forecast(settings, 2026)
  const [leave, advance, balance] = result.filter((p) => p.period === '2026-06')
  assert.deepEqual(salaryParts(settings, leave), [])
  assert.equal(leave.gross, 50_170.65)
  assert.deepEqual(salaryParts(settings, advance), [{ salary: 210_000, days: 5 }])
  assert.deepEqual(salaryParts(settings, balance), [{ salary: 252_000, days: 11 }])
  assert.equal(advance.gross + balance.gross, 182_000)
  // (11 × 210,000 + 182,000) × 14 / (29.3 × (11 + 23/30))
  assert.equal(result.find((p) => p.vacationId === 'b')?.gross, 101_194.06)
})

test('2024 salary history determines January 2025 leave pay and December balance', () => {
  const settings = {
    ...base,
    salaryChanges: [
      { date: '2024-01-01', salary: 120_000 },
      { date: '2024-07-01', salary: 180_000 },
      { date: '2025-01-01', salary: 300_000 },
    ],
    vacations: [{ id: 'a', start: '2025-01-20', days: 7 }],
  }
  const result = forecast(settings, 2025)
  assert.deepEqual(salaryParts(settings, result[0]), [{ salary: 180_000, days: 11 }])
  assert.equal(result.find((p) => p.vacationId === 'a')?.gross, 35_836.18)
})

test('the monthly balance absorbs the rounding difference after a pay cut', () => {
  const settings = {
    ...base,
    salary: 123_456.78,
    salaryChanges: [{ date: '2026-06-09', salary: 100_000 }],
  }
  const [advance, balance] = forecast(settings, 2026).filter((p) => p.period === '2026-06')
  assert.equal(advance.gross, 54_320.98)
  assert.equal(balance.gross, 52_380.96)
})

test('a raise can cross a tax threshold in the middle of a later payment', () => {
  const settings = {
    ...base,
    salaryChanges: [{ date: '2026-10-01', salary: 500_000 }],
  }
  const result = forecast(settings, 2026)
  const advance = result.find((p) => p.date === '2026-12-25')!
  assert.deepEqual(taxableParts(advance, result), [
    { rate: 13, gross: 50_000 },
    { rate: 15, gross: 200_000 },
  ])
  assert.equal(advance.net, 213_500)
  assert.equal(
    result.reduce((sum, p) => sum + p.tax, 0),
    379_500,
  )
})

test('December balance follows its actual deposit date across New Year', () => {
  const y2025 = forecast(base, 2025)
  assert.equal(y2025[0].period, '2024-12')
  assert.equal(y2025[0].date, '2025-01-10')
  assert.equal(y2025.at(-1)?.scheduled, '2026-01-10')
  assert.equal(y2025.at(-1)?.date, '2025-12-30')
  const y2026 = forecast(base, 2026)
  assert.equal(y2026[0].period, '2026-01')
  assert.deepEqual(y2026[0], {
    date: '2026-01-23',
    scheduled: '2026-01-25',
    kind: 'advance',
    period: '2026-01',
    days: 4,
    gross: 40_000,
    tax: 5_200,
    net: 34_800,
    rate: 13,
  })
  assert.equal(y2026[1].gross, 110_000)
  assert.equal(y2026.at(-1)?.date, '2026-12-30')
  assert.equal(y2026.length, 24)
})

test('salary moves before a long break, or onto a working Saturday', () => {
  assert.equal(forecast(base, 2025).find((p) => p.scheduled === '2025-05-10')?.date, '2025-05-07')
  const y2027 = forecast({ ...base, advanceDay: 23, payDay: 8 }, 2027)
  assert.equal(y2027.find((p) => p.scheduled === '2027-02-23')?.date, '2027-02-20')
  const feb = forecast({ ...base, advanceDay: 30, payDay: 15 }, 2026).find(
    (p) => p.period === '2026-02' && p.kind === 'advance',
  )
  assert.equal(feb?.scheduled, '2026-02-28')
  assert.equal(feb?.date, '2026-02-27')
})

test('only statutory holidays extend leave, including those falling on weekends', () => {
  assert.equal(vacationEnd({ id: 'a', start: '2025-05-01', days: 8 }), '2025-05-10')
  assert.equal(vacationEnd({ id: 'b', start: '2026-03-07', days: 2 }), '2026-03-09')
  assert.equal(vacationEnd({ id: 'c', start: '2026-12-30', days: 3 }), '2027-01-09')
  assert.equal(vacationEnd({ id: 'd', start: '2026-04-14', days: 1 }), '2026-04-14')
})

test('leave pay uses full days, salary uses only workdays, previous leave affects the average', () => {
  const first = { id: 'a', start: '2026-06-08', days: 7 }
  const second = { id: 'b', start: '2026-07-01', days: 14 }
  const result = forecast({ ...base, salary: 210_000, vacations: [second, first] }, 2026)
  assert.equal(vacationEnd(first), '2026-06-15')
  const leave = result.filter((p) => p.kind === 'vacation')
  // Monday start → Thursday payment. 210,000 × 7 / 29.3
  assert.equal(leave[0].date, '2026-06-04')
  assert.equal(leave[0].gross, 50_170.65)
  assert.equal(leave[0].vacationId, 'a')
  assert.equal(result.find((p) => p.date === '2026-06-25')?.gross, 50_000)
  assert.equal(result.find((p) => p.date === '2026-07-10')?.gross, 110_000)
  // (11 × 210,000 + 160,000) × 14 / (29.3 × (11 + 23/30))
  assert.equal(leave[1].gross, 100_300.69)
  assert.equal(leave[1].scheduled, '2026-06-27')
  assert.equal(leave[1].date, '2026-06-26')
})

test('a January vacation can be paid and taxed in December with a manual average', () => {
  const vacation = { id: 'a', start: '2027-01-11', days: 5, average: 7_000.55 }
  const settings = { ...base, salary: 250_000, vacations: [vacation] }
  const payments = forecast(settings, 2026)
  const onLastDay = payments.filter((p) => p.date === '2026-12-30')
  assert.equal(onLastDay.length, 2)
  assert.equal(onLastDay[1].period, '2027-01')
  assert.equal(onLastDay[1].rate, 15)
  assert.equal(onLastDay[1].gross, 35_002.75)
  const next = forecast(settings, 2027)
  assert.equal(next[0].kind, 'salary') // all Jan 1–15 workdays fell on leave
  assert.equal(next[0].rate, 13)
  assert.ok(next.every((p) => p.kind !== 'vacation'))
})

test('a fully unworked reference year falls back to the previous year', () => {
  const vacations = [
    { id: 'a', start: '2025-01-01', days: 351 }, // 365 days less 14 holidays
    { id: 'b', start: '2026-01-16', days: 7 },
  ]
  assert.equal(vacationEnd(vacations[0]), '2025-12-31')
  assert.equal(forecast({ ...base, vacations }, 2025).length, 1) // Dec 2024 balance
  const result = forecast({ ...base, salary: 210_000, vacations }, 2026)
  assert.equal(result.find((p) => p.vacationId === 'b')?.gross, 50_170.65)
})

test('leave pay for early January 2025 uses the December 2024 tax scale', () => {
  const vacations = [{ id: 'a', start: '2025-01-09', days: 7 }]
  for (const [salary, rate] of [
    [250_000, 13],
    [800_000, 15],
  ]) {
    const leave = forecast({ ...base, salary, vacations }, 2024).find((p) => p.vacationId === 'a')
    assert.equal(leave?.date, '2024-12-28')
    assert.equal(leave?.rate, rate)
  }
})

test('the part of a payment above the threshold is taxed at the higher rate', () => {
  const payments = forecast({ ...base, salary: 250_000 }, 2026)
  const october = payments.filter((p) => p.period === '2026-10')
  assert.equal(october[0].rate, 13)
  assert.equal(october[1].rate, 15)
  assert.equal(october[1].tax, 25_000 * 0.13 + 100_000 * 0.15)
})

test('all five tax bands apply cumulatively, reset on 1 January and round to full rubles', () => {
  for (const [salary, tax, rate] of [
    [200_000, 312_000, 13],
    [200_006, 312_011, 15],
    [300_000, 492_000, 15],
    [1_000_000, 1_962_000, 18],
    [2_000_000, 4_202_000, 20],
    [5_000_000, 11_602_000, 22],
  ]) {
    const payments = forecast({ ...base, salary }, 2026)
    assert.equal(payments.at(-1)?.rate, rate)
    assert.equal(
      payments.reduce((sum, p) => sum + p.tax, 0),
      tax,
    )
    assert.equal(
      payments.reduce((sum, p) => sum + Math.round(p.net * 100), 0),
      (12 * salary - tax) * 100,
    )
  }
})

test('split payments preserve kopecks, follow calendar order and land on workdays', () => {
  for (const year of [2025, 2026, 2027]) {
    for (let payDay = 1; payDay <= 15; payDay++) {
      const settings = { ...base, salary: 123_456.78, advanceDay: payDay + 15, payDay }
      const payments = forecast(settings, year)
      let grossKop = 0
      let tax = 0
      for (const [i, p] of payments.entries()) {
        assert.ok(i === 0 || p.date >= payments[i - 1].date)
        assert.ok(isWorkday(p.date) && p.date <= p.scheduled)
        grossKop += Math.round(p.gross * 100)
        tax += p.tax
        assert.equal(tax, Math.round((grossKop * 13) / 10_000))
      }
      for (let month = 1; month <= 11; month++) {
        const parts = payments.filter((p) => p.period === year + '-' + String(month).padStart(2, '0'))
        assert.equal(parts.length, 2)
        assert.equal(
          parts.reduce((sum, p) => sum + Math.round(p.gross * 100), 0),
          12_345_678,
        )
      }
    }
  }
})

test('tax detail shows actual portions even when starting exactly at a threshold', () => {
  const payments = forecast({ ...base, salary: 250_000 }, 2026)
  const p = payments.find((p) => p.period === '2026-10' && p.kind === 'salary')!
  assert.deepEqual(taxableParts(p, payments), [
    { rate: 13, gross: 25000 },
    { rate: 15, gross: 100000 },
  ])
  const exact = forecast({ ...base, salary: 300_000 }, 2026)
  const next = exact.find((p) => p.period === '2026-09' && p.kind === 'advance')!
  assert.deepEqual(taxableParts(next, exact), [{ rate: 15, gross: next.gross }])
})

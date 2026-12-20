import { addDays, holidayName, isWorkday } from './calendar.ts'

/** Dates are local calendar dates (YYYY-MM-DD), money is in rubles. */
export type Vacation = {
  id: string
  start: string
  days: number
  average?: number
}

export type SalaryChange = {
  date: string
  salary: number
}

export type Settings = {
  salary: number
  salaryChanges?: SalaryChange[]
  advanceDay: number
  payDay: number
  vacations: Vacation[]
}

export type Payment = {
  date: string
  scheduled: string
  kind: 'advance' | 'salary' | 'vacation'
  gross: number
  tax: number
  net: number
  /** Month worked or month the vacation starts (YYYY-MM). */
  period: string
  /** Working days paid, or calendar days of leave paid. */
  days: number
  /** Marginal rate on the last kopeck of this payment, in percent. */
  rate: number
  vacationId?: string
}

type Accrual = Omit<Payment, 'net' | 'gross' | 'rate' | 'tax'> & { kopecks: number }

function monthAt(period: string, offset: number): string {
  const year = Number(period.slice(0, 4))
  const month = Number(period.slice(5, 7))
  return new Date(Date.UTC(year, month - 1 + offset, 1)).toISOString().slice(0, 7)
}

function daysInMonth(period: string): number {
  return Number(addDays(monthAt(period, 1) + '-01', -1).slice(-2))
}

function onDay(period: string, day: number): string {
  return period + '-' + String(day).padStart(2, '0')
}

function paymentDate(date: string): string {
  while (!isWorkday(date)) date = addDays(date, -1)
  return date
}

// Art. 120 TK RF excludes statutory holidays, but includes ordinary and
// transferred weekends, even if they make up a long holiday break.
function* paidLeaveDates(v: Vacation) {
  if (!Number.isSafeInteger(v.days) || v.days <= 0) {
    throw new RangeError('Количество дней отпуска должно быть целым и положительным')
  }
  let date = v.start
  for (let count = 0; count < v.days; date = addDays(date, 1)) {
    if (!holidayName(date)) {
      count++
      yield date
    }
  }
}

export function vacationEnd(v: Vacation): string {
  let end = v.start
  for (const date of paidLeaveDates(v)) end = date
  return end
}

/** Gross monthly salary effective on the date worked, regardless of payday. */
export function salaryOn(settings: Settings, date: string): number {
  let latest: SalaryChange | undefined
  for (const change of settings.salaryChanges ?? []) {
    if (change.date <= date && (!latest || change.date >= latest.date)) latest = change
  }
  return latest?.salary ?? settings.salary
}

function leaveDates(settings: Settings) {
  const leave = new Set<string>()
  for (const v of settings.vacations) {
    for (const date of paidLeaveDates(v)) leave.add(date)
  }
  return leave
}

function monthEarnings(period: string, settings: Settings, leave: Set<string>) {
  let norm = 0
  const first: number[] = []
  const second: number[] = []
  let excluded = 0
  const length = daysInMonth(period)
  for (let day = 1; day <= length; day++) {
    const date = onDay(period, day)
    if (leave.has(date)) excluded++
    if (!isWorkday(date)) continue
    norm++
    if (leave.has(date)) continue
    const half = day <= 15 ? first : second
    half.push(salaryOn(settings, date))
  }

  // All days share the same monthly divisor. Round once per accrual, never
  // per workday or per salary change, to preserve kopecks in the balance.
  const sumKop = (rates: number[]) => rates.reduce((sum, rate) => sum + Math.round(rate * 100), 0)
  const firstKop = sumKop(first)
  return {
    length,
    first,
    second,
    grossKop: Math.round((firstKop + sumKop(second)) / norm),
    advanceKop: Math.round(firstKop / norm),
    averageDays: (29.3 * (length - excluded)) / length,
  }
}

/** Number of paid workdays at each monthly salary in the half-month paid. */
export function salaryParts(settings: Settings, payment: Payment): { salary: number; days: number }[] {
  if (payment.kind === 'vacation') return []
  const month = monthEarnings(payment.period, settings, leaveDates(settings))
  const rates = payment.kind === 'advance' ? month.first : month.second
  const counts = new Map<number, number>()
  for (const rate of rates) counts.set(rate, (counts.get(rate) ?? 0) + 1)
  return Array.from(counts, ([salary, days]) => ({ salary, days }))
}

function vacationKop(v: Vacation, earnings: (period: string) => ReturnType<typeof monthEarnings>) {
  if (v.average !== undefined) return Math.round(v.average * v.days * 100)

  // Use wages earned, not deposits. Prior vacation pay and paid leave days
  // are excluded from the numerator and denominator respectively.
  let period = v.start.slice(0, 7)
  let wages = 0
  let days = 0
  let worked = 0
  // If the entire reference period was unworked, move back by a year
  // (п. 6 Положения № 540). The model assumes continuous employment.
  do {
    days = 0
    for (let offset = -12; offset < 0; offset++) {
      const month = earnings(monthAt(period, offset))
      wages += month.grossKop
      worked += month.first.length + month.second.length
      days += month.averageDays
    }
    period = monthAt(period, -12)
  } while (!worked)
  return Math.round((wages * v.days) / days)
}

const taxBands = [
  { ceiling: 2_400_000, rate: 13 },
  { ceiling: 5_000_000, rate: 15 },
  { ceiling: 20_000_000, rate: 18 },
  { ceiling: 50_000_000, rate: 20 },
  { ceiling: Infinity, rate: 22 },
]

// A January 2025 vacation can result in a December 2024 deposit.
const taxBands2024 = [
  { ceiling: 5_000_000, rate: 13 },
  { ceiling: Infinity, rate: 15 },
]

// Compute year-to-date income tax in full rubles. Multiplying kopecks by
// whole percentages before division avoids rounding errors at 50 kopecks.
function incomeTax(incomeKop: number, year: number) {
  let lowerKop = 0
  let total = 0
  for (const { ceiling, rate } of year === 2024 ? taxBands2024 : taxBands) {
    const upperKop = ceiling * 100
    total += (Math.min(incomeKop, upperKop) - lowerKop) * rate
    if (incomeKop <= upperKop) return { tax: Math.round(total / 10_000), rate }
    lowerKop = upperKop
  }
  throw new RangeError('Не удалось рассчитать налоговую базу')
}

/** Payments credited in the given year, regardless of the period worked. */
export function forecast(settings: Settings, year: number): Payment[] {
  const { advanceDay, payDay, vacations } = settings
  const leave = leaveDates(settings)

  const cache = new Map<string, ReturnType<typeof monthEarnings>>()
  function earnings(period: string) {
    let month = cache.get(period)
    if (!month) {
      month = monthEarnings(period, settings, leave)
      cache.set(period, month)
    }
    return month
  }

  const accruals: Accrual[] = []
  // December wages can be paid either side of New Year, depending on the
  // employer's payday and the length of the January break.
  for (let offset = -1; offset <= 11; offset++) {
    const period = monthAt(year + '-01', offset)
    const month = earnings(period)
    const advance = onDay(period, Math.min(advanceDay, month.length))
    const balance = onDay(monthAt(period, 1), payDay)
    accruals.push(
      {
        date: paymentDate(advance),
        scheduled: advance,
        kind: 'advance',
        period,
        days: month.first.length,
        kopecks: month.advanceKop,
      },
      {
        date: paymentDate(balance),
        scheduled: balance,
        kind: 'salary',
        period,
        days: month.second.length,
        kopecks: month.grossKop - month.advanceKop,
      },
    )
  }
  for (const v of vacations) {
    // Keep three complete calendar days between transfer and leave.
    const scheduled = addDays(v.start, -4)
    const date = paymentDate(scheduled)
    if (date.startsWith(String(year))) {
      accruals.push({
        date,
        scheduled,
        kind: 'vacation',
        vacationId: v.id,
        period: v.start.slice(0, 7),
        days: v.days,
        kopecks: vacationKop(v, earnings),
      })
    }
  }

  let incomeKop = 0
  let withheld = 0
  return accruals
    .filter((p) => p.kopecks > 0 && p.date.startsWith(String(year)))
    .sort((a, b) => a.date.localeCompare(b.date))
    .map(({ kopecks, ...payment }) => {
      incomeKop += kopecks
      const { tax: total, rate } = incomeTax(incomeKop, year)
      const tax = total - withheld
      withheld = total
      return { ...payment, gross: kopecks / 100, tax, net: (kopecks - tax * 100) / 100, rate }
    })
}

// Break down a single transfer when it crosses one or more tax thresholds.
export function taxableParts(payment: Payment, yearPayments: Payment[]) {
  const pos = yearPayments.indexOf(payment)
  if (pos < 0) throw new RangeError('Выплата отсутствует в расчёте за год')
  let base = yearPayments.slice(0, pos).reduce((n, p) => n + Math.round(p.gross * 100), 0)
  const end = base + Math.round(payment.gross * 100)
  const result: { rate: number; gross: number }[] = []
  for (const band of payment.date.startsWith('2024') ? taxBands2024 : taxBands) {
    const limit = Math.min(end, band.ceiling * 100)
    if (limit <= base) continue
    result.push({ rate: band.rate, gross: (limit - base) / 100 })
    base = limit
    if (base === end) break
  }
  return result
}

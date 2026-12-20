import { addDays, isWorkday } from './calendar'
import { forecast, vacationEnd, type Payment, type Settings, type Vacation } from './payroll'

export const months = [
  'Январь',
  'Февраль',
  'Март',
  'Апрель',
  'Май',
  'Июнь',
  'Июль',
  'Август',
  'Сентябрь',
  'Октябрь',
  'Ноябрь',
  'Декабрь',
]
export const genitive = [
  'января',
  'февраля',
  'марта',
  'апреля',
  'мая',
  'июня',
  'июля',
  'августа',
  'сентября',
  'октября',
  'ноября',
  'декабря',
]
export const weekdays = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс']
export const kinds = { salary: 'Зарплата', advance: 'Аванс', vacation: 'Отпускные' }
export const years = [2025, 2026, 2027]
export const pad = (n: number) => String(n).padStart(2, '0')
export const getMonth = (date: string) => +date.slice(5, 7) - 1
export const getYear = (date: string) => +date.slice(0, 4)
export const monthName = (period: string) => months[getMonth(period)] + ' ' + getYear(period)
export const monthAt = (year: number, index: number) =>
  new Date(Date.UTC(year, index, 1)).toISOString().slice(0, 7)
export const weekday = (date: string) => (new Date(date).getUTCDay() + 6) % 7
export const dayNum = (date: string) => +date.slice(8)
export const pretty = (date: string, year = false) =>
  dayNum(date) + ' ' + genitive[getMonth(date)] + (year ? ' ' + getYear(date) : '')
export const dayCount = (n: number) =>
  n +
  ' ' +
  (n % 100 >= 11 && n % 100 <= 14
    ? 'дней'
    : n % 10 === 1
      ? 'день'
      : [2, 3, 4].includes(n % 10)
        ? 'дня'
        : 'дней')
export const start = '2025-01'
export const finish = '2027-12'
export const clamp = (month: string) => (month < start ? start : month > finish ? finish : month)
const now = new Date()
export const today = [now.getFullYear(), pad(now.getMonth() + 1), pad(now.getDate())].join('-')
export const current = clamp(today.slice(0, 7))
export const daysOf = (period: string) =>
  Array.from(
    { length: dayNum(addDays(monthAt(getYear(period), getMonth(period) + 1) + '-01', -1)) },
    (_, i) => period + '-' + pad(i + 1),
  )
export const workdays = (period: string) => daysOf(period).filter(isWorkday).length
export const sum = (payments: Payment[], key: 'gross' | 'net' | 'tax' = 'net') =>
  payments.reduce((total, p) => total + Math.round(p[key] * 100), 0) / 100
const format = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 })
const exact = new Intl.NumberFormat('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
export const money = (n: number, round = false) =>
  (round || Number.isInteger(n) ? format.format(Math.round(n)) : exact.format(n)) + '\u00a0₽'
export const storageKey = 'oklad-1'
export type Profile = Settings & { demo?: boolean }
export function initial(): Profile {
  try {
    const saved = localStorage.getItem(storageKey)
    if (saved) return JSON.parse(saved)
  } catch {
    /* Offline storage may be disabled. */
  }
  const monday = addDays(current + '-15', -weekday(current + '-15'))
  return {
    salary: 180000,
    payDay: 7,
    advanceDay: 22,
    demo: true,
    vacations: [{ id: 'sample', start: monday, days: 7 }],
  }
}
export const during = (date: string, v: Vacation) => date >= v.start && date <= vacationEnd(v)
export const leavePayment = (s: Settings, v: Vacation) => {
  const year = getYear(v.start)
  return (
    forecast(s, year).find((p) => p.vacationId === v.id) ??
    forecast(s, year - 1).find((p) => p.vacationId === v.id)
  )
}
export function exportCSV(payments: Payment[], year: number) {
  const rows = [
    [
      'Дата зачисления',
      'Выплата',
      'Месяц начисления',
      'Дни',
      'Начислено, ₽',
      'НДФЛ, ₽',
      'На руки, ₽',
      'Максимальная ставка, %',
    ],
    ...payments.map((p) => [
      p.date,
      kinds[p.kind],
      p.period,
      p.days,
      ...[p.gross, p.tax, p.net].map((n) => n.toFixed(2).replace('.', ',')),
      p.rate,
    ]),
  ]
  saveFile(
    'Оклад-' + year + '.csv',
    '\ufeff' + rows.map((row) => row.join(';')).join('\r\n'),
    'text/csv',
  )
}
export function saveFile(filename: string, data: string, type: string) {
  const link = document.createElement('a')
  link.download = filename
  link.href = URL.createObjectURL(new Blob([data], { type: type + ';charset=utf-8' }))
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 10000)
}

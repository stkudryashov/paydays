// ISO calendar dates, without a time of day. UTC avoids shifts in local time
// zones and when the computer changes between summer and winter time.
export function addDays(date: string, n: number): string {
  const d = new Date(date)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

const holidays = new Map([
  ['01-01', 'Новогодние каникулы'],
  ['01-02', 'Новогодние каникулы'],
  ['01-03', 'Новогодние каникулы'],
  ['01-04', 'Новогодние каникулы'],
  ['01-05', 'Новогодние каникулы'],
  ['01-06', 'Новогодние каникулы'],
  ['01-07', 'Рождество Христово'],
  ['01-08', 'Новогодние каникулы'],
  ['02-23', 'День защитника Отечества'],
  ['03-08', 'Международный женский день'],
  ['05-01', 'Праздник Весны и Труда'],
  ['05-09', 'День Победы'],
  ['06-12', 'День России'],
  ['11-04', 'День народного единства'],
])

// Only statutory holidays are excluded from annual leave (ст. 112, 120 ТК РФ).
export function holidayName(date: string): string | undefined {
  return holidays.get(date.slice(5))
}

// Original weekend → additional day off. Includes automatic transfers under
// ст. 112 ТК РФ and the annual government decrees listed in docs/calendar.md.
const transfers = [
  ['2023-01-01', '2023-02-24'],
  ['2023-01-08', '2023-05-08'],
  ['2023-11-04', '2023-11-06'],

  ['2024-01-06', '2024-05-10'],
  ['2024-01-07', '2024-12-31'],
  ['2024-04-27', '2024-04-29'],
  ['2024-11-02', '2024-04-30'],
  ['2024-12-28', '2024-12-30'],

  ['2025-01-04', '2025-05-02'],
  ['2025-01-05', '2025-12-31'],
  ['2025-02-23', '2025-05-08'],
  ['2025-03-08', '2025-06-13'],
  ['2025-11-01', '2025-11-03'],

  ['2026-01-03', '2026-01-09'],
  ['2026-01-04', '2026-12-31'],
  ['2026-03-08', '2026-03-09'],
  ['2026-05-09', '2026-05-11'],

  ['2027-01-02', '2027-11-05'],
  ['2027-01-03', '2027-12-31'],
  ['2027-02-20', '2027-02-22'],
  ['2027-05-01', '2027-05-03'],
  ['2027-05-09', '2027-05-10'],
  ['2027-06-12', '2027-06-14'],
] as const

const extraDaysOff = new Map<string, string>()
const workingSaturdays = new Map<string, string>()
for (const [from, to] of transfers) {
  extraDaysOff.set(to, from)
  if (!holidayName(from)) workingSaturdays.set(from, to)
}

export function isWorkday(date: string): boolean {
  if (holidayName(date) || extraDaysOff.has(date)) return false
  if (workingSaturdays.has(date)) return true
  const day = new Date(date).getUTCDay()
  return day >= 1 && day <= 5
}

const shortDate = new Intl.DateTimeFormat('ru-RU', {
  timeZone: 'UTC',
  day: 'numeric',
  month: 'long',
})

export function dayNote(date: string): string | undefined {
  const from = extraDaysOff.get(date)
  if (from) return `Выходной перенесён с ${shortDate.format(new Date(from))}`
  const to = workingSaturdays.get(date)
  if (to) return `Рабочая суббота за ${shortDate.format(new Date(to))}`
  return holidayName(date)
}

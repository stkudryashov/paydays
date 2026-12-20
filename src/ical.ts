import { addDays } from './calendar.ts'
import type { Payment } from './payroll.ts'

const names = { salary: 'Зарплата', advance: 'Аванс', vacation: 'Отпускные' }
const rubles = new Intl.NumberFormat('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const utf8 = new TextEncoder()
const loadedAt = new Date()

// RFC 5545 §3.1 counts bytes, including the space opening a continuation line.
function fold(line: string): string {
  let result = ''
  let bytes = 0
  for (const point of line) {
    const length = utf8.encode(point).length
    if (bytes + length > 75) {
      result += '\r\n '
      bytes = 1
    }
    result += point
    bytes += length
  }
  return result
}

export function calendarFile(
  payments: Payment[],
  includeAmounts: boolean,
  generatedAt = loadedAt,
): string {
  const stamp = generatedAt.toISOString().replace(/[-:]|\.\d{3}/g, '')
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Oklad//Paydays 1.0//RU',
    'CALSCALE:GREGORIAN',
  ]
  const counts = new Map<string, number>()
  for (const p of payments) {
    // Identify each accrual independently of its date shift or the visibility of its amount.
    const key = p.kind + '-' + encodeURIComponent(p.vacationId ?? p.period)
    const n = (counts.get(key) ?? 0) + 1
    counts.set(key, n)
    const net = includeAmounts ? ' · ' + rubles.format(p.net).replace(',', '\\,') + '\u00a0₽' : ''
    lines.push(
      'BEGIN:VEVENT',
      'UID:' + key + '-' + n + '@oklad.local',
      'DTSTAMP:' + stamp,
      'DTSTART;VALUE=DATE:' + p.date.replaceAll('-', ''),
      'DTEND;VALUE=DATE:' + addDays(p.date, 1).replaceAll('-', ''),
      'SUMMARY:' + names[p.kind] + net,
      'TRANSP:TRANSPARENT',
      'CLASS:PRIVATE',
      'END:VEVENT',
    )
  }
  lines.push('END:VCALENDAR')
  return lines.map(fold).join('\r\n') + '\r\n'
}

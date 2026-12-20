import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { calendarFile } from '../src/ical.ts'
import { forecast, type Payment } from '../src/payroll.ts'

const stamp = new Date('2026-02-03T04:05:06.789Z')
const payments = forecast(
  {
    salary: 180000,
    payDay: 7,
    advanceDay: 22,
    vacations: [{ id: 'a', start: '2027-01-11', days: 7 }],
  },
  2026,
)

test('iCalendar uses actual deposit dates, exclusive ends and one event per payment', () => {
  const file = calendarFile(payments, true, stamp)
  assert.ok(file.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0\r\n'))
  assert.ok(file.endsWith('END:VCALENDAR\r\n'))
  assert.equal(file.match(/BEGIN:VEVENT/g)?.length, payments.length)
  assert.equal(file.match(/DTSTAMP:20260203T040506Z/g)?.length, payments.length)
  assert.equal(file.match(/DTSTART;VALUE=DATE:20261230\r\nDTEND;VALUE=DATE:20261231/g)?.length, 2)
  assert.ok(file.includes('SUMMARY:Отпускные · 37\u00a0413\\,41\u00a0₽'))
  assert.ok(!file.includes('20270107'))
})

test('amounts can be omitted without losing stable event IDs', () => {
  const show = calendarFile(payments, true)
  const hide = calendarFile(payments, false)
  assert.doesNotMatch(hide, /₽|SUMMARY:.*\d/)
  assert.match(hide, /SUMMARY:Аванс\r\n/)
  assert.deepEqual(hide.match(/^UID:.+/gm), show.match(/^UID:.+/gm))
  assert.equal(new Set(hide.match(/^UID:.+/gm)).size, payments.length)
})

test('escaped UTF-8 data round-trips through folded lines of 75 octets or fewer', () => {
  const long: Payment = {
    ...payments[0],
    vacationId: 'проверка'.repeat(8),
    kind: 'vacation',
    net: 123456789012345.67,
  }
  const file = calendarFile([long], true)
  for (const line of file.split('\r\n')) assert.ok(Buffer.byteLength(line) <= 75)
  const text = file.replaceAll('\r\n ', '')
  assert.ok(text.includes(encodeURIComponent(long.vacationId!)))
  assert.ok(text.includes('\\,67\u00a0₽'))
})

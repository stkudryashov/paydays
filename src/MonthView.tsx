import {
  Eye,
  EyeOff,
  TreePalm,
  ChevronRight,
  Pencil,
  SlidersHorizontal,
  TrendingUp,
  TrendingDown,
} from 'lucide-react'
import { addDays, dayNote, holidayName, isWorkday } from './calendar'
import { salaryOn, vacationEnd, type Vacation, type Payment } from './payroll'
import {
  daysOf,
  dayNum,
  pretty,
  weekdays,
  weekday,
  today,
  type Profile,
  kinds,
  money,
  sum,
  during,
  workdays,
  dayCount,
} from './model'
import { PaymentRow } from './ui'

type Props = {
  s: Profile
  period: string
  payments: Payment[]
  hidden: boolean
  toggle: () => void
  pay: (p: Payment) => void
  edit: (date: string, v?: Vacation) => void
  settings: () => void
}

export function Calendar({ s, period, payments, hidden, toggle, pay, edit, settings }: Props) {
  const first = period + '-01'
  const month = daysOf(period)
  const endSalary = salaryOn(s, month.at(-1)!)
  const changes = s.salaryChanges?.filter((c) => c.date.startsWith(period)) ?? []
  const offset = weekday(first)
  const rows = Math.ceil((offset + month.length) / 7)
  const grid = Array.from({ length: rows * 7 }, (_, i) => addDays(first, i - offset))
  const net = sum(payments)
  const total = (n: number) => (hidden ? '•••••' : money(n, true))
  const work = workdays(period)
  const worked = month.filter((d) => isWorkday(d) && !s.vacations.some((v) => during(d, v))).length
  return (
    <>
      <div className="layout">
        <section className="card month">
          <div className="week">
            {weekdays.map((d) => (
              <span key={d}>{d}</span>
            ))}
          </div>
          <div className={'grid rows' + rows}>
            {grid.map((date, i) => {
              const outside = !date.startsWith(period)
              const note = dayNote(date)
              const change = changes.find((c) => c.date === date)
              const UpOrDown =
                change && change.salary < salaryOn(s, addDays(date, -1)) ? TrendingDown : TrendingUp
              const holiday = holidayName(date)
              const v = outside ? undefined : s.vacations.find((v) => during(date, v))
              const ps = outside ? [] : payments.filter((p) => p.date === date)
              const dayTitle = pretty(date, true) + (note ? ' · ' + note : '')
              const starts = v && (date === v.start || i % 7 === 0 || date === first)
              const ends = v && (date === vacationEnd(v) || i % 7 === 6 || date === month.at(-1))
              return (
                <div
                  key={date}
                  className={[
                    'day',
                    outside ? 'outside' : '',
                    !isWorkday(date) ? 'rest' : '',
                    date === today ? 'today' : '',
                  ].join(' ')}
                >
                  <button
                    className="dayTarget"
                    title={outside ? undefined : dayTitle}
                    aria-label={dayTitle}
                    disabled={outside}
                    onClick={() => edit(date, v)}
                  >
                    <span>{dayNum(date)}</span>
                    {!outside && note && <i />}
                  </button>
                  {change && (
                    <button
                      className="salaryMarker"
                      onClick={settings}
                      aria-label={'Изменение оклада с ' + pretty(date)}
                      title={'Оклад с ' + pretty(date) + ' · ' + total(change.salary)}
                    >
                      <UpOrDown size={16} />
                    </button>
                  )}
                  {ps.length > 0 && (
                    <div className={'chips ' + (ps.length > 1 ? 'multi' : '')}>
                      {ps.map((p, j) => (
                        <button
                          key={j}
                          className={'chip ' + p.kind}
                          onClick={() => pay(p)}
                          title={kinds[p.kind] + (hidden ? '' : ' · ' + money(p.net))}
                        >
                          <span>{kinds[p.kind]}</span>
                          <b className={p.net > 999999 ? 'big' : ''}>{total(p.net)}</b>
                        </button>
                      ))}
                    </div>
                  )}
                  {v && (
                    <button
                      aria-label={'Отпуск с ' + pretty(v.start) + ' по ' + pretty(vacationEnd(v))}
                      className={
                        'ribbon ' +
                        (starts ? 'starts ' : '') +
                        (ends ? 'ends ' : '') +
                        (holiday ? 'holiday' : '')
                      }
                      title={'Отпуск · ' + pretty(v.start) + ' — ' + pretty(vacationEnd(v))}
                      onClick={() => edit(date, v)}
                    >
                      {starts && (
                        <>
                          <TreePalm size={15} />
                          Отпуск
                        </>
                      )}
                    </button>
                  )}
                </div>
              )
            })}
          </div>
          <footer className="legend">
            {Object.entries(kinds).map(([k, name]) => (
              <span key={k} className={k}>
                {name}
              </span>
            ))}
            <span className="leave">Отпуск</span>
            <span className="off">Праздники и выходные</span>
          </footer>
        </section>
        <aside>
          <div className="hero">
            <div className="heroTitle">
              На руки за месяц
              <button
                className="icon"
                title={hidden ? 'Показать суммы' : 'Скрыть суммы'}
                onClick={toggle}
              >
                {hidden ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
              {s.demo && (
                <button onClick={settings} className="demo">
                  <Pencil size={12} />
                  Пример
                </button>
              )}
            </div>
            <div
              className={'heroTotal ' + (net >= 10000000 ? 'huge' : '')}
              title={hidden ? undefined : money(net)}
            >
              {total(net)}
            </div>
            <dl>
              <dt>Начислено</dt>
              <dd>{total(sum(payments, 'gross'))}</dd>
              <dt>НДФЛ</dt>
              <dd>{total(sum(payments, 'tax'))}</dd>
            </dl>
          </div>
          <section className="card schedule">
            <h2>
              Выплаты за месяц <span>{payments.length}</span>
            </h2>
            {payments.map((p, i) => (
              <PaymentRow key={i} open={() => pay(p)} p={p} hidden={hidden} />
            ))}
            {!payments.length && <p>В этом месяце поступлений по графику нет.</p>}
          </section>
          <button className="card profile" onClick={settings}>
            <SlidersHorizontal size={19} />
            <span>
              Условия расчёта
              <small>
                Оклад {total(endSalary)}
                {changes.length ? ' с ' + pretty(changes.at(-1)!.date) : ''} · {s.payDay} и{' '}
                {s.advanceDay} числа
              </small>
            </span>
            <ChevronRight size={17} />
          </button>
        </aside>
      </div>
      <div className="caption">
        <span>
          По календарю РФ · {work} раб. дн. · {month.length - work} вых.
          {worked !== work ? ' · Отработано ' + dayCount(worked) : ''}
        </span>
        <span>Суммы округлены до рубля</span>
      </div>
    </>
  )
}

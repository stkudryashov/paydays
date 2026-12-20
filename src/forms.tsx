import { useState } from 'react'
import { Info, Plus, Trash2 } from 'lucide-react'
import { addDays, dayNote, isWorkday } from './calendar'
import { salaryOn, vacationEnd, type Vacation } from './payroll'
import { type Profile, dayCount, start, finish, leavePayment, pretty, money, during } from './model'

type Props = { s: Profile; save: (next: Profile, go?: string) => void }
function otherVacations(s: Profile, id?: string) {
  return s.vacations.filter((v) => v.id !== id && v.id !== 'sample')
}

type Draft = { date: string; value: string; key: number }

function blankChange(period: string, rows: Draft[], key: number): Draft {
  const first = period + '-01'
  return { date: rows.some((r) => r.date === first) ? '' : first, value: '', key }
}

export function Preferences({ s, save, period, quick }: Props & { period: string; quick: boolean }) {
  const [salary, setSalary] = useState(String(s.salary))
  const [pay, setPay] = useState(s.payDay)
  const [advance, setAdvance] = useState(s.advanceDay)
  const [rows, setRows] = useState<Draft[]>(() => {
    const saved = (s.salaryChanges ?? []).map((c, key) => ({
      date: c.date,
      value: String(c.salary),
      key,
    }))
    return quick && !saved.some((r) => r.date.startsWith(period))
      ? [...saved, blankChange(period, saved, saved.length)]
      : saved
  })
  const duplicate = rows.some((r, i) => r.date && rows.findIndex((other) => other.date === r.date) !== i)
  const changes = rows
    .map(({ date, value }) => ({ date, salary: +value }))
    .sort((a, b) => a.date.localeCompare(b.date))
  const update = (key: number, patch: Partial<Draft>) =>
    setRows(rows.map((r) => (r.key === key ? { ...r, ...patch } : r)))
  const valid =
    +salary > 0 &&
    !duplicate &&
    rows.every(
      (r) =>
        r.date >= '2024-01-01' && r.date <= finish + '-31' && +r.value >= 1 && +r.value <= 100000000,
    )
  const last = rows.at(-1)
  const changed = rows.findLast(
    (r) => r.date !== s.salaryChanges?.[r.key]?.date || +r.value !== s.salaryChanges?.[r.key]?.salary,
  )
  const past = !!changed && changed.date.slice(0, 7) < start
  const proposed = { ...s, salary: +salary, salaryChanges: changes }
  const before = changed && valid ? salaryOn(proposed, addDays(changed.date, -1)) : 0
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        if (!valid) return
        save(
          {
            salary: +salary,
            salaryChanges: changes,
            payDay: pay,
            advanceDay: advance,
            vacations: otherVacations(s),
          },
          quick && changed && !past ? changed.date.slice(0, 7) : undefined,
        )
      }}
    >
      <label>
        Месячный оклад до НДФЛ, ₽
        <input
          type="number"
          step="0.01"
          min="1"
          max="100000000"
          value={salary}
          onChange={(e) => setSalary(e.target.value)}
          required
        />
      </label>
      <small className="salaryHint">Исходный оклад действует до первого изменения.</small>
      <section className="salaryHistory">
        <h3>История оклада</h3>
        {rows.map((r, i) => (
          <div className="salaryLine" key={r.key}>
            <label>
              Действует с
              <input
                type="date"
                min="2024-01-01"
                max={finish + '-31'}
                value={r.date}
                onChange={(e) => update(r.key, { date: e.target.value })}
                required
              />
            </label>
            <label>
              Новый оклад, ₽
              <input
                type="number"
                step="0.01"
                min="1"
                max="100000000"
                placeholder="До НДФЛ"
                autoFocus={!r.value && i === rows.length - 1}
                required
                value={r.value}
                onChange={(e) => update(r.key, { value: e.target.value })}
              />
            </label>
            <button
              type="button"
              className="icon"
              title="Удалить изменение"
              aria-label={'Удалить изменение ' + (i + 1)}
              onClick={() => setRows(rows.filter((x) => x.key !== r.key))}
            >
              <Trash2 size={17} />
            </button>
          </div>
        ))}
        {duplicate && (
          <p className="warn" role="alert">
            На одну дату можно указать только один оклад.
          </p>
        )}
        {changed && valid && (
          <div className="salaryDiff">
            <small>С {pretty(changed.date, true)}</small>
            <b>
              {money(before)} → {money(+changed.value)}
            </b>
          </div>
        )}
        <button
          type="button"
          className="addSalary"
          onClick={() => setRows([...rows, blankChange(period, rows, (last?.key ?? -1) + 1)])}
        >
          <Plus size={17} />
          Добавить изменение
        </button>
      </section>
      {quick ? (
        <small>
          Укажите дату и сумму до НДФЛ. Каждый рабочий день считается по действующему окладу. Для общей
          индексации введите средний заработок из бухгалтерии при добавлении отпуска.
        </small>
      ) : (
        <>
          <div className="pair">
            <label>
              День зарплаты
              <select value={pay} onChange={(e) => setPay(+e.target.value)}>
                {Array.from({ length: 15 }, (_, i) => (
                  <option key={i} value={i + 1}>
                    {i + 1}-е число
                  </option>
                ))}
              </select>
            </label>
            <label>
              День аванса
              <select value={advance} onChange={(e) => setAdvance(+e.target.value)}>
                {Array.from({ length: 15 }, (_, i) => (
                  <option key={i} value={i + 16}>
                    {i + 16}-е число
                  </option>
                ))}
              </select>
            </label>
          </div>
          {advance - pay !== 15 && (
            <p className="warn">
              Проверьте даты по договору. По ст. 136 ТК РФ выплаты должны проходить не реже чем каждые
              полмесяца.
            </p>
          )}
          <p>
            Даты выплат применяются ко всем месяцам. В выходные и праздники выплата переносится на
            предыдущий рабочий день.
          </p>
          <p>
            Пятидневка, один работодатель, налоговый резидент РФ. НДФЛ рассчитывается автоматически по
            шкале от 13 до 22% без вычетов.
          </p>
        </>
      )}
      {s.demo && (
        <p className="note">
          <Info size={19} />
          После сохранения настроек отпуск из примера исчезнет.
        </p>
      )}
      <button className="primary wide" disabled={duplicate}>
        {quick ? 'Сохранить изменения' : 'Сохранить настройки'}
      </button>
    </form>
  )
}

export function LeaveForm({ s, save, date, existing }: { date: string; existing?: Vacation } & Props) {
  const [from, setFrom] = useState(date)
  const [days, setDays] = useState(String(existing?.days ?? 14))
  const [average, setAverage] = useState(existing?.average?.toString() ?? '')
  const [confirm, setConfirm] = useState(false)
  const others = otherVacations(s, existing?.id)
  const v: Vacation = {
    start: from,
    days: +days,
    average: average ? +average : undefined,
    id: existing?.id === 'sample' || !existing ? 'new' : existing.id,
  }
  const valid =
    from >= start + '-01' &&
    from <= finish + '-31' &&
    Number.isInteger(+days) &&
    +days > 0 &&
    +days <= 365 &&
    (!average || (+average > 0 && +average <= 10000000))
  const end = valid ? vacationEnd(v) : ''
  const error = !valid
    ? 'Укажите дату в 2025–2027 годах и от 1 до 365 оплачиваемых дней.'
    : end > finish + '-31'
      ? 'Дата окончания выходит за пределы календаря 2025–2027 годов.'
      : others.some((x) => during(from, x) || during(x.start, v))
        ? 'Даты пересекаются с другим отпуском.'
        : ''
  const updated = { ...s, demo: false, vacations: [...others, v] }
  const payment = !error && leavePayment(updated, v)
  if (confirm)
    return (
      <>
        <p>Удалить отпуск с {pretty(date, true)}? Календарь выплат и налог будут пересчитаны.</p>
        <div className="pair">
          <button className="secondary" onClick={() => setConfirm(false)}>
            Отмена
          </button>
          <button className="danger" onClick={() => save({ ...s, demo: false, vacations: others })}>
            Удалить
          </button>
        </div>
      </>
    )
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        if (error) return
        if (v.id === 'new') v.id = crypto.randomUUID()
        save(updated, from.slice(0, 7))
      }}
    >
      <div className="pair">
        <label>
          Начало отпуска
          <input
            type="date"
            min={start + '-01'}
            max={finish + '-31'}
            value={from}
            required
            onChange={(e) => setFrom(e.target.value)}
          />
        </label>
        <label>
          Оплачиваемых дней
          <input
            type="number"
            min={1}
            max={365}
            value={days}
            required
            onChange={(e) => setDays(e.target.value)}
          />
        </label>
      </div>
      <label>
        Средний дневной заработок до НДФЛ, ₽
        <input
          placeholder="Рассчитать автоматически"
          type="number"
          min="0.01"
          max="10000000"
          step="0.01"
          value={average}
          onChange={(e) => setAverage(e.target.value)}
        />
      </label>
      <small>
        Если поле пустое, учитываем оклад и его изменения за 12 предыдущих месяцев. Праздники по ст. 112
        ТК РФ не расходуют дни отпуска.
      </small>
      {dayNote(from) && (
        <p className="note">
          <Info size={18} />
          {dayNote(from)} · {isWorkday(from) ? 'рабочий день' : 'выходной'}
        </p>
      )}
      {error ? (
        <p role="alert" className="warn">
          {error}
        </p>
      ) : (
        <dl className="preview">
          <dt>Последний день</dt>
          <dd>{pretty(end, true)}</dd>
          {payment && (
            <>
              <dt>Выплата отпускных</dt>
              <dd>{pretty(payment.date, true)}</dd>
              <dt>На руки за {dayCount(v.days)}</dt>
              <dd>{money(payment.net)}</dd>
            </>
          )}
        </dl>
      )}
      {s.demo && <small>Расчёт с окладом {money(s.salary)}. Сохранённый отпуск заменит пример.</small>}
      <div className="actions">
        {existing && (
          <button
            className="secondary"
            type="button"
            onClick={() => setConfirm(true)}
            aria-label="Удалить отпуск"
          >
            <Trash2 size={18} />
          </button>
        )}
        <button className="primary wide" disabled={!!error}>
          {existing ? 'Сохранить отпуск' : 'Добавить отпуск'}
        </button>
      </div>
    </form>
  )
}

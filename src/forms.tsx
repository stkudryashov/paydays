import { useState } from 'react'
import { Info, Trash2 } from 'lucide-react'
import { dayNote, isWorkday } from './calendar'
import { vacationEnd, type Vacation } from './payroll'
import { type Profile, dayCount, start, finish, leavePayment, pretty, money, during } from './model'

type Props = { s: Profile; save: (next: Profile, go?: string) => void }
function otherVacations(s: Profile, id?: string) {
  return s.vacations.filter((v) => v.id !== id && v.id !== 'sample')
}

export function Preferences({ s, save }: Props) {
  const [salary, setSalary] = useState(String(s.salary))
  const [pay, setPay] = useState(s.payDay)
  const [advance, setAdvance] = useState(s.advanceDay)
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        save({ salary: +salary, payDay: pay, advanceDay: advance, vacations: otherVacations(s) })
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
        Условия применяются ко всем месяцам. В выходные и праздники выплата переносится на предыдущий
        рабочий день.
      </p>
      <p>
        Пятидневка, один работодатель, налоговый резидент РФ. НДФЛ рассчитывается автоматически по шкале
        от 13 до 22% без вычетов.
      </p>
      {s.demo && (
        <p className="note">
          <Info size={19} />
          После сохранения настроек отпуск из примера исчезнет.
        </p>
      )}
      <button className="primary wide">Сохранить настройки</button>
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
        Если поле пустое, используем заработок за 12 предыдущих месяцев. Праздники по ст. 112 ТК РФ не
        расходуют дни отпуска.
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

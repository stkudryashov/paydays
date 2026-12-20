import { useEffect, useRef, type ReactNode } from 'react'
import { Wallet, Banknote, TreePalm, X, ChevronRight, CalendarClock } from 'lucide-react'
import { salaryParts, taxableParts, type Payment, type Settings } from './payroll'
import { dayCount, kinds, pretty, weekday, weekdays, workdays, monthName, money } from './model'
import { dayNote } from './calendar'

export function Modal({
  title,
  close,
  children,
}: {
  title: string
  close: () => void
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current!
    d.showModal()
    return () => d.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div className="dialogBody">
        <div className="between">
          <h2>{title}</h2>
          <button className="icon" aria-label="Закрыть" onClick={close}>
            <X size={21} />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}

export function PaymentRow({ p, hidden, open }: { p: Payment; hidden: boolean; open: () => void }) {
  const Icon = { salary: Wallet, advance: Banknote, vacation: TreePalm }[p.kind]
  return (
    <button className="payRow" onClick={open}>
      <span className={'payIcon ' + p.kind}>
        <Icon size={20} />
      </span>
      <span className="rowInfo">
        <b>{kinds[p.kind]}</b>
        <small>
          {pretty(p.date)}, {weekdays[weekday(p.date)].toLowerCase()}
        </small>
      </span>
      <b>{hidden ? '•••••' : money(p.net, true)}</b>
      <ChevronRight size={16} />
    </button>
  )
}

export function Detail({
  p,
  all,
  edit,
  s,
}: {
  s: Settings
  p: Payment
  all: Payment[]
  edit: () => void
}) {
  const vac = p.kind === 'vacation'
  const shift = p.scheduled !== p.date
  const parts = taxableParts(p, all)
  const wages = vac ? [] : salaryParts(s, p)
  return (
    <>
      <div className={'detailSum ' + p.kind}>
        <span>{pretty(p.date, true)} • на руки</span>
        <h2>{money(p.net)}</h2>
      </div>
      <dl>
        <dt>За период</dt>
        <dd>{monthName(p.period)}</dd>
        <dt>{vac ? 'Оплачено' : 'Рабочие дни'}</dt>
        <dd>{vac ? dayCount(p.days) : p.days + ' из ' + workdays(p.period)}</dd>
        {wages.map((part) => (
          <div className="flat part" key={part.salary}>
            <dt>Оклад {money(part.salary)}</dt>
            <dd>{dayCount(part.days)}</dd>
          </div>
        ))}
        {vac && (
          <>
            <dt>Средний дневной заработок</dt>
            <dd>{money(Math.round((p.gross * 100) / p.days) / 100)}</dd>
          </>
        )}
        <dt>Начислено</dt>
        <dd>{money(p.gross)}</dd>
        {parts.length > 1 &&
          parts.map((part) => (
            <div className="flat part" key={part.rate}>
              <dt>Облагается по ставке {part.rate}%</dt>
              <dd>{money(part.gross)}</dd>
            </div>
          ))}
        <dt>НДФЛ{parts.length === 1 ? ' · ' + parts[0].rate + '%' : ''}</dt>
        <dd>−{money(p.tax)}</dd>
      </dl>
      {shift && (
        <p className="note">
          <CalendarClock size={20} />
          <span>
            Выплата перенесена с {pretty(p.scheduled, true)} на предыдущий рабочий день.{' '}
            {dayNote(p.scheduled) || 'Дата по графику выпала на выходной'}.
          </span>
        </p>
      )}
      <p>
        {vac
          ? 'Отпускные рассчитаны так, чтобы до начала отдыха оставалось три полных календарных дня.'
          : p.kind === 'advance'
            ? 'Аванс рассчитан по отработанным дням с 1-го по 15-е число с учётом нормы рабочих дней месяца.'
            : 'За вторую половину месяца выплачивается остаток заработка после вычета начисленного аванса.'}{' '}
        НДФЛ считается нарастающим итогом с января. Повышенная ставка применяется только к превышению
        порога.
      </p>
      {vac && (
        <button className="secondary wide" onClick={edit}>
          Открыть отпуск
        </button>
      )}
    </>
  )
}

export function Help() {
  return (
    <div className="help">
      <h3>Прогноз поступлений</h3>
      <p>
        Укажите оклад до налога и даты из трудового договора. Расчёт для резидента РФ с одним
        работодателем на пятидневке. Вычеты, премии, больничные, районные коэффициенты и региональные
        праздники не учтены.
      </p>
      <h3>Изменения оклада</h3>
      <p>
        Укажите первоначальный оклад, затем добавляйте изменения по датам. Для каждого отработанного дня
        действует оклад на эту дату. Зарплата за прошлый месяц не меняется, даже если на дату выплаты
        оклад уже другой.
      </p>
      <h3>Календарь</h3>
      <p>
        Нажмите на дату, чтобы запланировать отпуск, или на выплату для точного расчёта. В календаре
        суммы округлены до рубля. Праздники РФ и переносы выходных учтены за 2025–2027 годы. День выплаты
        сдвигается на предшествующий рабочий день (ст. 136 ТК РФ).
      </p>
      <h3>Отпускные</h3>
      <p>
        Федеральные праздники продлевают отпуск. Средний заработок рассчитывается за предыдущие 12
        месяцев с учётом отпусков и индивидуальных изменений оклада. При общей индексации в организации
        укажите средний дневной заработок из бухгалтерии (ст. 112, 120, 139 ТК РФ).
      </p>
      <h3>НДФЛ</h3>
      <p>
        Ставки основной базы по ст. 224 НК РФ применяются по дате выплаты. Налог начинается с 13% и
        растёт только для части дохода сверх каждого порога.
      </p>
      <dl>
        {[
          'До 2,4 млн ₽',
          'Свыше 2,4 до 5 млн ₽',
          'Свыше 5 до 20 млн ₽',
          'Свыше 20 до 50 млн ₽',
          'Свыше 50 млн ₽',
        ].map((name, i) => (
          <div className="flat" key={name}>
            <dt>{name}</dt>
            <dd>{[13, 15, 18, 20, 22][i]}%</dd>
          </div>
        ))}
      </dl>
      <p>Фактические суммы и сроки могут отличаться. Настройки хранятся на этом устройстве.</p>
    </div>
  )
}

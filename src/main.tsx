import { useMemo, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  CalendarDays,
  TreePalm,
  ChartNoAxesColumn,
  Settings as Gear,
  CircleHelp,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Plus,
  Download,
  Pencil,
  ChartNoAxesCombined,
} from 'lucide-react'
import { forecast, vacationEnd, type Vacation, type Payment } from './payroll'
import {
  initial,
  storageKey,
  pretty,
  current,
  monthName,
  months,
  monthAt,
  getMonth,
  getYear,
  money,
  sum,
  dayCount,
  leavePayment,
  kinds,
  years,
  clamp,
  exportCSV,
  saveFile,
  type Profile,
  today,
} from './model'
import { calendarFile } from './ical'
import { Install } from './Install'
import { Calendar } from './MonthView'
import { Modal, Help, Detail } from './ui'
import { LeaveForm, Preferences } from './forms'
import '@fontsource-variable/manrope'
import './style.css'

const tabs = [
  { name: 'Календарь', icon: CalendarDays },
  { name: 'Отпуска', icon: TreePalm },
  { name: 'За год', icon: ChartNoAxesColumn },
]
type Popup =
  | { type: 'help' | 'salary' | 'settings' | 'pick' | 'export' }
  | { type: 'leave'; date: string; existing?: Vacation }
  | { type: 'pay'; p: Payment }

function App() {
  const [s, set] = useState(initial)
  const [period, go] = useState(current)
  const [tab, nav] = useState(0)
  const [popup, show] = useState<Popup | null>(null)
  const [hidden, hide] = useState(false)
  const [include, setInclude] = useState(false)
  const [failed, fail] = useState(false)
  const year = getYear(period)
  const index = getMonth(period)
  const [pick, select] = useState(year)
  const all = useMemo(() => forecast(s, year), [s, year])
  const payments = all.filter((p) => p.date.startsWith(period))
  const close = () => show(null)
  const settings = () => show({ type: 'settings' })
  const edit = (date: string, v?: Vacation) =>
    show({ type: 'leave', date: v?.start ?? date, existing: v })
  const save = (next: Profile, month?: string) => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(next))
      fail(false)
    } catch {
      fail(true)
    }
    set(next)
    if (month) go(month)
    close()
  }
  const jump = (month: string) => {
    go(month)
    nav(0)
    close()
  }
  const move = (n: number) => monthAt(year, index + n * (tab === 0 ? 1 : 12))
  const amount = (n: number) => (hidden ? '•••••' : money(n, true))
  const vacations = s.vacations
    .filter((v) => getYear(v.start) <= year && getYear(vacationEnd(v)) >= year)
    .sort((a, b) => a.start.localeCompare(b.start))
  const openPayment = (p: Payment) => show({ type: 'pay', p })
  const monthly = months.map((_, i) => all.filter((p) => p.date.startsWith(monthAt(year, i))))
  const max = Math.max(1, ...monthly.map((ps) => sum(ps)))
  return (
    <>
      <header>
        <div className="wrap headerBar">
          <button onClick={() => jump(current)} className="logo">
            <img src="./icon.svg" width="38" alt="" />
            Оклад
          </button>
          <nav>
            {tabs.map(({ icon: Icon, name }, i) => (
              <button key={name} onClick={() => nav(i)} aria-current={tab === i ? 'page' : undefined}>
                <Icon size={18} />
                {name}
              </button>
            ))}
          </nav>
          <div className="screenActions">
            {import.meta.env.MODE === 'pages' && <Install />}
            <button
              className="icon"
              title="Как считается зарплата"
              onClick={() => show({ type: 'help' })}
            >
              <CircleHelp size={21} />
            </button>
            <button aria-label="Настройки" className="secondary prefs" onClick={settings}>
              <Gear size={18} />
              <span>Настройки</span>
            </button>
          </div>
        </div>
      </header>
      <main className="wrap">
        {failed && (
          <p role="alert" className="warn">
            Не удалось сохранить данные на диске. Изменения действуют до закрытия приложения.
          </p>
        )}
        <div className="toolbar">
          <div className="dateNav">
            <button
              className="dateButton"
              onClick={() => {
                select(year)
                show({ type: 'pick' })
              }}
            >
              <h1>{tab ? year + ' год' : monthName(period)}</h1>
              <ChevronDown size={20} />
            </button>
            <div className="arrows">
              {[-1, 1].map((n) => (
                <button
                  key={n}
                  className="icon"
                  onClick={() => go(move(n))}
                  disabled={move(n) !== clamp(move(n))}
                  title={(n === -1 ? 'Предыдущий' : 'Следующий') + (tab ? ' год' : ' месяц')}
                >
                  {n < 0 ? <ChevronLeft /> : <ChevronRight />}
                </button>
              ))}
            </div>
            <button className="secondary todayBtn" onClick={() => go(current)}>
              Сегодня
            </button>
          </div>
          {tab === 2 ? (
            <div className="actions export">
              <button className="secondary" onClick={() => show({ type: 'export' })}>
                <CalendarDays size={18} />В календарь
              </button>
              <button className="primary" onClick={() => exportCSV(all, year)}>
                <Download size={18} />
                Скачать CSV
              </button>
            </div>
          ) : (
            <div className="toolbarActions">
              {tab === 0 && (
                <button className="secondary salaryButton" onClick={() => show({ type: 'salary' })}>
                  <ChartNoAxesCombined size={18} />
                  Изменить оклад
                </button>
              )}
              <button
                className="primary"
                onClick={() =>
                  edit(period === current && today.startsWith(period) ? today : period + '-01')
                }
              >
                <Plus size={19} />
                Добавить отпуск
              </button>
            </div>
          )}
        </div>
        {tab === 0 && (
          <Calendar
            {...{ s, period, payments, hidden, edit, settings }}
            toggle={() => hide(!hidden)}
            pay={openPayment}
          />
        )}
        {tab === 1 && (
          <section className="card panel">
            <h2>Мои отпуска</h2>
            {vacations.map((v) => {
              const p = leavePayment(s, v)
              return (
                <div key={v.id} className="leaveItem">
                  <span className="payIcon leave">
                    <TreePalm size={22} />
                  </span>
                  <div>
                    <b>
                      {pretty(v.start)} — {pretty(vacationEnd(v), true)}
                    </b>
                    <small>
                      {dayCount(v.days)} {v.id === 'sample' ? ' · Пример' : ''}
                    </small>
                  </div>
                  {p && (
                    <div>
                      <b>{hidden ? '•••••' : money(p.net)}</b>
                      <small>Выплата {pretty(p.date, true)}</small>
                    </div>
                  )}
                  <button className="secondary" onClick={() => jump(v.start.slice(0, 7))}>
                    <CalendarDays size={17} />В календаре
                  </button>
                  <button className="icon" title="Изменить отпуск" onClick={() => edit(v.start, v)}>
                    <Pencil size={18} />
                  </button>
                </div>
              )
            })}
            {!vacations.length && (
              <div className="empty">
                <TreePalm size={40} />
                <h3>Отпусков в этом году пока нет</h3>
                <p>Добавьте даты, чтобы узнать сумму отпускных и день выплаты.</p>
              </div>
            )}
          </section>
        )}
        {tab === 2 && (
          <section className="card panel">
            <div className="annual">
              {(['net', 'gross', 'tax'] as const).map((field, i) => (
                <div key={field}>
                  {['На руки за год', 'Начислено', 'НДФЛ'][i]}
                  <h2>{amount(sum(all, field))}</h2>
                </div>
              ))}
            </div>
            <div className="tableWrap">
              <div className="tr">
                <span>Месяц</span>
                <span>Начислено</span>
                <span>Макс. ставка</span>
                <span>НДФЛ</span>
                <span>На руки</span>
                <span />
              </div>
              {monthly.map((ps, i) => (
                <button key={i} className="tr" onClick={() => jump(monthAt(year, i))}>
                  <span>{months[i]}</span>
                  <span>{amount(sum(ps, 'gross'))}</span>
                  <span>{ps.at(-1) ? ps.at(-1)!.rate + '%' : '—'}</span>
                  <span>{amount(sum(ps, 'tax'))}</span>
                  <b>{amount(sum(ps))}</b>
                  <span>
                    <i style={{ width: (sum(ps) / max) * 100 + '%' }} />
                  </span>
                  <ChevronRight size={16} />
                </button>
              ))}
            </div>
            <p>
              Ставка указана для последней выплаты месяца. Повышенный процент применяется только к части
              дохода выше порога. Суммы в таблице округлены до рубля.
            </p>
          </section>
        )}
      </main>
      {popup?.type === 'export' && (
        <Modal title={'Календарь выплат на ' + year + ' год'} close={close}>
          <p>
            Откройте скачанный файл в Apple Calendar или Outlook, чтобы добавить выплаты как события на
            весь день. При изменении настроек события не обновятся автоматически.
          </p>
          <label className="privacy">
            <input type="checkbox" checked={include} onChange={(e) => setInclude(e.target.checked)} />
            Указать суммы на руки в названиях событий
          </label>
          <button
            className="primary wide"
            onClick={() => {
              saveFile('Оклад-' + year + '.ics', calendarFile(all, include, new Date()), 'text/calendar')
              close()
            }}
          >
            <Download size={18} />
            Скачать ICS
          </button>
        </Modal>
      )}
      {(popup?.type === 'settings' || popup?.type === 'salary') && (
        <Modal title={popup.type === 'salary' ? 'Изменить оклад' : 'Настройки расчёта'} close={close}>
          <Preferences s={s} save={save} period={period} quick={popup.type === 'salary'} />
        </Modal>
      )}
      {popup?.type === 'help' && (
        <Modal title="Как устроен расчёт" close={close}>
          <Help />
        </Modal>
      )}
      {popup?.type === 'leave' && (
        <Modal title={popup.existing ? 'Изменить отпуск' : 'Добавить отпуск'} close={close}>
          <LeaveForm {...{ s, save, ...popup }} />
        </Modal>
      )}
      {popup?.type === 'pay' && (
        <Modal title={kinds[popup.p.kind]} close={close}>
          <Detail
            s={s}
            p={popup.p}
            all={all}
            edit={() =>
              edit(
                popup.p.date,
                s.vacations.find((v) => v.id === popup.p.vacationId),
              )
            }
          />
        </Modal>
      )}
      {popup?.type === 'pick' && (
        <Modal title={tab ? 'Выберите год' : 'Выберите месяц'} close={close}>
          <div className="picker">
            {years.map((y) => (
              <button
                className={pick === y ? 'active' : ''}
                key={y}
                onClick={() => {
                  if (tab) {
                    go(monthAt(y, index))
                    close()
                  } else select(y)
                }}
              >
                {y}
              </button>
            ))}
          </div>
          {!tab && (
            <div className="picker months">
              {months.map((m, i) => (
                <button
                  key={m}
                  className={index === i && year === pick ? 'active' : ''}
                  onClick={() => jump(monthAt(pick, i))}
                >
                  {m}
                </button>
              ))}
            </div>
          )}
        </Modal>
      )}
    </>
  )
}
createRoot(document.getElementById('root')!).render(<App />)

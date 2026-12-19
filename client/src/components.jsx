import { useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import { addDays, guestLabel, guests, moscow, times } from './visit'

const paths = {
  user: 'M20 21a8 8 0 0 0-16 0M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0Z',
  pin: 'M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0ZM15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',
  arrow: 'M4 12h16M13 5l7 7-7 7',
  back: 'M20 12H4M11 5l-7 7 7 7',
  search: 'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0Zm-2 5 6 6',
  check: 'M5 13l4 4L20 6',
  clock: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM12 6v6l4 2',
  star: 'm12 2 3 6.5 7 1-5 5 1 7-6-3.5L6 21.5l1-7-5-5 7-1Z',
}

export function Icon({ name }) {
  return <svg className="icon" aria-hidden="true" viewBox="0 0 24 24" fill={name === 'star' ? 'currentColor' : 'none'}
    stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8">
    <path d={paths[name]} />
  </svg>
}

export function Back({ to = '/', children = 'Все рестораны' }) {
  return <Link className="back" to={to}><Icon name="back" />{children}</Link>
}

export function Loading() {
  return <div className="loading" role="status"><span className="spinner" />Загрузка…</div>
}

export function ErrorBox({ message, retry }) {
  if (!message) return null
  return <div className="error" role="alert">{message}
    {retry && <button className="text-button" type="button" onClick={retry}>Повторить</button>}
  </div>
}

export function Result({ resource, children }) {
  if (resource.busy) return <Loading />
  if (resource.error) return <ErrorBox message={resource.error} retry={resource.reload} />
  return resource.data != null ? children(resource.data) : null
}

export function Submit({ busy, children, disabled }) {
  return <button className="button" type="submit" disabled={busy || disabled}>
    {busy ? <><span className="spinner" />Подождите…</> : children}
  </button>
}

/** При смене даты на сегодня недоступные слоты не выбираются автоматически. */
export function VisitFields({ value, onChange }) {
  const now = moscow()
  const change = e => {
    const { name, value: input } = e.target
    const next = { ...value, [name]: name === 'guests' ? Number(input) : input }
    if (name === 'date' && input === now.date && next.time <= now.time) {
      next.time = times.find(t => t > now.time) || ''
    }
    onChange(next)
  }
  return <div className="visit-fields">
    <label>Дата
      <input type="date" name="date" required min={now.date} max={addDays(now.date, 30)}
        value={value.date} onChange={change} />
    </label>
    <label>Время
      <select name="time" required value={value.time} onChange={change}>
        {!value.time && <option value="" disabled>Нет мест</option>}
        {times.map(time => <option key={time} disabled={value.date === now.date && time <= now.time}>{time}</option>)}
      </select>
    </label>
    <label>Гости
      <select name="guests" value={value.guests} onChange={change}>
        {guests.map(n => <option value={n} key={n}>{guestLabel(n)}</option>)}
      </select>
    </label>
  </div>
}

/** Нативный dialog ограничивает фокус и поддерживает закрытие по Escape. */
export function Confirm({ title, children, onCancel, onConfirm, confirmText, busy, error }) {
  const ref = useRef(null)
  useEffect(() => {
    const node = ref.current
    node.showModal()
    return () => node.close()
  }, [])
  return <dialog ref={ref} aria-labelledby="confirm-title" onCancel={event => {
    event.preventDefault()
    if (!busy) onCancel()
  }}>
    <h2 id="confirm-title">{title}</h2>
    <p>{children}</p>
    <ErrorBox message={error} />
    <div className="actions">
      <button className="button outline" disabled={busy} onClick={onCancel}>Назад</button>
      <button className="button" disabled={busy} onClick={onConfirm}>{busy ? 'Подождите…' : confirmText}</button>
    </div>
  </dialog>
}

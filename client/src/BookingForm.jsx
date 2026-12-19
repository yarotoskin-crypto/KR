import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { query } from './api'
import { authorized, useSession } from './session'
import { useAction, useResource } from './hooks'
import { readVisit, visitError } from './visit'
import { ErrorBox, Icon, Result, Submit, VisitFields } from './components'

/** Обе формы работают с одной выдачей свободных столиков. При переносе
 * собственный столик исключается из занятых только на сервере. */
export function BookingForm({ restaurantId, booking }) {
  const user = useSession(s => s.user)
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const action = useAction()
  const [visit, setVisit] = useState(() => booking
    ? { date: booking.date, time: booking.time, guests: booking.guests }
    : readVisit(params))
  const [selected, setSelected] = useState(booking?.tableId ?? Number(params.get('table')))
  const [pickAgain, setPickAgain] = useState(false)
  const [note, setNote] = useState(booking?.note || '')
  const issue = visitError(visit)
  const path = '/restaurants/' + restaurantId
  const tables = useResource(issue ? null : path + '/tables?' +
    query({ ...visit, excludeBookingId: booking?.id }), Boolean(booking))
  const tableId = tables.data?.some(table => table.id === selected)
    ? selected
    : pickAgain ? undefined : tables.data?.[0]?.id
  // До входа не передаём контактные данные. Сохраняем только выбранный сеанс и стол.
  const from = path + '?' + query({ ...visit, table: tableId })

  function submit(e) {
    e.preventDefault()
    if (!user) return
    action.run(async () => {
      const problem = visitError(visit)
      if (problem || !tableId) throw new Error(problem || 'Выберите свободный столик.')
      try {
        await authorized(booking ? '/bookings/' + booking.id : '/bookings', {
          method: booking ? 'PATCH' : 'POST',
          body: { ...visit, tableId, note: note.trim() },
        })
        navigate('/bookings', {
          replace: true, state: { notice: booking ? 'Бронирование изменено' : 'Столик забронирован' },
        })
      } catch (error) {
        if (error.status === 409) {
          setSelected(null)
          setPickAgain(true)
          tables.reload()
        }
        throw error
      }
    })
  }
  return <form className="booking-form stack" onSubmit={submit}>
    {!booking && <h2>Бронирование</h2>}
    <VisitFields value={visit} onChange={next => {
      setVisit(next)
      setSelected(null)
      setPickAgain(false)
      action.setError('')
    }} />
    <div className="meta"><Icon name="clock" />На 2 часа · время московское</div>
    <ErrorBox message={issue || action.error} />
    <Result resource={tables}>{items => items.length ? <>
      <fieldset>
        <legend>Свободные столики</legend>
        <div className="table-options">
          {items.map(table => <label key={table.id} className={table.id === tableId ? 'chosen' : ''}>
            <input type="radio" name="table" checked={table.id === tableId}
              onChange={() => { setSelected(table.id); setPickAgain(false); action.setError('') }} />
            <span>№ {table.number} · {table.seats} {table.seats === 1 ? 'место' : table.seats < 5 ? 'места' : 'мест'}</span>
            <small>{table.zone}</small>
          </label>)}
        </div>
      </fieldset>
    </> : <p role="status">На это время подходящих столиков нет. Выберите другое время или дату.</p>}</Result>
    {user ? <>
      <label>Пожелания
        <textarea value={note} rows={2} onChange={e => setNote(e.target.value)}
          maxLength={300} placeholder="Например, нужен детский стул" />
      </label>
      <Submit busy={action.busy} disabled={!tableId || !!issue}>
        {booking ? 'Сохранить изменения' : 'Забронировать'} <Icon name="arrow" />
      </Submit>
    </> : tableId && <Link className="button" to="/login" state={{ from }}>Войти и забронировать</Link>}
  </form>
}

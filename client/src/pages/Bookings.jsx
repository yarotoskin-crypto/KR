import { useState } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import { Back, Confirm, Icon, Result } from '../components'
import { BookingForm } from '../BookingForm'
import { useAction, useResource } from '../hooks'
import { authorized } from '../session'
import { formatDate, guestLabel } from '../visit'

const labels = { active: 'Подтверждено', cancelled: 'Отменено', past: 'Завершено' }

function Ticket({ item, ask }) {
  const { id, status, date, time, guests, restaurantName, restaurantId, tableNumber, note } = item
  return <article className="ticket">
    <img alt="" src={'/art/' + restaurantId + '.svg'} />
    <div className="ticket-info">
      <span className={'status ' + status}>{labels[status]}</span>
      <h2><Link to={'/restaurants/' + restaurantId}>{restaurantName}</Link></h2>
      <div>{formatDate(date)} · {time} · {guestLabel(guests)} · Столик № {tableNumber}</div>
      {note && <p className="muted">{note}</p>}
    </div>
    <div className="ticket-buttons">
      {status === 'active' ? <>
        <Link className="button outline" to={'/bookings/' + id + '/edit'}>Изменить</Link>
        <button className="text-button" onClick={() => ask({ item, cancel: true })}>Отменить бронь</button>
      </> : <Link className="button outline" to={'/restaurants/' + restaurantId}>Повторить</Link>}
      <button className="text-button" onClick={() => ask({ item, cancel: false })}>Удалить</button>
    </div>
  </article>
}

export function Bookings() {
  const list = useResource('/bookings', true)
  const { state } = useLocation()
  const [notice, setNotice] = useState(state?.notice)
  const [pending, setPending] = useState(null)
  const action = useAction()
  function confirm() {
    action.run(async () => {
      const { item, cancel } = pending
      await authorized('/bookings/' + item.id + (cancel ? '/cancel' : ''), {
        method: cancel ? 'POST' : 'DELETE',
      })
      setPending(null)
      setNotice(cancel ? 'Бронирование отменено. Запись сохранена в истории.' : 'Бронирование удалено')
      list.reload()
    })
  }
  return <div className="history">
    <div className="headline">
      <h1>Мои бронирования</h1>
      <Link to="/" className="button">Найти столик <Icon name="arrow" /></Link>
    </div>
    {notice && <div role="status" className="success"><Icon name="check" />{notice}</div>}
    <Result resource={list}>{items =>
      [true, false].map(upcoming => {
        const rows = items.filter(item => (item.status === 'active') === upcoming)
        if (upcoming) rows.sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))
        return <section key={String(upcoming)}>
          <h2 className="section-title">{upcoming ? 'Предстоящие' : 'История'} <small>{rows.length}</small></h2>
          {rows.length ? rows.map(item => <Ticket key={item.id} item={item} ask={setPending} />)
            : <p className="muted">{upcoming ? 'Пока нет планов. Выберите ресторан в каталоге.'
              : 'Здесь появятся прошедшие и отменённые бронирования.'}</p>}
        </section>
      })
    }</Result>
    {pending && <Confirm busy={action.busy} error={action.error}
      title={pending.cancel ? 'Отменить бронь?' : 'Удалить бронирование?'}
      onCancel={() => { setPending(null); action.setError('') }} onConfirm={confirm}
      confirmText={pending.cancel ? 'Отменить бронь' : 'Удалить'}>
      {pending.item.restaurantName}, {formatDate(pending.item.date)}, {pending.item.time}.{' '}
      {pending.cancel ? 'Столик освободится, запись останется в истории.'
        : pending.item.status === 'active' ? 'Столик освободится. Запись исчезнет без возможности восстановления.'
          : 'Восстановить запись будет нельзя.'}
    </Confirm>}
  </div>
}

export function EditBooking() {
  const { id } = useParams()
  const resource = useResource('/bookings/' + encodeURIComponent(id), true)
  return <div className="edit">
    <Back to="/bookings">Мои бронирования</Back>
    <Result resource={resource}>{item => <>
      <h1>{item.restaurantName}</h1>
      {item.status === 'active' ? <BookingForm key={item.id} restaurantId={item.restaurantId} booking={item} />
        : <p>Изменить можно только предстоящую бронь.</p>}
    </>}</Result>
  </div>
}

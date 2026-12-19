import { useState } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import { Back, Confirm, ErrorBox, Icon, Result, Submit } from '../components'
import { BookingForm } from '../BookingForm'
import { useAction, useResource } from '../hooks'
import { authorized, useSession } from '../session'

function Menu({ items }) {
  const categories = [...new Set(items.map(item => item.category))]
  return <section className="menu">
    <h2>Меню</h2>
    {categories.map(category => <div key={category}>
      <h3 className="eyebrow">{category}</h3>
      <dl>
        {items.filter(item => item.category === category).map(item =>
          <div key={item.id}><dt>{item.name}</dt><dd>{Number(item.price).toLocaleString('ru-RU')} ₽</dd></div>)}
      </dl>
    </div>)}
  </section>
}

function ReviewEditor({ restaurantId, current, reload, onCancel }) {
  const [comment, setComment] = useState(current?.comment || '')
  const [rating, setRating] = useState(current?.rating || 5)
  const action = useAction()
  function submit(e) {
    e.preventDefault()
    action.run(async () => {
      if (comment.trim().length < 3) throw new Error('В отзыве должно быть не менее трёх символов.')
      const body = { rating, comment: comment.trim() }
      if (!current) body.restaurantId = restaurantId
      await authorized(current ? '/reviews/' + current.id : '/reviews', {
        method: current ? 'PATCH' : 'POST', body,
      })
      reload()
    })
  }
  return <form className="stack review-editor" onSubmit={submit}>
    <fieldset>
      <legend>Ваша оценка</legend>
      <div className="stars">
        {[1, 2, 3, 4, 5].map(n => <label key={n} className={n <= rating ? 'lit' : ''}>
          <input type="radio" name="rating" checked={rating === n} onChange={() => setRating(n)}
            aria-label={n + ' из 5'} />
          <Icon name="star" />
        </label>)}
      </div>
    </fieldset>
    <label>Ваш отзыв
      <textarea rows={3} minLength={3} maxLength={600} required placeholder="Что вам запомнилось?"
        value={comment} onChange={e => setComment(e.target.value)} />
    </label>
    <ErrorBox message={action.error} />
    <div className="actions">
      <Submit busy={action.busy}>{current ? 'Сохранить отзыв' : 'Оставить отзыв'}</Submit>
      {current && <button className="text-button" type="button" onClick={onCancel}>Отмена</button>}
    </div>
  </form>
}

function Reviews({ place, reload, refreshing }) {
  const { pathname, search } = useLocation()
  const user = useSession(s => s.user)
  const [editing, setEditing] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [notice, setNotice] = useState('')
  const action = useAction()
  const mine = place.reviews.find(review => review.userId === user?.id)
  function remove() {
    action.run(async () => {
      await authorized('/reviews/' + mine.id, { method: 'DELETE' })
      setDeleting(false)
      setNotice('Отзыв удалён')
      reload()
    })
  }
  return <section className="reviews">
    <h2>Отзывы <small>{place.reviews.length}</small></h2>
    {notice && <p className="success" role="status">{notice}</p>}
    {!place.reviews.length && <p className="muted">Отзывов пока нет.</p>}
    {place.reviews.map(review => <article key={review.id}>
      <div className="actions">
        <strong>{review.userName}</strong>
        <span className="rating"><Icon name="star" />{review.rating} / 5</span>
      </div>
      <p>{review.comment}</p>
      {review === mine && !editing && !refreshing && <div className="actions">
        <button className="text-button" onClick={() => { setNotice(''); setEditing(true) }}>Изменить</button>
        <button className="text-button" onClick={() => { setNotice(''); setDeleting(true) }}>Удалить</button>
      </div>}
    </article>)}
    {!user ? <Link to="/login" state={{ from: pathname + search }}>Войдите, чтобы оставить отзыв</Link>
      : !refreshing && (!mine || editing) && <ReviewEditor restaurantId={place.id} current={mine}
        reload={() => {
          setEditing(false)
          setNotice(mine ? 'Изменения сохранены' : 'Отзыв опубликован')
          reload()
        }} onCancel={() => setEditing(false)} />}
    {deleting && <Confirm title="Удалить отзыв?" confirmText="Удалить" onConfirm={remove}
      busy={action.busy} error={action.error} onCancel={() => { setDeleting(false); action.setError('') }}>
      Восстановить текст отзыва будет нельзя.
    </Confirm>}
  </section>
}

export function Restaurant() {
  const { id } = useParams()
  const { search } = useLocation()
  const resource = useResource('/restaurants/' + encodeURIComponent(id), false, true)
  const filters = new URLSearchParams(search)
  filters.delete('table')
  return <>
    <Back to={filters.size ? '/?' + filters : '/'} />
    {!resource.data && <Result resource={resource}>{() => null}</Result>}
    {resource.data && resource.error && <ErrorBox message={resource.error} retry={resource.reload} />}
    {resource.data && <RestaurantDetail key={id} place={resource.data} resource={resource} />}
  </>
}

function RestaurantDetail({ place, resource }) {
  return <div className="detail">
      <section className="place">
        <div className="art"><img src={'/art/' + place.id + '.svg'} alt="" /></div>
        <p className="eyebrow">{place.cuisine} кухня</p>
        <h1>{place.name}</h1>
        <div className="meta"><Icon name="pin" />{place.location} район · {place.address}</div>
        <p>{place.description}</p>
      </section>
      <aside><BookingForm restaurantId={place.id} /></aside>
      <div className="more">
        <Menu items={place.menu} />
        <Reviews place={place} reload={resource.reload} refreshing={resource.busy} />
      </div>
    </div>
}

import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { query } from '../api'
import { useResource } from '../hooks'
import { formatDate, guestLabel, readVisit, visitError } from '../visit'
import { ErrorBox, Icon, Result, VisitFields } from '../components'

function FilterSelect({ label, all, options, value, onChange }) {
  return <label>{label}
    <select value={value} onChange={event => onChange(event.target.value)}>
      <option value="">{all}</option>
      {options.map(item => <option key={item} value={item}>{item[0].toUpperCase() + item.slice(1)}</option>)}
    </select>
  </label>
}

function Filters({ places, params, search, busy }) {
  const [q, setQ] = useState(params.get('q') || '')
  const [location, setLocation] = useState(params.get('location') || '')
  const [cuisine, setCuisine] = useState(params.get('cuisine') || '')
  const [visit, setVisit] = useState(() => readVisit(params))
  const [error, setError] = useState('')
  const options = key => [...new Set(places.map(item => item[key]))].sort((a, b) => a.localeCompare(b, 'ru'))
  function submit(e) {
    e.preventDefault()
    const issue = visitError(visit)
    setError(issue)
    if (!issue) search(query({ q: q.trim(), cuisine, location, ...visit }))
  }
  return <form className="search-panel" onSubmit={submit}>
    <div className="search-row">
      <label>Поиск
        <input type="search" value={q} maxLength={60} placeholder="Название или адрес"
          onChange={e => setQ(e.target.value)} />
      </label>
      <FilterSelect label="Кухня" all="Любая" value={cuisine} onChange={setCuisine} options={options('cuisine')} />
      <FilterSelect label="Район" all="Весь город" value={location} onChange={setLocation} options={options('location')} />
    </div>
    <div className="search-row">
      <VisitFields value={visit} onChange={v => { setVisit(v); setError('') }} />
      <button className="button" disabled={busy}>
        {busy ? <span className="spinner" /> : <Icon name="search" />}Найти столик
      </button>
    </div>
    <ErrorBox message={error} />
  </form>
}

function RestaurantCard({ place, search }) {
  return <Link className="card" to={'/restaurants/' + place.id + search}>
    <div className="art"><img src={'/art/' + place.id + '.svg'} alt="" /></div>
    <div className="card-body">
      <span className="eyebrow">{place.cuisine} кухня</span>
      <h2>{place.name} <Icon name="arrow" /></h2>
      <div className="meta"><Icon name="pin" />{place.address}</div>
    </div>
  </Link>
}

/** Состояние применённых фильтров хранится в URL, черновик остаётся в форме. */
export function Catalog() {
  const [params, setParams] = useSearchParams()
  const search = params.size ? '?' + params : ''
  const all = useResource('/restaurants')
  const filtered = useResource(search && '/restaurants' + search)
  const list = search ? filtered : all
  const visit = readVisit(params)
  function apply(next) {
    if (next === params.toString()) list.reload()
    else setParams(next)
  }
  return <>
    <div className="headline">
      <h1>Рестораны <em>Тамбова</em></h1>
      <span className="meta"><Icon name="clock" />Столик на 2 часа</span>
    </div>
    <Result resource={all}>{places =>
      <Filters key={search} places={places} search={apply} params={params} busy={list.busy} />
    }</Result>
    {all.data && <>
      <div className="list-heading">
        <h2>{search ? 'Свободные столики' : 'Все рестораны'} {list.data && <small>{list.data.length}</small>}</h2>
        {search && <button className="text-button" onClick={() => setParams({})}>Сбросить фильтры</button>}
      </div>
      {params.has('date') && !list.error && <p className="summary">
        {formatDate(visit.date)} · {visit.time} · {guestLabel(visit.guests)}
      </p>}
      <Result resource={list}>{places => places.length ?
        <div className="cards">{places.map(place => <RestaurantCard key={place.id} place={place} search={search} />)}</div>
        : <div className="empty"><h2>Ничего не нашлось</h2><p>Попробуйте другой район, кухню или время визита.</p></div>
      }</Result>
    </>}
  </>
}

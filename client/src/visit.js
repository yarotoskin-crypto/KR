export const times = ['12:00', '14:00', '16:00', '18:00', '20:00', '22:00']
export const guests = Array.from({ length: 8 }, (_, i) => i + 1)

// Все заведения работают по московскому времени, в том числе для гостей из других регионов.
export function moscow(now = new Date()) {
  const local = new Date(now.getTime() + 3 * 3600000).toISOString()
  return { date: local.slice(0, 10), time: local.slice(11, 16) }
}

export function addDays(date, n) {
  const day = new Date(date + 'T00:00:00Z')
  day.setUTCDate(day.getUTCDate() + n)
  return day.toISOString().slice(0, 10)
}

export function defaultVisit(now = moscow()) {
  const time = times.find(t => t >= '18:00' && t > now.time)
  return { date: time ? now.date : addDays(now.date, 1), time: time || '18:00', guests: 2 }
}

export function changeVisitDate(visit, date, now = moscow()) {
  const available = date === now.date ? times.filter(time => time > now.time) : times
  const time = available.includes(visit.time)
    ? visit.time
    : date === now.date ? (available[0] ?? '') : '18:00'
  return { ...visit, date, time }
}

export function visitError(visit, now = moscow()) {
  const { date, time, guests: count } = visit
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date < now.date || date > addDays(now.date, 30)
    || !Number.isFinite(Date.parse(date)) || addDays(date, 0) !== date) {
    return 'Выберите дату в пределах ближайших 30 дней.'
  }
  if (!times.includes(time) || (date === now.date && time <= now.time)) {
    return 'Выберите время в будущем.'
  }
  if (!guests.includes(Number(count))) return 'Укажите от 1 до 8 гостей.'
  return ''
}

export function readVisit(params) {
  const visit = { date: params.get('date'), time: params.get('time'), guests: Number(params.get('guests')) }
  return visitError(visit) ? defaultVisit() : visit
}

export function formatDate(date) {
  return new Date(date + 'T12:00:00Z').toLocaleDateString('ru-RU', {
    day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Moscow',
  })
}

export function guestLabel(n) {
  return n + (n === 1 ? ' гость' : n < 5 ? ' гостя' : ' гостей')
}

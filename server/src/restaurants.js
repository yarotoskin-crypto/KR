import { ApiError, found, id, slot, string } from './validation.js'
import { listReviews } from './reviews.js'

// Общий критерий для каталога и выбора столика. $3 — собственная переносимая бронь.
const available = `
  t.seats >= $1 AND NOT EXISTS (
    SELECT 1 FROM bookings b
    WHERE b.table_id=t.id AND b.starts_at=$2 AND NOT b.cancelled AND b.id<>$3
  )`

// Отдельная нормализация для кириллицы при локали C во встроенной базе.
const normalize = text => text.toLowerCase().replaceAll('ё', 'е')
const filter = value => normalize(string(value === undefined ? '' : value, 'Фильтр', 0, 100))

export function restaurants(app, db) {
  app.get('/restaurants', async req => {
    const { q, cuisine, location, date, time, guests } = req.query
    const name = filter(q)
    const type = filter(cuisine)
    const district = filter(location)
    let query = 'SELECT r.* FROM restaurants r'
    let params = []
    if ([date, time, guests].some(value => value !== undefined)) {
      const criteria = slot(req.query, true)
      query += ` WHERE EXISTS (SELECT 1 FROM dining_tables t WHERE t.restaurant_id=r.id AND ${available})`
      params = [criteria.guests, criteria.start, 0]
    }
    const { rows } = await db.query(query + ' ORDER BY r.id', params)
    return rows.filter(r =>
      (!type || normalize(r.cuisine) === type) &&
      (!district || normalize(r.location) === district) &&
      (normalize(r.name).includes(name) || normalize(r.address).includes(name)))
  })

  app.get('/restaurants/:id', async req => {
    const restaurantId = id(req.params.id)
    const { rows } = await db.query('SELECT * FROM restaurants WHERE id=$1', [restaurantId])
    const restaurant = found(rows[0])
    const menu = await db.query(
      'SELECT id,name,category,price FROM menu_items WHERE restaurant_id=$1 ORDER BY id', [restaurantId])
    return { ...restaurant, menu: menu.rows, reviews: await listReviews(db, restaurantId) }
  })

  app.get('/restaurants/:id/tables', async req => {
    const restaurantId = id(req.params.id)
    const { guests, start } = slot(req.query, true)
    const restaurant = await db.query('SELECT id FROM restaurants WHERE id=$1', [restaurantId])
    found(restaurant.rows[0])
    let excluded = 0
    if (req.query.excludeBookingId) {
      await app.authenticate(req)
      excluded = id(req.query.excludeBookingId)
      const booking = await db.query(
        `SELECT b.id FROM bookings b JOIN dining_tables t ON b.table_id=t.id
         WHERE b.id=$1 AND b.user_id=$2 AND t.restaurant_id=$3 AND NOT b.cancelled`,
        [excluded, req.userId, restaurantId])
      if (!booking.rows.length) throw new ApiError(404, 'Бронирование не найдено')
    }
    const { rows } = await db.query(`
      SELECT t.id,t.number,t.seats,t.zone FROM dining_tables t
      WHERE t.restaurant_id=$4 AND ${available} ORDER BY t.seats,t.number`,
      [guests, start, excluded, restaurantId])
    return rows
  })
}

import { ApiError, body, found, id, integer, slot, string } from './validation.js'

const moscow = "(timezone('UTC', now()) + interval '3 hours')"
const selectBooking = `
  SELECT b.id, r.id AS "restaurantId", r.name AS "restaurantName",
    b.table_id AS "tableId", t.number AS "tableNumber",
    to_char(b.starts_at, 'YYYY-MM-DD') AS date, to_char(b.starts_at, 'HH24:MI') AS time,
    b.guests, b.note, CASE WHEN b.cancelled THEN 'cancelled'
      WHEN b.starts_at <= ${moscow} THEN 'past' ELSE 'active' END AS status
  FROM bookings b JOIN dining_tables t ON b.table_id=t.id
  JOIN restaurants r ON t.restaurant_id=r.id WHERE b.user_id=$1`

async function one(db, userId, bookingId) {
  const { rows } = await db.query(selectBooking + ' AND b.id=$2', [userId, bookingId])
  return found(rows[0])
}

async function fields(db, value, restaurantId) {
  const data = body(value, ['tableId', 'date', 'time', 'guests', 'note'])
  const { start, guests } = slot(data)
  const tableId = integer(data.tableId, 'Столик')
  const note = string(data.note === undefined ? '' : data.note, 'Пожелания', 0, 300)
  const { rows } = await db.query('SELECT seats, restaurant_id FROM dining_tables WHERE id=$1', [tableId])
  const table = found(rows[0])
  if (restaurantId !== undefined && table.restaurant_id !== restaurantId) {
    throw new ApiError(400, 'Для переноса выберите столик в том же ресторане')
  }
  if (table.seats < guests) throw new ApiError(400, 'За столиком недостаточно мест')
  return [tableId, start, guests, note]
}

// Блокировка защищает от одновременного переноса и отмены одного заказа.
async function change(db, req, cancel) {
  const bookingId = id(req.params.id)
  return db.transaction(async tx => {
    const { rows } = await tx.query(`
      SELECT b.cancelled OR b.starts_at <= ${moscow} AS closed, t.restaurant_id
      FROM bookings b JOIN dining_tables t ON b.table_id=t.id
      WHERE b.id=$1 AND b.user_id=$2 FOR UPDATE OF b`, [bookingId, req.userId])
    const booking = found(rows[0])
    if (booking.closed) throw new ApiError(409, 'Изменить можно только предстоящую бронь')
    if (cancel) {
      await tx.query('UPDATE bookings SET cancelled=true WHERE id=$1 AND user_id=$2',
        [bookingId, req.userId])
    } else {
      await tx.query(`UPDATE bookings SET table_id=$1, starts_at=$2, guests=$3, note=$4
        WHERE id=$5 AND user_id=$6`, [...await fields(tx, req.body, booking.restaurant_id), bookingId, req.userId])
    }
    return one(tx, req.userId, bookingId)
  })
}

export function bookings(app, db) {
  const secure = { onRequest: app.authenticate }
  app.get('/bookings', secure, async req => {
    const { rows } = await db.query(selectBooking + ' ORDER BY b.starts_at DESC, b.id DESC', [req.userId])
    return rows
  })
  app.get('/bookings/:id', secure, async req => one(db, req.userId, id(req.params.id)))

  app.post('/bookings', secure, async (req, reply) => {
    const values = await fields(db, req.body)
    // Уникальность пары «столик, начало» проверяет PostgreSQL в момент INSERT.
    const { rows } = await db.query(`
      INSERT INTO bookings (table_id, starts_at, guests, note, user_id)
      VALUES ($1,$2,$3,$4,$5) RETURNING id`, [...values, req.userId])
    reply.code(201)
    return one(db, req.userId, rows[0].id)
  })
  app.patch('/bookings/:id', secure, async req => change(db, req, false))
  app.post('/bookings/:id/cancel', secure, async req => change(db, req, true))

  app.delete('/bookings/:id', secure, async (req, reply) => {
    const { rows } = await db.query('DELETE FROM bookings WHERE id=$1 AND user_id=$2 RETURNING id',
      [id(req.params.id), req.userId])
    found(rows[0])
    return reply.code(204).send()
  })
}

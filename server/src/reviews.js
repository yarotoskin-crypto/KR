import { body, found, id, integer, string } from './validation.js'

const selectReview = `
  SELECT v.id, v.restaurant_id AS "restaurantId", v.user_id AS "userId",
    u.name AS "userName", v.rating, v.comment
  FROM reviews v JOIN users u ON v.user_id=u.id`

export async function listReviews(db, restaurantId) {
  const { rows } = await db.query(
    selectReview + ' WHERE $1::integer IS NULL OR v.restaurant_id=$1 ORDER BY v.id DESC',
    [restaurantId])
  return rows
}

async function review(db, reviewId) {
  const { rows } = await db.query(selectReview + ' WHERE v.id=$1', [reviewId])
  return found(rows[0])
}

function values(data) {
  return [integer(data.rating, 'Оценка', 5), string(data.comment, 'Отзыв', 3, 600)]
}

export function reviews(app, db) {
  const secure = { onRequest: app.authenticate }
  app.get('/reviews', async req => listReviews(db,
    req.query.restaurantId === undefined ? null : id(req.query.restaurantId)))
  app.get('/reviews/:id', async req => review(db, id(req.params.id)))

  app.post('/reviews', secure, async (req, reply) => {
    const data = body(req.body, ['restaurantId', 'rating', 'comment'])
    const { rows } = await db.query(
      'INSERT INTO reviews (rating,comment,restaurant_id,user_id) VALUES ($1,$2,$3,$4) RETURNING id',
      [...values(data), integer(data.restaurantId, 'Ресторан'), req.userId])
    reply.code(201)
    return review(db, rows[0].id)
  })

  // Фильтр по владельцу входит в запрос изменения. Чужой id даёт тот же ответ, что отсутствующий.
  app.patch('/reviews/:id', secure, async req => {
    const data = body(req.body, ['rating', 'comment'])
    const { rows } = await db.query(
      'UPDATE reviews SET rating=$1,comment=$2 WHERE id=$3 AND user_id=$4 RETURNING id',
      [...values(data), id(req.params.id), req.userId])
    return review(db, found(rows[0]).id)
  })

  app.delete('/reviews/:id', secure, async (req, reply) => {
    const { rows } = await db.query('DELETE FROM reviews WHERE id=$1 AND user_id=$2 RETURNING id',
      [id(req.params.id), req.userId])
    found(rows[0])
    return reply.code(204).send()
  })
}

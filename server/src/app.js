import Fastify from 'fastify'
import { auth } from './auth.js'
import { restaurants } from './restaurants.js'
import { bookings } from './bookings.js'
import { reviews } from './reviews.js'
import { ApiError } from './validation.js'

// Ошибки PostgreSQL и внутренние сведения не передаются в браузер.
function handleError(error, req, reply) {
  if (error instanceof ApiError) return reply.code(error.statusCode).send({ message: error.message })
  if (error.code === '23505') {
    const message = {
      bookings_slot: 'Столик уже занят. Выберите другой столик или время',
      users_email_key: 'Эта почта уже зарегистрирована',
      reviews_restaurant_id_user_id_key: 'Вы уже оставили отзыв об этом ресторане'
    }[error.constraint] ?? 'Такая запись уже существует'
    return reply.code(409).send({ message })
  }
  if (error.code === '23503') return reply.code(404).send({ message: 'Связанная запись не найдена' })
  if (error.statusCode >= 400 && error.statusCode < 500) {
    return reply.code(error.statusCode).send({ message: 'Проверьте размер и формат запроса' })
  }
  req.log.error({ code: error.code, errorType: error.name }, 'Ошибка обработки запроса')
  return reply.code(500).send({ message: 'Сервер не смог обработать запрос. Попробуйте позже' })
}

export function createApp(db, key, logger = false) {
  const app = Fastify({ logger, bodyLimit: 16384 })
  app.setErrorHandler(handleError)
  app.setNotFoundHandler((_req, reply) => reply.code(404).send({ message: 'Адрес не найден' }))
  app.register(async api => {
    auth(api, db, key)
    restaurants(api, db)
    bookings(api, db)
    reviews(api, db)
    api.get('/health', async () => {
      await db.query('SELECT 1')
      return { status: 'ok' }
    })
  }, { prefix: '/api' })
  app.addHook('onClose', async () => db.close())
  return app
}

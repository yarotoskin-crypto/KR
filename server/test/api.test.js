import test, { before, after } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { randomBytes } from 'node:crypto'
import jwt from 'jsonwebtoken'
import pg from 'pg'
import { connect, migrate } from '../src/db.js'
import { createApp } from '../src/app.js'

const key = randomBytes(32).toString('hex')
const date = new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10)
const query = `date=${date}&time=18:00&guests=8`
const first = { name: 'Павел', email: 'pavel@example.org', password: 'pass-code-123' }
const second = { ...first, name: 'Мария', email: 'maria@example.org' }
const external = process.env.STOLIK_TEST_DATABASE_URL
let directory, pool, schema, isolated, app, db, a, b, reservation, routes

async function request(method, path, status, token, payload) {
  const result = await app.inject({
    method, url: '/api' + path,
    headers: token ? { authorization: 'Bearer ' + token } : {},
    payload
  })
  assert.equal(result.statusCode, status, method + ' ' + path + ' → ' + result.body)
  if (status === 204) return assert.equal(result.body, '')
  const data = result.json()
  if (status >= 400) assert.ok(data.message)
  return data
}

async function start() {
  // DATABASE_URL разработчика не используется: либо временный каталог, либо отдельная схема.
  db = await connect(isolated ?? '', directory)
  if (isolated && !app) {
    const other = await connect(isolated)
    try {
      await Promise.all([migrate(db), migrate(other)])
    } finally {
      await other.close()
    }
  } else {
    await migrate(db)
  }
  app = createApp(db, key)
  routes = new Set()
  app.addHook('onRoute', ({ method, url }) => {
    if (url.startsWith('/api/') && method !== 'HEAD') routes.add(method + ' ' + url)
  })
}

before(async () => {
  if (external) {
    const url = new URL(external)
    assert.ok(['postgres:', 'postgresql:'].includes(url.protocol))
    pool = new pg.Pool({ connectionString: url.href })
    const name = 'stolik_test_' + randomBytes(10).toString('hex')
    await pool.query(`CREATE SCHEMA ${name}`)
    schema = name
    url.searchParams.set('options', '-c search_path=' + schema)
    isolated = url.href
  } else {
    directory = await mkdtemp(join(tmpdir(), 'stolik-test-'))
  }
  await start()
  a = await request('POST', '/auth/register', 201, null, first)
  b = await request('POST', '/auth/register', 201, null, second)
  const tables = await request('GET', '/restaurants/1/tables?' + query, 200)
  assert.equal(tables.length, 1)
  reservation = { tableId: tables[0].id, guests: 8, date, time: '18:00', note: 'День рождения' }
})

after(async () => {
  try {
    if (app) await app.close()
    else await db?.close()
  } finally {
    try {
      if (schema) await pool.query(`DROP SCHEMA ${schema} CASCADE`)
      if (directory) await rm(directory, { recursive: true, force: true, maxRetries: 3 })
    } finally {
      await pool?.end()
    }
  }
})

test('OpenAPI описывает все операции, проверка доступности базы отвечает', async () => {
  const spec = JSON.parse(await readFile(new URL('../../docs/openapi.json', import.meta.url), 'utf8'))
  const documented = Object.entries(spec.paths).flatMap(([path, item]) =>
    Object.keys(item).map(method => method.toUpperCase() + ' /api' + path.replace(/\{(\w+)\}/g, ':$1')))
  assert.deepEqual([...routes].sort(), documented.sort())
  assert.deepEqual(await request('GET', '/health', 200), { status: 'ok' })
})

test('Повторная миграция не дублирует данные. Меню и фильтры работают', async () => {
  await migrate(db)
  const all = await request('GET', '/restaurants', 200)
  assert.equal(all.length, 6)
  const params = new URLSearchParams({ q: 'ТЕПЛЫЙ', cuisine: 'русская', location: 'Советский' })
  const results = await request('GET', '/restaurants?' + params, 200)
  assert.deepEqual(results.map(r => r.id), [3])
  assert.equal((await request('GET', '/restaurants/3', 200)).menu.length, 6)
  await request('GET', '/restaurants/777', 404)
  await request('GET', '/restaurants?guests=3', 400)
  await request('GET', '/restaurants?date=&time=&guests=', 400)
})

test('Хеши паролей различаются, пароль не попадает в ответ. Вход и дубликат email', async () => {
  const { rows } = await db.query('SELECT password_hash FROM users ORDER BY id')
  assert.notEqual(rows[0].password_hash, rows[1].password_hash)
  assert.equal(rows[0].password_hash.includes(first.password), false)
  assert.deepEqual(Object.keys(a.user).sort(), ['email', 'id', 'name'])
  await request('POST', '/auth/register', 409, null, { ...first, email: first.email.toUpperCase() })
  const login = { email: first.email, password: first.password }
  await request('POST', '/auth/login', 401, null, { ...login, password: 'incorrect' })
  assert.equal((await request('POST', '/auth/login', 200, null, login)).user.id, a.user.id)
})

test('Без токена, с неверной подписью и истёкшим JWT доступ закрыт', async () => {
  const expired = jwt.sign({}, key, { subject: String(a.user.id), expiresIn: -1 })
  const wrong = jwt.sign({}, 'wrong', { subject: String(a.user.id), expiresIn: 100 })
  for (const token of [null, 'bad', wrong, expired]) await request('GET', '/bookings', 401, token)
  await request('POST', '/reviews', 401, null, {})
})

test('Профиль обновляется только по токену. Нельзя присвоить чужую почту', async () => {
  await request('PATCH', '/me', 409, a.token, { name: 'Иван', email: second.email })
  await request('PATCH', '/me', 400, a.token, { name: 'Иван', email: first.email, userId: b.user.id })
  await request('PATCH', '/me', 200, a.token, { name: 'Иван', email: first.email })
  assert.equal((await request('GET', '/me', 200, a.token)).name, 'Иван')
  assert.equal((await request('GET', '/me', 200, b.token)).name, second.name)
})

test('Проверяются вместимость, время, обязательные поля и размер комментария', async () => {
  const small = (await request('GET', '/restaurants/1/tables?' + query.replace('guests=8', 'guests=1'), 200))[0]
  for (const bad of [{ tableId: small.id }, { time: '13:00' }, { guests: 0 }, { note: 'x'.repeat(301) }]) {
    await request('POST', '/bookings', 400, a.token, { ...reservation, ...bad })
  }
  await request('POST', '/auth/register', 400, null, { ...first, password: '123' })
})

test('Два запроса на одно место дают одну бронь. Отмена освобождает столик', async () => {
  const results = await Promise.all([a, b].map(user => app.inject({
    method: 'POST', url: '/api/bookings', headers: { authorization: 'Bearer ' + user.token },
    payload: reservation
  })))
  assert.deepEqual(results.map(r => r.statusCode).sort(), [201, 409])
  const winner = results.findIndex(r => r.statusCode === 201)
  const owner = [a, b][winner].token
  const other = [b, a][winner].token
  const booking = results[winner].json()
  const path = '/bookings/' + booking.id
  assert.equal(booking.status, 'active')
  const filtered = await request('GET', '/restaurants?' + query, 200)
  assert.ok(!filtered.some(r => r.id === 1))
  const url = '/restaurants/1/tables?' + query
  assert.deepEqual(await request('GET', url, 200), [])
  const edit = url + '&excludeBookingId=' + booking.id
  await request('GET', edit, 401)
  await request('GET', edit, 404, other)
  assert.equal((await request('GET', edit, 200, owner)).length, 1)
  await request('GET', path, 404, other)
  await request('PATCH', path, 404, other, reservation)
  await request('POST', path + '/cancel', 404, other)
  await request('DELETE', path, 404, other)
  const otherUrl = '/restaurants/2/tables?' + query.replace('guests=8', 'guests=1')
  const otherTable = (await request('GET', otherUrl, 200))[0]
  await request('GET', otherUrl + '&excludeBookingId=' + booking.id, 404, owner)
  await request('PATCH', path, 400, owner, { ...reservation, tableId: otherTable.id, guests: 1 })
  assert.equal((await request('GET', path, 200, owner)).restaurantId, 1)
  const moved = await request('PATCH', path, 200, owner, { ...reservation, time: '20:00' })
  assert.equal(moved.time, '20:00')
  assert.equal((await request('POST', path + '/cancel', 200, owner)).status, 'cancelled')
  await request('PATCH', path, 409, owner, reservation)
  const replacement = await request('POST', '/bookings', 201, other, { ...reservation, time: '20:00' })
  await request('DELETE', '/bookings/' + replacement.id, 204, other)
  await request('DELETE', path, 204, owner)
  await request('GET', path, 404, owner)
})

test('Прошедшая бронь остаётся в истории и защищена от переноса и отмены', async () => {
  const booking = await request('POST', '/bookings', 201, a.token, reservation)
  await db.query("UPDATE bookings SET starts_at='2020-01-01 18:00' WHERE id=$1", [booking.id])
  const path = '/bookings/' + booking.id
  assert.equal((await request('GET', path, 200, a.token)).status, 'past')
  await request('PATCH', path, 409, a.token, reservation)
  await request('POST', path + '/cancel', 409, a.token)
  await request('DELETE', path, 204, a.token)
})

test('Отзыв связан с рестораном и автором. Сохранение после перезапуска', async () => {
  const data = { restaurantId: 2, rating: 5, comment: 'Вкусные роллы' }
  await request('POST', '/reviews', 400, a.token, { ...data, rating: 6 })
  const review = await request('POST', '/reviews', 201, a.token, data)
  const path = '/reviews/' + review.id
  await request('POST', '/reviews', 409, a.token, data)
  const patch = { rating: 4, comment: 'Вкусно, но долго ждали' }
  await request('PATCH', path, 404, b.token, patch)
  await request('DELETE', path, 404, b.token)
  await request('PATCH', path, 200, a.token, patch)
  await app.close()
  await start()
  assert.equal((await request('GET', path, 200)).comment, patch.comment)
  assert.equal((await request('GET', '/restaurants/2', 200)).reviews[0].id, review.id)
  assert.equal((await request('GET', '/reviews?restaurantId=2', 200)).length, 1)
  await request('DELETE', path, 204, a.token)
  await request('GET', path, 404)
})

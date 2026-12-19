import test from 'node:test'
import assert from 'node:assert/strict'
import { query, request } from '../src/api.js'

test('Параметры URL сохраняют кириллицу, время и специальные символы', () => {
  const params = query({ q: 'Кофе & чай', cuisine: '', guests: 3, time: '14:00', excludeBookingId: undefined })
  assert.deepEqual(Object.fromEntries(new URLSearchParams(params)), { q: 'Кофе & чай', guests: '3', time: '14:00' })
})

test('В публичный GET не добавляется авторизация или тип тела', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => Response.json([{ id: 1 }]))
  assert.deepEqual(await request('/restaurants'), [{ id: 1 }])
  const [url, options] = fetch.mock.calls[0].arguments
  assert.equal(url, '/api/restaurants')
  assert.equal(options.method, 'GET')
  assert.deepEqual(options.headers, { Accept: 'application/json' })
})

test('Защищённый PATCH отправляет Bearer и сериализует тело', async t => {
  const body = { rating: 5, comment: 'Спасибо' }
  const fetch = t.mock.method(globalThis, 'fetch', async () => Response.json(body))
  assert.deepEqual(await request('/reviews/2', { method: 'PATCH', token: 'test', body }), body)
  const [, options] = fetch.mock.calls[0].arguments
  assert.equal(options.method, 'PATCH')
  assert.equal(options.headers.Authorization, 'Bearer test')
  assert.equal(options.headers['Content-Type'], 'application/json')
  assert.deepEqual(JSON.parse(options.body), body)
})

test('DELETE без ответа не требует разбора JSON', async t => {
  t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 204 }))
  assert.equal(await request('/bookings/3', { method: 'DELETE', token: 'test' }), null)
})

test('Конфликт занятия столика сохраняет статус и сообщение API', async t => {
  const message = 'Столик занят'
  t.mock.method(globalThis, 'fetch', async () => Response.json({ message }, { status: 409 }))
  await assert.rejects(request('/bookings', { method: 'POST' }), { message, status: 409 })
})

test('Ошибка соединения поясняется пользователю', async t => {
  t.mock.method(globalThis, 'fetch', async () => { throw new TypeError('Network error') })
  await assert.rejects(request('/restaurants'), /Сервер недоступен/)
})

test('Прерывание устаревшего запроса не превращается в сетевую ошибку', async t => {
  const controller = new AbortController()
  controller.abort()
  t.mock.method(globalThis, 'fetch', async (_, { signal }) => signal.throwIfAborted())
  await assert.rejects(request('/restaurants', { signal: controller.signal }), { name: 'AbortError' })
})

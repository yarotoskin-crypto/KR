import test from 'node:test'
import assert from 'node:assert/strict'
import { ApiError, body, found, id, integer, slot, string } from '../src/validation.js'

const now = Date.parse('2026-03-01T13:00:00+03:00')
const values = { date: '2026-03-01', time: '14:00', guests: 2 }
const check = data => slot({ ...values, ...data }, false, now)

test('Ближайшее будущее время по Москве разрешено, предыдущий сеанс закрыт', () => {
  assert.deepEqual(check({}), { start: '2026-03-01 14:00', guests: 2 })
  assert.throws(() => check({ time: '12:00' }), ApiError)
  assert.throws(() => slot(values, false, now + 3600000), ApiError)
})

test('Окно в 30 дней считается по московскому календарю, включая последний день', () => {
  const atMidnight = Date.parse('2026-02-28T21:00:00Z')
  const last = { ...values, date: '2026-03-31', time: '22:00' }
  assert.equal(slot(last, false, atMidnight).start, '2026-03-31 22:00')
  assert.throws(() => slot({ ...last, date: '2026-04-01' }, false, atMidnight), ApiError)
})

test('Несуществующая дата и нестандартное время отклоняются', () => {
  for (const date of ['2026-02-29', '2026-03-32', '01.03.2026', undefined]) {
    assert.throws(() => check({ date }), ApiError)
  }
  for (const time of ['13:00', '14:30', '24:00', '', ['16:00']]) {
    assert.throws(() => check({ time }), ApiError)
  }
})

test('В URL гости передаются строкой, в теле запроса — числом', () => {
  assert.equal(slot({ ...values, guests: '8' }, true, now).guests, 8)
  for (const guests of [0, 9, 1.5, '2', null, false]) assert.throws(() => check({ guests }), ApiError)
})

test('Параметры пути ограничены положительным integer PostgreSQL', () => {
  assert.equal(id('2147483647'), 2147483647)
  for (const bad of ['2147483648', '1e3', '0', '-1', '1;SELECT 1', []]) assert.throws(() => id(bad), ApiError)
  assert.throws(() => integer('1', 'Столик'), ApiError)
})

test('Валидация полей и отсутствие записи', () => {
  assert.equal(string('  Иван ', 'Имя', 2, 60), 'Иван')
  assert.throws(() => string('   ', 'Имя', 2, 60), ApiError)
  assert.throws(() => body({ userId: 7 }, ['note']), ApiError)
  assert.throws(() => found(undefined), { statusCode: 404 })
})

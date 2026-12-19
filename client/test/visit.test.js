import test from 'node:test'
import assert from 'node:assert/strict'
import { addDays, changeVisitDate, defaultVisit, guestLabel, moscow, visitError } from '../src/visit.js'

const now = { date: '2026-12-19', time: '18:00' }
const visit = { date: now.date, time: '20:00', guests: 2 }

test('Дата для посетителя из другого часового пояса определяется по Москве', () => {
  assert.deepEqual(moscow(new Date('2026-12-31T21:15:00Z')), { date: '2027-01-01', time: '00:15' })
})

test('Учитывается переход между месяцами и високосный февраль', () => {
  assert.equal(addDays('2028-02-28', 1), '2028-02-29')
  assert.equal(addDays('2026-12-31', 1), '2027-01-01')
})

test('Предложенный сеанс начинается в будущем, в том числе после закрытия', () => {
  assert.deepEqual(defaultVisit(now), visit)
  assert.deepEqual(defaultVisit({ ...now, time: '22:00' }), { ...visit, date: '2026-12-20', time: '18:00' })
})

test('Смена даты восстанавливает время после дня без оставшихся сеансов', () => {
  const late = { ...now, time: '22:10' }
  const today = changeVisitDate({ ...visit, date: '2026-12-20' }, late.date, late)
  assert.equal(today.time, '')
  assert.deepEqual(changeVisitDate(today, '2026-12-20', late), {
    date: '2026-12-20', time: '18:00', guests: 2,
  })
  assert.equal(changeVisitDate({ ...visit, time: '12:00' }, now.date, now).time, '20:00')
})

test('Начало текущего сеанса и время вне расписания недоступны', () => {
  for (const time of ['12:00', '18:00', '19:30', '23:00']) {
    assert.ok(visitError({ ...visit, time }, now))
  }
  assert.equal(visitError(visit, now), '')
})

test('Форма принимает даты до тридцатого дня включительно', () => {
  assert.equal(visitError({ ...visit, date: '2027-01-18' }, now), '')
  for (const date of ['2026-12-18', '2027-01-19', '2026-12-32', '']) {
    assert.ok(visitError({ ...visit, date }, now))
  }
})

test('Вместимость ограничена 1–8 гостями', () => {
  for (const guests of [1, 8]) assert.equal(visitError({ ...visit, guests }, now), '')
  for (const guests of [0, 9, 2.5, '']) assert.ok(visitError({ ...visit, guests }, now))
})

test('Подписи количества гостей согласованы с числом', () => {
  assert.deepEqual([1, 3, 5].map(guestLabel), ['1 гость', '3 гостя', '5 гостей'])
})

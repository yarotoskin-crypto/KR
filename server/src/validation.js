export class ApiError extends Error {
  constructor(status, message) {
    super(message)
    this.statusCode = status
  }
}

export function found(row) {
  if (!row) throw new ApiError(404, 'Запись не найдена')
  return row
}

export function body(value, fields) {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      Object.keys(value).some(key => !fields.includes(key))) {
    throw new ApiError(400, 'Проверьте поля запроса')
  }
  return value
}

export function string(value, label, min, max) {
  if (typeof value !== 'string' || value.includes('\0') ||
      value.trim().length < min || value.trim().length > max) {
    throw new ApiError(400, `${label}: от ${min} до ${max} символов`)
  }
  return value.trim()
}

export function integer(value, label, max = 2147483647) {
  if (!Number.isInteger(value) || value < 1 || value > max) {
    throw new ApiError(400, `${label}: ожидается целое число от 1 до ${max}`)
  }
  return value
}

// Приведение строки к числу допускается только в параметрах URL.
export function id(value) {
  if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value)) {
    throw new ApiError(400, 'Неверный идентификатор')
  }
  return integer(Number(value), 'Идентификатор')
}

// Москва живёт по UTC+3. Сравнение не зависит от часового пояса ОС и СУБД.
export function slot({ date, time, guests }, fromQuery = false, now = Date.now()) {
  const ms = typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date) ? Date.parse(date) : NaN
  if (!Number.isFinite(ms) || new Date(ms).toISOString().slice(0, 10) !== date) {
    throw new ApiError(400, 'Укажите существующую дату')
  }
  if (typeof time !== 'string' || !/^(12|14|16|18|20|22):00$/.test(time)) {
    throw new ApiError(400, 'Выберите двухчасовой сеанс с 12:00 до 22:00')
  }
  const instant = Date.parse(`${date}T${time}:00+03:00`)
  if (instant <= now || ms > now + 3 * 3600000 + 30 * 86400000) {
    throw new ApiError(400, 'Выберите будущее время в пределах 30 дней от сегодняшней даты')
  }
  if (fromQuery && typeof guests === 'string' && /^[1-8]$/.test(guests)) guests = Number(guests)
  return { start: date + ' ' + time, guests: integer(guests, 'Количество гостей', 8) }
}

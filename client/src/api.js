/**
 * Единый HTTP-клиент. Передаём токен только защищённым методам API.
 * Сигнал позволяет прервать запрос при навигации и смене фильтров.
 */
export async function request(path, { method = 'GET', body, token, signal } = {}) {
  const headers = { Accept: 'application/json' }
  if (token) headers.Authorization = 'Bearer ' + token
  if (body !== undefined) headers['Content-Type'] = 'application/json'

  let response
  try {
    response = await fetch('/api' + path, {
      method, headers, signal, body: JSON.stringify(body),
    })
  } catch (error) {
    if (error.name === 'AbortError') throw error
    throw new Error('Сервер недоступен. Проверьте подключение и повторите попытку.')
  }
  if (response.status === 204) return null
  const data = await response.json().catch(() => null)
  if (!response.ok || data === null) {
    const error = new Error(data?.message || 'Не удалось получить ответ от сервера.')
    error.status = response.status
    throw error
  }
  return data
}

export function query(values) {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(values)) {
    if (value !== '' && value != null) params.set(key, value)
  }
  return params.toString()
}

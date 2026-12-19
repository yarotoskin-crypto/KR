import { useEffect, useRef, useState } from 'react'
import { request } from './api'
import { authorized } from './session'

/** Данные привязаны к URL и номеру обновления. Старая выдача не мелькает на новом экране. */
export function useResource(path, secure = false, keepData = false) {
  const [version, setVersion] = useState(0)
  const [result, setResult] = useState({})
  useEffect(() => {
    if (!path) return
    const controller = new AbortController()
    const { signal } = controller
    const load = secure ? authorized : request
    load(path, { signal }).then(data => {
      if (!signal.aborted) setResult({ path, version, data })
    }).catch(err => {
      if (!signal.aborted) setResult(previous => ({
        path, version, error: err.message,
        data: keepData && previous.path === path ? previous.data : undefined,
      }))
    })
    return () => controller.abort()
  }, [path, version, secure, keepData])
  const ready = path && result.path === path && result.version === version
  return {
    data: ready || (keepData && result.path === path) ? result.data : null,
    error: ready ? result.error : '',
    busy: Boolean(path && !ready),
    reload: () => setVersion(n => n + 1),
  }
}

/** Общая обработка локальных ошибок формы и ответов на запросы изменения. */
export function useAction() {
  const pending = useRef(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function run(action) {
    if (pending.current) return
    pending.current = true
    setError('')
    setBusy(true)
    try {
      await action()
    } catch (err) {
      setError(err.message)
    } finally {
      pending.current = false
      setBusy(false)
    }
  }
  return { busy, error, setError, run }
}

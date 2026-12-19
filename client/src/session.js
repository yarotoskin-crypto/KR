import { create } from 'zustand'
import { request } from './api'

const storageKey = 'za-stolom.jwt'

/** Между запусками сохраняется только JWT. Профиль запрашиваем с сервера. */
export const useSession = create((set, get) => ({
  token: localStorage.getItem(storageKey),
  user: null,
  error: '',
  setUser: user => set({ user }),
  signIn({ user, token }) {
    localStorage.setItem(storageKey, token)
    set({ token, user, error: '' })
  },
  signOut(error = '') {
    localStorage.removeItem(storageKey)
    set({ token: null, user: null, error })
  },
  async restore() {
    const { token } = get()
    if (!token) return
    set({ error: '' })
    try {
      const user = await authorized('/me')
      if (token === get().token) set({ user })
    } catch (err) {
      if (token === get().token) set({ error: err.message })
    }
  },
}))

/** Поздний ответ от старой сессии не должен завершать новую. */
export async function authorized(path, options) {
  const { token, signOut } = useSession.getState()
  try {
    return await request(path, { ...options, token })
  } catch (err) {
    if (err.status === 401 && token === useSession.getState().token) {
      signOut('Срок действия сессии истёк. Войдите снова.')
    }
    throw err
  }
}

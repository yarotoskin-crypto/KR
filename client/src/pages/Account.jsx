import { useState } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { request } from '../api'
import { useAction } from '../hooks'
import { authorized, useSession } from '../session'
import { ErrorBox, Icon, Submit } from '../components'

function IdentityFields({ name, setName, email, setEmail }) {
  return <>
    {setName && <label>Имя
      <input autoComplete="name" required minLength={2} maxLength={60} value={name}
        onChange={e => setName(e.target.value)} />
    </label>}
    <label>Электронная почта
      <input type="email" autoComplete="email" required maxLength={254} value={email}
        placeholder="name@example.ru" onChange={e => setEmail(e.target.value)} />
    </label>
  </>
}

function validate(name, email) {
  if (name != null && name.trim().length < 2) throw new Error('В имени нужно не менее двух символов.')
  if (!/^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/.test(email.trim())) throw new Error('Проверьте адрес электронной почты.')
}

export function Auth({ register = false }) {
  const { user, signIn, error: sessionError } = useSession()
  const { state } = useLocation()
  const from = state?.from ?? '/'
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const action = useAction()
  if (user) return <Navigate to={from} replace />
  function submit(e) {
    e.preventDefault()
    action.run(async () => {
      validate(register ? name : null, email)
      if (!password.trim()) throw new Error('Пароль не может состоять только из пробелов.')
      const body = { email: email.trim(), password }
      if (register) body.name = name.trim()
      const data = await request(register ? '/auth/register' : '/auth/login', { method: 'POST', body })
      signIn(data)
    })
  }
  return <section className="account">
    <img className="account-art" src="/art/1.svg" alt="" />
    <h1>{register ? 'Регистрация' : 'Вход'}</h1>
    <form className="stack" onSubmit={submit}>
      <IdentityFields name={name} setName={register ? setName : null} email={email} setEmail={setEmail} />
      <label>Пароль
        <input required type="password" minLength={8} maxLength={72} value={password}
          autoComplete={register ? 'new-password' : 'current-password'}
          onChange={e => setPassword(e.target.value)} placeholder="От 8 до 72 символов" />
      </label>
      <ErrorBox message={action.error || sessionError} />
      <Submit busy={action.busy}>{register ? 'Зарегистрироваться' : 'Войти'} <Icon name="arrow" /></Submit>
    </form>
    <p>{register ? 'Есть аккаунт? ' : 'Впервые здесь? '}
      <Link to={register ? '/login' : '/register'} state={{ from }} replace>
        {register ? 'Войти' : 'Зарегистрироваться'}
      </Link>
    </p>
  </section>
}

export function Profile() {
  const { user, setUser, signOut } = useSession()
  const navigate = useNavigate()
  const [name, setName] = useState(user.name)
  const [email, setEmail] = useState(user.email)
  const [saved, setSaved] = useState(false)
  const action = useAction()
  function submit(e) {
    e.preventDefault()
    action.run(async () => {
      validate(name, email)
      const updated = await authorized('/me', {
        method: 'PATCH', body: { name: name.trim(), email: email.trim() },
      })
      setUser(updated)
      setName(updated.name)
      setEmail(updated.email)
      setSaved(true)
    })
  }
  return <section className="account">
    <h1>Мой профиль</h1>
    <form className="stack" onSubmit={submit} onChange={() => setSaved(false)}>
      <IdentityFields name={name} setName={setName} email={email} setEmail={setEmail} />
      <ErrorBox message={action.error} />
      {saved && <div role="status" className="success">Изменения сохранены</div>}
      <Submit busy={action.busy}>Сохранить</Submit>
    </form>
    <div className="actions">
      <Link to="/bookings">Мои бронирования</Link>
      <button className="text-button" onClick={() => { signOut(); navigate('/') }}>Выйти</button>
    </div>
  </section>
}

import { useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Link, Navigate, NavLink, Outlet, Route, Routes, useLocation } from 'react-router-dom'
import { useSession } from './session'
import { ErrorBox, Icon, Loading } from './components'
import { Catalog } from './pages/Catalog'
import { Restaurant } from './pages/Restaurant'
import { Auth, Profile } from './pages/Account'
import { Bookings, EditBooking } from './pages/Bookings'
import './styles.css'

function Private() {
  const user = useSession(s => s.user)
  const { pathname, search } = useLocation()
  return user ? <Outlet /> : <Navigate to="/login" replace state={{ from: pathname + search }} />
}

function App() {
  const { user, token, restore, error, signOut } = useSession()
  const { pathname } = useLocation()
  useEffect(() => { restore() }, [restore])
  useEffect(() => { window.scrollTo(0, 0) }, [pathname])
  return <>
    <a className="skip-link" href="#content" onClick={event => {
      event.preventDefault()
      document.getElementById('content').focus()
    }}>Перейти к содержанию</a>
    <header>
      <nav className="wrap" aria-label="Основная навигация">
        <Link className="brand" to="/"><img src="/mark.svg" alt="" />За столом</Link>
        <div className="nav-links">
          <NavLink to="/" end>Рестораны</NavLink>
          <NavLink to="/bookings">Мои бронирования</NavLink>
        </div>
        <NavLink className="account-link" to={user ? '/profile' : '/login'}>
          <Icon name="user" />{user ? 'Профиль' : 'Войти'}
        </NavLink>
      </nav>
    </header>
    <main className="wrap" id="content" tabIndex={-1}>
      {token && !user ? error ? <>
        <ErrorBox message={error} retry={restore} />
        <button className="text-button" onClick={() => signOut()}>Выйти</button>
      </> : <Loading /> : <Routes>
        <Route path="/" element={<Catalog />} />
        <Route path="/restaurants/:id" element={<Restaurant />} />
        <Route path="/login" element={<Auth key="login" />} />
        <Route path="/register" element={<Auth key="register" register />} />
        <Route element={<Private />}>
          <Route path="/profile" element={<Profile />} />
          <Route path="/bookings" element={<Bookings />} />
          <Route path="/bookings/:id/edit" element={<EditBooking />} />
        </Route>
        <Route path="*" element={<><h1>Страница не найдена</h1><Link to="/">К ресторанам</Link></>} />
      </Routes>}
    </main>
    <footer><div className="wrap"><span>За столом · Тамбов</span><span>Время московское</span></div></footer>
  </>
}

createRoot(document.getElementById('root')).render(<BrowserRouter><App /></BrowserRouter>)

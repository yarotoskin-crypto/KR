import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import { readFile, writeFile } from 'node:fs/promises'
import jwt from 'jsonwebtoken'
import { ApiError, body, found, string } from './validation.js'

const derive = promisify(scrypt)
const keyFile = new URL('../.jwt-secret', import.meta.url)
export async function secret() {
  const key = process.env.JWT_SECRET
  if (key?.length >= 32) return key
  if (key || process.env.NODE_ENV === 'production') {
    throw new Error('В server/.env нужен случайный JWT_SECRET длиной не менее 32 символов')
  }
  try {
    await writeFile(keyFile, randomBytes(32).toString('hex'), { flag: 'wx', mode: 0o600 })
  } catch (error) {
    if (error.code !== 'EEXIST') throw error
  }
  const local = (await readFile(keyFile, 'utf8')).trim()
  if (local.length < 32) throw new Error('Повреждён локальный ключ .jwt-secret')
  return local
}

function emailOf(raw) {
  const email = string(raw, 'Электронная почта', 5, 254).toLowerCase()
  if (!/^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/.test(email)) {
    throw new ApiError(400, 'Укажите корректный адрес электронной почты')
  }
  return email
}

function credentials(data) {
  const { password } = data
  if (typeof password !== 'string' || password.length < 8 || password.length > 72 || !password.trim()) {
    throw new ApiError(400, 'Пароль должен содержать от 8 до 72 символов')
  }
  return { email: emailOf(data.email), password }
}

// Фиксированный размер ключа позволяет сравнить результаты за постоянное время.
async function hash(password, salt) {
  return derive(password, salt, 64, { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 })
}

export function auth(app, db, key) {
  const session = user => ({
    user,
    token: jwt.sign({}, key, { subject: String(user.id), algorithm: 'HS256', expiresIn: '24h' })
  })

  app.decorateRequest('userId', null)
  app.decorate('authenticate', async req => {
    const token = /^Bearer (\S+)$/i.exec(req.headers.authorization ?? '')?.[1]
    if (!token) throw new ApiError(401, 'Для этого действия нужно войти')
    try {
      const decoded = jwt.verify(token, key, { algorithms: ['HS256'] })
      req.userId = Number(decoded.sub)
      if (!Number.isInteger(req.userId) || req.userId < 1 || !decoded.exp) throw new Error()
    } catch {
      throw new ApiError(401, 'Сеанс недействителен. Войдите снова')
    }
    const { rows } = await db.query('SELECT id FROM users WHERE id=$1', [req.userId])
    if (!rows.length) throw new ApiError(401, 'Пользователь не найден')
  })

  app.post('/auth/register', async (req, reply) => {
    const data = body(req.body, ['name', 'email', 'password'])
    const name = string(data.name, 'Имя', 2, 60)
    const { email, password } = credentials(data)
    const salt = randomBytes(16).toString('hex')
    const digest = (await hash(password, salt)).toString('hex')
    const { rows } = await db.query(
      'INSERT INTO users(name,email,password_hash) VALUES ($1,$2,$3) RETURNING id,name,email',
      [name, email, salt + ':' + digest])
    reply.code(201)
    return session(rows[0])
  })

  app.post('/auth/login', async req => {
    const { email, password } = credentials(body(req.body, ['email', 'password']))
    const { rows } = await db.query('SELECT id,name,email,password_hash FROM users WHERE email=$1', [email])
    const [salt, digest] = rows[0]?.password_hash.split(':') ?? ['0'.repeat(32), '0'.repeat(128)]
    const entered = await hash(password, salt)
    if (!timingSafeEqual(entered, Buffer.from(digest, 'hex')) || !rows.length) {
      throw new ApiError(401, 'Неверная почта или пароль')
    }
    const { id, name } = rows[0]
    return session({ id, name, email })
  })

  app.get('/me', { onRequest: app.authenticate }, async req => {
    const { rows } = await db.query('SELECT id,name,email FROM users WHERE id=$1', [req.userId])
    return found(rows[0])
  })

  app.patch('/me', { onRequest: app.authenticate }, async req => {
    const data = body(req.body, ['name', 'email'])
    const name = string(data.name, 'Имя', 2, 60)
    const { rows } = await db.query('UPDATE users SET name=$1,email=$2 WHERE id=$3 RETURNING id,name,email',
      [name, emailOf(data.email), req.userId])
    return found(rows[0])
  })
}

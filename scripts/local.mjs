import config from '../client/vite.config.js'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { connect, migrate } from '../server/src/db.js'
import { secret } from '../server/src/auth.js'
import { createApp } from '../server/src/app.js'
import { build, preview, createServer } from 'vite'

// Клиент и API запускаются в одном процессе. При остановке освобождаются оба порта.
if (existsSync('server/.env')) process.loadEnvFile('server/.env')
const dev = process.argv.includes('--dev')
const port = Number(process.env.PORT || 3000)
const host = process.env.HOST || '127.0.0.1'
const root = resolve('client')
const vite = { ...config, root, configFile: false }
const proxy = { '/api': 'http://' + (host === '0.0.0.0' ? '127.0.0.1' : host) + ':' + port }
const options = { host: '127.0.0.1', port: 5173, strictPort: true, proxy }
const key = await secret()
const db = await connect()
const app = createApp(db, key)
let web
let stopping = false
async function stop() {
  if (stopping) return
  stopping = true
  if (web?.close) await web.close()
  else web?.httpServer.close()
  await app.close()
}
try {
  await app.listen({ host, port })
  await migrate(db)
  if (dev) {
    web = await createServer({ ...vite, server: options })
    await web.listen()
  } else {
    await build(vite)
    web = await preview({ ...vite, preview: options })
  }
  console.log('\nЗа столом  ·  http://127.0.0.1:5173  ·  Остановка Ctrl+C\n')
  for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, stop)
} catch (error) {
  console.error('Ошибка запуска:', error.message)
  await stop()
  process.exitCode = 1
}


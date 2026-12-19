import { connect, migrate } from './db.js'
import { createApp } from './app.js'
import { secret } from './auth.js'

const db = await connect()
try {
  // 002_catalog.sql — однократное наполнение базы данными для демонстрации.
  await migrate(db)
  if (['migrate', 'seed'].includes(process.argv[2])) {
    console.log('Схема и демонстрационный каталог актуальны')
    await db.close()
  } else {
    const app = createApp(db, await secret(), true)
    await app.listen({ port: Number(process.env.PORT || 3000), host: process.env.HOST || '127.0.0.1' })
    for (const signal of ['SIGINT', 'SIGTERM']) {
      process.once(signal, () => app.close())
    }
  }
} catch (error) {
  await db.close()
  throw error
}

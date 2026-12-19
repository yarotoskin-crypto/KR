import { readdir, readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

const disk = fileURLToPath(new URL('../.data', import.meta.url))
const migrations = new URL('../migrations/', import.meta.url)

// Контракт для обоих вариантов PostgreSQL. exec вызывается только для файлов миграций.
export async function connect(url = process.env.DATABASE_URL, dataDir = disk) {
  if (!url) {
    const { PGlite } = await import('@electric-sql/pglite')
    const db = new PGlite(dataDir)
    await db.waitReady
    return db
  }
  const { Pool } = await import('pg')
  const pool = new Pool({ connectionString: url })
  pool.on('error', error => console.error('Ошибка фонового подключения к БД', error.message))
  return {
    query: (sql, params) => pool.query(sql, params),
    close: () => pool.end(),
    async transaction(work) {
      // BEGIN и все действия транзакции выполняются на одном соединении.
      const client = await pool.connect()
      try {
        await client.query('BEGIN')
        const result = await work({
          query: (sql, params) => client.query(sql, params),
          exec: sql => client.query(sql),
          lockMigrations: () => client.query('SELECT pg_advisory_xact_lock(73510, 1)')
        })
        await client.query('COMMIT')
        return result
      } catch (error) {
        await client.query('ROLLBACK')
        throw error
      } finally {
        client.release()
      }
    }
  }
}

export async function migrate(db) {
  const files = (await readdir(migrations)).filter(f => f.endsWith('.sql')).sort()
  await db.transaction(async tx => {
    // В отдельном PostgreSQL два процесса могут одновременно создавать таблицу учёта.
    // Берём транзакционную блокировку до CREATE, в PGlite транзакции уже идут по очереди.
    await tx.lockMigrations?.()
    await tx.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
      filename text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now()
    )`)
    await tx.query('LOCK TABLE schema_migrations IN EXCLUSIVE MODE')
    const { rows } = await tx.query('SELECT filename FROM schema_migrations')
    for (const file of files) {
      if (rows.some(row => row.filename === file)) continue
      await tx.exec(await readFile(new URL(file, migrations), 'utf8'))
      await tx.query('INSERT INTO schema_migrations(filename) VALUES ($1)', [file])
    }
  })
}

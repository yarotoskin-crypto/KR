import { build, createServer } from 'vite'
import config from './vite.config.js'

// Используем конфигурацию как ES-модуль без дополнительной сборки файла.
const options = { ...config, configFile: false }
if (process.argv.includes('--dev')) {
  const server = await createServer(options)
  await server.listen()
  server.printUrls()
} else {
  await build(options)
}

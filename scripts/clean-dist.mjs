/**
 * Оставляет в папке dist только текущую версию. Запускается после сборки (npm run dist).
 * Ничего не удаляет, если новая сборка не готова, и не трогает версию, которая сейчас открыта.
 */
import { closeSync, existsSync, openSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const { version, build, productName } = JSON.parse(
  readFileSync(new URL('../package.json', import.meta.url), 'utf8')
)
const dist = process.argv[2] ?? fileURLToPath(new URL('../dist', import.meta.url))

/** Запущенный файл Windows не даёт открыть на запись. Файл при проверке не меняется. */
function isRunning(file) {
  if (!existsSync(file)) return false
  try {
    closeSync(openSync(file, 'r+'))
    return false
  } catch {
    return true
  }
}

const installer = build.nsis.artifactName
  .replace('${productName}', productName)
  .replace('${version}', version)
  .replace('${ext}', 'exe')
if (!existsSync(join(dist, version, installer))) {
  console.error(`Сборка ${version} не найдена, старые версии не тронуты.`)
  process.exit(1)
}

for (const name of readdirSync(dist)) {
  if (name === version) continue
  const path = join(dist, name)
  const programs = [join(path, 'win-unpacked', `${productName}.exe`), join(path, `${productName}.exe`)]
  if (name.endsWith('.exe')) programs.push(path)
  if (programs.some(isRunning)) {
    console.warn(`Пропущено: ${name}. Программа открыта, эта версия удалится при следующей сборке.`)
    continue
  }
  rmSync(path, { recursive: true, force: true, maxRetries: 3 })
  console.log(`Удалено: ${name}`)
}

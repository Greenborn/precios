import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const rootDir = dirname(dirname(fileURLToPath(import.meta.url)))
const pkg = JSON.parse(readFileSync(join(rootDir, 'package.json'), 'utf8'))

const payload = {
  version: pkg.version,
  buildTime: new Date().toISOString(),
}

mkdirSync(join(rootDir, 'public'), { recursive: true })
writeFileSync(join(rootDir, 'public', 'version.json'), JSON.stringify(payload, null, 2) + '\n')

console.log(`[generate-version] public/version.json -> v${payload.version}`)

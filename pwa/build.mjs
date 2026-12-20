import { createHash } from 'node:crypto'
import { cpSync, readFileSync, readdirSync, writeFileSync, rmSync } from 'node:fs'

const output = 'dist-pages'
const read = (path) => readFileSync(path, 'utf8')
const hash = (bytes) => createHash('sha256').update(bytes)
cpSync('pwa/icons', output + '/icons', { recursive: true })
cpSync('pwa/manifest.webmanifest', output + '/manifest.webmanifest')
const files = readdirSync(output, { recursive: true, withFileTypes: true })
  .filter((f) => f.isFile())
  .map((f) => (f.parentPath + '/' + f.name).replaceAll('\\', '/').slice(output.length + 1))
  .sort()
const integrity = Object.fromEntries(
  files.map((file) => [file, 'sha256-' + hash(readFileSync(output + '/' + file)).digest('base64')]),
)
const template = read('pwa/worker.js')
const version = hash(template + JSON.stringify(integrity))
  .digest('hex')
  .slice(0, 20)
writeFileSync(
  output + '/sw.js',
  `const version = '${version}'\nconst files = ${JSON.stringify(integrity, null, 2)}\n` + template,
)
writeFileSync(output + '/.nojekyll', '')
const licenses = ['react', 'react-dom', 'scheduler', 'lucide-react', '@fontsource-variable/manrope']
writeFileSync(
  output + '/licenses.txt',
  licenses.map((name) => name + '\n' + read('node_modules/' + name + '/LICENSE')).join('\n\n'),
)
// Only replace generated assets. Keep the project's Markdown and screenshot.
rmSync('docs/assets', { recursive: true, force: true })
cpSync(output, 'docs', { recursive: true })
console.log('Pages:', version, files.length, 'offline resources')

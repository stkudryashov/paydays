// Bundle the same built renderer as one local document, with a CSP pinned
// to this exact script. No server, extensions, or Electron APIs are required.
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { extname } from 'node:path'

const files = readdirSync('dist/assets')
const source = (name) => readFileSync('dist/assets/' + name, 'utf8')
const mime = { '.png': 'image/png', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' }
const embed = (name) =>
  'data:' + mime[extname(name)] + ';base64,' + readFileSync('dist/' + name).toString('base64')
const icon = embed('icon.svg')
const code = source(files.find((f) => f.endsWith('.js')))
  .replaceAll('./icon.svg', icon)
  .replaceAll('</script>', '<\\/script>')
const hash = createHash('sha256').update(code).digest('base64')
let css = source(files.find((f) => f.endsWith('.css')))
for (const name of files.filter((f) => extname(f) in mime)) {
  css = css.replaceAll('./' + name, embed('assets/' + name))
}
const libraries = ['react', 'react-dom', 'scheduler', 'lucide-react', '@fontsource-variable/manrope']
const licenses = libraries
  .map((name) => name + '\n' + readFileSync('node_modules/' + name + '/LICENSE', 'utf8'))
  .join('\n\n')
mkdirSync('release', { recursive: true })
const html = readFileSync('dist/index.html', 'utf8')
  .replace('./icon.svg', icon)
  .replace("default-src 'self';", "default-src 'none'; script-src 'sha256-" + hash + "';")
  .replace(/<script [^>]+><\/script>/, () => '<script type="module">' + code + '</script>')
  .replace(/<link rel="stylesheet" [^>]+>/, () => '<style>' + css + '</style>')
  .replace(
    '</body>',
    () =>
      '<template id="licenses">' +
      licenses.replaceAll('&', '&amp;').replaceAll('<', '&lt;') +
      '</template></body>',
  )
writeFileSync('release/Oklad.html', html)

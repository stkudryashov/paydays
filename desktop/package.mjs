import { packager } from '@electron/packager'
import { execFileSync } from 'node:child_process'
import { readFile, writeFile, mkdir, rm } from 'node:fs/promises'
import path from 'node:path'
import { extractFile } from '@electron/asar'
import { strict as assert } from 'node:assert'
import manifest from '../package.json' with { type: 'json' }

const out = path.resolve('release')
const supported = ['win32-x64', 'darwin-arm64', 'darwin-x64']
const requested =
  process.argv[2] ?? (process.platform === 'darwin' ? 'darwin-' + process.arch : 'win32-x64')
const targets = requested === 'all' ? supported : [requested]
const run = (command, args, cwd) => execFileSync(command, args, { cwd, stdio: 'inherit' })

await mkdir(out, { recursive: true })
const licenses = path.join(out, 'THIRD-PARTY-NOTICES.txt')
const libraries = ['react', 'react-dom', 'scheduler', 'lucide-react', '@fontsource-variable/manrope']
const notices = await Promise.all(
  libraries.map(
    async (name) => name + '\n' + (await readFile('node_modules/' + name + '/LICENSE', 'utf8')),
  ),
)
await writeFile(licenses, notices.join('\n\n'))

for (const target of targets) {
  if (!supported.includes(target)) throw new Error('Возможные цели сборки: ' + supported.join(', '))
  const [platform, arch] = target.split('-')
  const mac = platform === 'darwin'
  const [dir] = await packager({
    dir: '.',
    out,
    platform,
    arch,
    name: 'Oklad',
    executableName: 'Oklad',
    appBundleId: 'ru.oklad.paydays',
    appCategoryType: 'public.app-category.finance',
    icon: path.resolve('desktop/icon'),
    win32metadata: { ProductName: manifest.productName, FileDescription: manifest.description },
    electronZipDir: process.env.ELECTRON_ZIP_DIR,
    extraResource: [licenses],
    asar: true,
    prune: false,
    // Vite bundles all renderer dependencies. Keep source, tests and local files out.
    ignore: (file) => !!file && !/^\/(dist(\/.*)?|desktop(\/main\.cjs)?|package\.json)$/.test(file),
    overwrite: true,
  })

  const app = path.join(dir, 'Oklad.app')
  const resources = mac ? path.join(app, 'Contents', 'Resources') : path.join(dir, 'resources')
  for (const file of [manifest.main, 'dist/index.html']) {
    assert.deepEqual(extractFile(path.join(resources, 'app.asar'), file), await readFile(file))
  }

  if (mac) {
    // An ad-hoc signature seals the modified app bundle. It isn't a Developer ID.
    if (process.platform === 'darwin') {
      run('codesign', ['--force', '--deep', '--sign', '-', app])
      run('codesign', ['--verify', '--deep', '--strict', app])
    } else {
      run(process.env.RCODESIGN ?? 'rcodesign', ['sign', app])
    }
  }

  const zip = path.join(out, 'Oklad-' + manifest.version + '-' + target + '.zip')
  await rm(zip, { force: true })
  if (process.platform === 'win32') {
    run('tar.exe', ['-a', '-cf', zip, path.basename(dir)], out)
  } else {
    // Keep symlinks in the macOS framework and all Electron license notices.
    run('zip', ['-qry', '-3', zip, mac ? '.' : path.basename(dir)], mac ? dir : out)
  }
  console.log(zip)
}

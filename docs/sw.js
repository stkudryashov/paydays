const version = 'ea9fcab6cfe3cbf3932a'
const files = {
  "assets/index-B23fnX_M.js": "sha256-llMspwXjjrveN8Y8sOCP3zz2Vhc6ZNC3A/Pyy/AAcwc=",
  "assets/index-CjQPmPO8.css": "sha256-dkpdR10Mso+Db+DgRq4hXblo/pshWJJ9/a5CS5wqHp8=",
  "assets/manrope-cyrillic-wght-normal-DfGDO6bq.woff2": "sha256-RHxJWDsbc1zG9WYVHbHSQ1TOxBB2xV3ZhFXPvenoBsE=",
  "assets/manrope-greek-wght-normal-DYTlBpHj.woff2": "sha256-5QfBCcMXibM5lGRrRX7iiGOTJFFjVyUGB8mxOYGG4Gk=",
  "assets/manrope-latin-ext-wght-normal-C-cYlMBm.woff2": "sha256-L3M1EZB1sgefHYglMLvBhyhGFhK/kHQyA9c6dKSPTZs=",
  "assets/manrope-latin-wght-normal-B6Sd7_ZV.woff2": "sha256-jC3vAkwb8xqs82JK48TXASabTsPcdlwEgwg58NNrLZ4=",
  "assets/manrope-vietnamese-wght-normal-CYN2vEce.woff2": "sha256-2/ZNlzs5h4RN8wmSyT9H0krIk17oybHjIJQq6xs2dwM=",
  "assets/mountains-CTgAxJFa.png": "sha256-aKESpt1HVr9YpeWymr8UfIHKdDDA937zZHZfTXjbw7Y=",
  "icon.svg": "sha256-LqZdg1hkbWo+uZ/9P8CiHzVITErtRUKNODgl5q+vUEI=",
  "icons/apple-touch-icon.png": "sha256-ZxpG7ZLbA2MT+VBcgHwodEjHMiz4Mksz3fR/Wfwhzxk=",
  "icons/icon-192.png": "sha256-KN9HrgtSy6CaxvWyGHEPlZWt8WNoEHyH4jq4qzQH+jE=",
  "icons/icon-512.png": "sha256-kbkhCqxmnb+Si+FWoFT/r21TcSyb3dIez/6w6+4OyPw=",
  "icons/maskable.png": "sha256-UuVKwdUKVAE2dM0X1DFt/SBZDByGshg01V/cPvcEvOU=",
  "index.html": "sha256-M3T2KSL76zas5ZlKkV9Zmu9jb3wT2zvs4wqR4w6pDrY=",
  "manifest.webmanifest": "sha256-zeu/DN2tcr9qG6QEh+9YnTOmN4uguXiA4b4lj8rx4/U="
}
// The build prepends a content version and the integrity map of local resources.
const prefix = 'oklad:' + self.registration.scope + ':'
const cacheName = prefix + version
const root = self.registration.scope
self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(cacheName)
      // Reject the complete installation if the network or CDN delivered a mix of versions.
      await cache.addAll(
        Object.entries(files).map(
          ([file, integrity]) => new Request(new URL(file, root), { cache: 'reload', integrity }),
        ),
      )
    })(),
  )
})
self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) {
        if (key.startsWith(prefix) && key !== cacheName) await caches.delete(key)
      }
      await self.clients.claim()
    })(),
  )
})
self.addEventListener('message', (event) => {
  if (event.data === 'apply-update') event.waitUntil(self.skipWaiting())
})
self.addEventListener('fetch', (event) => {
  const request = event.request
  if (request.method !== 'GET' || !request.url.startsWith(root)) return
  const path = request.url.slice(root.length).split('?')[0] || 'index.html'
  if (!Object.hasOwn(files, path)) return
  event.respondWith(
    (async () => {
      const cache = await caches.open(cacheName)
      return (await cache.match(new URL(path, root))) || fetch(request)
    })(),
  )
})

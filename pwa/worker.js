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

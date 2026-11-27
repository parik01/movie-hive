// Deliberately network-first: never cache auth responses, library data or streams.
const CACHE = 'movie-hive-offline-v1'
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.add('/offline.html')))
})
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key=>key.startsWith('movie-hive-offline-')&&key!==CACHE).map(key=>caches.delete(key)))).then(()=>self.clients.claim()))
})
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url)
  if(event.request.method!=='GET'||url.origin!==self.location.origin||event.request.mode!=='navigate'||url.pathname.startsWith('/api/'))return
  event.respondWith(fetch(event.request).catch(async()=>await caches.match('/offline.html')||new Response('Movie Hive: offline',{status:503})))
})

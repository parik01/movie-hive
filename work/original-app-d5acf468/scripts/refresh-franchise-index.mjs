// Prepare a complete collection index for the deployed catalog from official TMDB metadata.
// Run on a development/staging host with the existing token in the environment.
// Does not edit production or publish automatically. Usage: node scripts/refresh-franchise-index.mjs
import { readFile, writeFile, rename } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { setTimeout as sleep } from 'node:timers/promises'

const token = process.env.MOVIE_HIVE_TMDB_TOKEN
if (!token) throw new Error('MOVIE_HIVE_TMDB_TOKEN must be set (never put it in source control).')
const origin = process.env.MOVIE_HIVE_CATALOG_ORIGIN || 'http://127.0.0.1:4178'
const mapPath = fileURLToPath(new URL('../../catalog-data/film-collections.json', import.meta.url))
const indexPath = fileURLToPath(new URL('../app/cmps/views/film/view/franchise-index.ts', import.meta.url))
const checkpointPath = mapPath + '.checkpoint'
const original = JSON.parse(await readFile(mapPath, 'utf8'))
let state = { byFilm: { ...original }, checked: {} }
try {
  const saved = JSON.parse(await readFile(checkpointPath, 'utf8'))
  if (saved.byFilm && saved.checked) state = saved
} catch {}
async function atomicWrite(path, value) {
  await writeFile(path + '.tmp', value, 'utf8')
  await rename(path + '.tmp', path)
}
const movies = new Map()
for (const kind of ['movie', 'cartoon', 'anime']) {
  let page = 1
  while (true) {
    const url = new URL('/api/catalog', origin)
    url.search = new URLSearchParams({ kind, page: String(page), sort: 'oldest', adult: '1' })
    const response = await fetch(url, { signal: AbortSignal.timeout(20_000) })
    if (!response.ok) throw new Error('Catalog HTTP ' + response.status)
    const data = await response.json()
    if (!Array.isArray(data.items)) throw new Error('Invalid catalog response')
    for (const item of data.items) {
      const tmdb = Number(item.tmdb_id)
      if (item.tmdb_type === 'movie' && Number.isSafeInteger(tmdb) && tmdb > 0 &&
        Number.isSafeInteger(item.id) && item.id > 0) movies.set(item.id, tmdb)
    }
    if (!data.items.length || page * 48 >= data.total) break
    page++
  }
}
console.log('Movie entries to verify:', movies.size)
let pending = 0, failures = 0
const stale = 7 * 24 * 60 * 60 * 1000
for (const [id, tmdb] of movies) {
  if (Date.now() - Number(state.checked[id] || 0) < stale) continue
  try {
    let response
    for (let attempt = 0; attempt < 3; attempt++) {
      response = await fetch('https://api.themoviedb.org/3/movie/' + tmdb, {
        headers: { Authorization: 'Bearer ' + token }, signal: AbortSignal.timeout(10_000),
      })
      if (response.status === 401 || response.status === 403) throw Object.assign(new Error('TMDB authorization failed'), { fatal: true })
      if (response.status !== 429 && response.status < 500) break
      const retry = Number(response.headers.get('retry-after'))
      await sleep(Number.isFinite(retry) && retry > 0 ? Math.min(retry * 1000, 60_000) : 2000 * (attempt + 1))
    }
    if (!response.ok) throw new Error('TMDB HTTP ' + response.status)
    const data = await response.json()
    if (data.id !== tmdb) throw new Error('Metadata ID mismatch')
    const collection = data.belongs_to_collection?.id
    if (Number.isSafeInteger(collection) && collection > 0) state.byFilm[id] = collection
    else if (data.belongs_to_collection === null) delete state.byFilm[id]
    else throw new Error('Unconfirmed collection metadata')
    state.checked[id] = Date.now()
  } catch (error) {
    if (error.fatal) throw error
    failures++
  }
  if (++pending % 50 === 0) await atomicWrite(checkpointPath, JSON.stringify(state))
  await sleep(250)
}
await atomicWrite(checkpointPath, JSON.stringify(state))
if (failures) throw new Error(failures + ' unverified entries; checkpoint saved. Rerun before publishing.')
const groups = new Map()
for (const [id, collection] of Object.entries(state.byFilm)) {
  if (!Number.isSafeInteger(Number(id)) || Number(id) <= 0 || !Number.isSafeInteger(collection) || collection <= 0) continue
  const members = groups.get(collection) || []
  members.push(Number(id)); groups.set(collection, members)
}
const multi = [...groups.values()].filter(ids => ids.length > 1).map(ids => ids.sort((a,b)=>a-b)).sort((a,b)=>a[0]-b[0])
// Output candidates for review, not the live map or client index.
await atomicWrite(mapPath + '.candidate', JSON.stringify(state.byFilm, null, 2) + '\n')
await atomicWrite(indexPath + '.candidate', '// Generated from verified TMDB collection metadata.\nexport const indexedCollections: readonly (readonly number[])[] = ' + JSON.stringify(multi) + '\n')
// A membership index alone cannot detect films absent from the local catalog.
const catalogTmdb = new Set(movies.values())
const missingParts = [], unverifiedCollections = []
for (const collection of [...groups.keys()].sort((a,b)=>a-b)) {
  try {
    let response
    for (let attempt=0; attempt<3; attempt++) {
      response=await fetch('https://api.themoviedb.org/3/collection/'+collection, {
        headers:{Authorization:'Bearer '+token}, signal:AbortSignal.timeout(10_000),
      })
      if(response.status===401||response.status===403) throw Object.assign(new Error('TMDB authorization failed'),{fatal:true})
      if(response.status!==429&&response.status<500) break
      const delay=Number(response.headers.get('retry-after'))
      await sleep(Number.isFinite(delay)&&delay>0?Math.min(delay*1000,60_000):2000*(attempt+1))
    }
    if(!response.ok) throw new Error('HTTP '+response.status)
    const result=await response.json()
    if(result.id!==collection||!Array.isArray(result.parts)) throw new Error('Collection identity mismatch')
    for(const part of result.parts){
      if(!Number.isSafeInteger(part.id)||part.id<=0||catalogTmdb.has(part.id)) continue
      const released=typeof part.release_date==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(part.release_date)&&part.release_date<=new Date().toISOString().slice(0,10)
      missingParts.push({collection,collectionName:result.name,tmdbId:part.id,title:part.title,releaseDate:part.release_date||null,status:released?'released':'upcoming-or-unknown'})
    }
  } catch(error) {
    if(error.fatal) throw error
    unverifiedCollections.push({collection,error:String(error)})
  }
  await sleep(250)
}
await atomicWrite(mapPath+'.coverage-report.json',JSON.stringify({checkedCollections:groups.size-unverifiedCollections.length,missingParts,unverifiedCollections},null,2)+'\n')
console.log('Collection coverage report:',missingParts.length,'absent parts,',unverifiedCollections.length,'unverified collections. Review released titles; do not import upcoming or unrelated entries automatically.')
if(unverifiedCollections.length) throw new Error('Collection completeness audit incomplete; review report before publishing.')
console.log('Review candidate files before replacing the current index:', multi.length, 'collections.')

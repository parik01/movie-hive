import { readFile, writeFile } from 'node:fs/promises'

// The token is read only from the process environment and is never saved or logged.
const token = process.env.MOVIE_HIVE_TMDB_TOKEN
if (!token) throw new Error('Set MOVIE_HIVE_TMDB_TOKEN in the current shell')
const data = new URL('./catalog-data/', import.meta.url)
const read = async name => JSON.parse(await readFile(new URL(name, data), 'utf8'))
const movies = await read('expansion-movies.json')
const shows = await read('expansion-tvmaze.json')
const wiki = await read('russian-wikidata.json')
const tvTitles = await read('tv-russian-titles.json')
const credits = await read('film-credits.json')
const path = new URL('tmdb-localization.json', data)
let saved
try { saved = await read('tmdb-localization.json') } catch { saved = {} }
const rows = [...movies, ...shows].filter(row => {
  const title = tvTitles[String(row.id)] || wiki[String(row.id)]?.title || row.title
  const overview = wiki[String(row.id)]?.overview || row.overview || ''
  const cast = row.cast || credits[String(row.tmdb_id)]?.cast || ''
  return !/[А-Яа-яЁё]/.test(title) || !/[А-Яа-яЁё]/.test(overview) || (row.kind !== 'cartoon' && !cast)
})

async function get(pathname, params = {}) {
  const url = new URL('https://api.themoviedb.org/3/' + pathname)
  url.search = new URLSearchParams({ language: 'ru-RU', ...params })
  for (let retry = 0; retry < 4; retry++) {
    const response = await fetch(url, {
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
      signal: AbortSignal.timeout(12000),
    })
    if (response.ok) return response.json()
    if (response.status === 404) return null
    if (response.status !== 429 && response.status < 500) throw new Error(`TMDB returned HTTP ${response.status}`)
    await new Promise(resolve => setTimeout(resolve, 5000 * (retry + 1)))
  }
  throw new Error('TMDB temporarily unavailable')
}

let processed = 0
for (const row of rows) {
  const key = String(row.id)
  if (Object.hasOwn(saved, key)) continue
  let type = row.tmdb_type
  let id = row.tmdb_id
  if (!id && row.imdb_id) {
    const result = await get(`find/${encodeURIComponent(row.imdb_id)}`, { external_source: 'imdb_id' })
    const match = type === 'tv' ? result?.tv_results?.[0] : result?.movie_results?.[0]
    id = match?.id
  }
  if (!id || !['movie', 'tv'].includes(type)) {
    saved[key] = {}
  } else {
    const item = await get(`${type}/${id}`, { append_to_response: 'credits' })
    if (!item) saved[key] = {}
    else {
      const cast = (item.credits?.cast ?? []).slice(0, 4)
      const photos = Object.fromEntries(cast.flatMap(person => person.name && person.profile_path ? [[person.name, person.profile_path]] : []))
      const director = item.credits?.crew?.find(person => person.job === 'Director')
      if (director?.name && director.profile_path) photos[director.name] = director.profile_path
      saved[key] = {
        tmdb_id: id, tmdb_type: type,
        ...(/[А-Яа-яЁё]/.test(item.title || item.name || '') && { title: item.title || item.name }),
        ...(/[А-Яа-яЁё]/.test(item.overview || '') && { overview: item.overview }),
        ...(cast.length && { cast: cast.map(person => person.name).filter(Boolean).join('|') }),
        ...(director?.name && { director: director.name }),
        ...(Object.keys(photos).length && { people_photos: JSON.stringify(photos) }),
      }
    }
  }
  await writeFile(path, JSON.stringify(saved))
  processed++
  if (processed % 50 === 0) console.log('Processed', processed, 'of', rows.length)
  await new Promise(resolve => setTimeout(resolve, 300))
}
console.log('Done. Saved records:', Object.keys(saved).length)

import { compareByRating, compareByPopularity, isSeries } from './app/cmps/views/film/view/catalog-ranking'
import { collectionPartIds, ERA_POLICY, publicMovieVisible } from './app/cmps/views/film/view/catalog-era'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { CATALOG_PAGE_SIZE, similarFilm, type CatalogFilm, type CatalogSeries, type CatalogSummary } from './app/cmps/views/film/view/local-catalog'
import { alternateCatalogQuery, createCatalogFilter, filterCatalog } from './app/utils/workspace-films'
import { fetchProviderEpisodes, type CatalogEpisode } from './app/cmps/views/film/view/episode-provider'

import { knownFilmSeriesFor, orderedFilmParts } from './app/cmps/views/film/view/franchise-order'

const universes = [
  { name: 'Паучьи вселенные', ids: [324857, 569094] },
  { name: 'Волшебный мир Гарри Поттера', ids: [671, 672, 673, 674, 675, 767, 12444, 12445, 259316, 338952, 338953] },
  { name: 'Во все тяжкие', ids: [-100042, 559969] },
]

function summarize(film: CatalogFilm): CatalogSummary {
  const { id, title, kind, release_year, release_date, poster_path, poster_url, vote_average, vote_count, tmdb_type, tmdb_id, genres } = film
  return { id, title, kind, release_year, release_date, poster_path, poster_url, vote_average, vote_count, tmdb_type, tmdb_id, genres }
}

const matchTitle = (title: string) => title.normalize('NFKC').toLocaleLowerCase('ru').replace(/ё/g, 'е').replace(/[^\p{L}\p{N}]+/gu, ' ').trim()

async function readImportQueries(request: IncomingMessage): Promise<Record<string, unknown>[]> {
  let body = ''
  request.setEncoding('utf8')
  for await (const chunk of request) {
    body += chunk
    if (body.length > 64_000) throw new Error('Import query too large')
  }
  const value: unknown = JSON.parse(body)
  if (!Array.isArray(value) || value.length > 96 || value.some(item => !item || typeof item !== 'object' || Array.isArray(item))) throw new Error('Invalid import query')
  return value as Record<string, unknown>[]
}

function adultTitle(film: CatalogFilm) {
  return /^(true|1)$/i.test(String(film.adult ?? '')) || String(film.genres ?? '').split(', ').includes('Adult')
}

const discoveryTypes = ['movie', 'tv', 'anime', 'movie', 'movie', 'tv', 'cartoon', 'movie', 'anime', 'movie', 'tv', 'movie'] as const
type DiscoveryType = typeof discoveryTypes[number]

function discoveryType(film: CatalogFilm): DiscoveryType {
  return film.kind === 'tv' || film.kind === 'anime' || film.kind === 'cartoon' ? film.kind : 'movie'
}

function catalogYear(film: CatalogFilm) {
  const year = Number(film.release_year)
  return Number.isInteger(year) && year >= 1880 && year < 2100 ? year : 0
}

function catalogPopularity(film: CatalogFilm) {
  const popularity = Number(film.popularity)
  return Number.isFinite(popularity) ? Math.max(0, popularity) : 0
}

function compareNewest(first: CatalogFilm, second: CatalogFilm) {
  return catalogYear(second) - catalogYear(first) ||
    (second.release_date ?? '').localeCompare(first.release_date ?? '') ||
    catalogPopularity(second) - catalogPopularity(first) || first.id - second.id
}

function rankDiscovery(films: CatalogFilm[]) {
  const groups: Record<DiscoveryType, CatalogFilm[]> = { movie: [], tv: [], anime: [], cartoon: [] }
  for (const film of new Map(films.map(film => [film.id, film])).values()) groups[discoveryType(film)].push(film)

  for (const group of Object.values(groups)) {
    if (group.length && group.every(isSeries)) { group.sort(compareByPopularity); continue }
    const newestYear = group.reduce((latest, film) => Math.max(latest, catalogYear(film)), 0)
    const maxPopularity = Math.log1p(group.reduce((highest, film) => Math.max(highest, catalogPopularity(film)), 0))
    const scores = new Map(group.map(film => {
      const year = catalogYear(film)
      const age = year ? newestYear - year : 15
      const rating = Math.min(10, Math.max(0, Number(film.vote_average) || 0)) / 10
      const popularity = maxPopularity ? Math.log1p(catalogPopularity(film)) / maxPopularity : 0
      return [film.id, (0.35 + rating * 0.65 + popularity * 1.6) * 0.82 ** age]
    }))
    const recent = new Date()
    recent.setUTCFullYear(recent.getUTCFullYear() - 1)
    const cutoff = recent.toISOString().slice(0, 10)
    const releasedRecently = (film: CatalogFilm) => film.release_date !== undefined && film.release_date >= cutoff
    group.sort((first, second) => {
      const firstRecent = releasedRecently(first)
      const secondRecent = releasedRecently(second)
      if (firstRecent !== secondRecent) return Number(secondRecent) - Number(firstRecent)
      if (firstRecent) return catalogPopularity(second) - catalogPopularity(first) || compareNewest(first, second)
      return scores.get(second.id)! - scores.get(first.id)! || compareNewest(first, second)
    })
  }

  // Interleave the full filtered result so pagination never restarts a group.
  const offsets: Record<DiscoveryType, number> = { movie: 0, tv: 0, anime: 0, cartoon: 0 }
  const remaining = Object.values(groups).reduce((count, group) => count + group.length, 0)
  const ranked: CatalogFilm[] = []
  while (ranked.length < remaining) {
    for (const type of discoveryTypes) {
      const film = groups[type][offsets[type]]
      if (!film) continue
      ranked.push(film)
      offsets[type]++
    }
  }
  return ranked
}

function shuffleKey(id: number, seed: number) {
  let key = Math.imul((id ^ seed) >>> 0, 0x45d9f3b)
  key = Math.imul(key ^ (key >>> 16), 0x45d9f3b)
  return (key ^ (key >>> 16)) >>> 0
}

function escapeMeta(value: string) {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
}

function filmPreview(film: CatalogFilm | undefined) {
  const base = 'https://movie-hive-gamma.vercel.app'
  const href = film ? `${base}/film/${film.id}` : base
  const title = film ? [film.title, film.release_year ? `(${film.release_year})` : ''].filter(Boolean).join(' ') : 'Что смотреть будем?'
  const description = String(film?.overview || film?.tagline || 'Каталог фильмов, сериалов и аниме Movie Hive').replace(/\s+/g, ' ').slice(0, 300)
  const poster = String(film?.poster_url || film?.poster_path || '')
  const image = /^https:\/\//i.test(poster) ? poster : /^\/(?!\/)[a-z0-9_./-]+$/i.test(poster) ? `https://image.tmdb.org/t/p/w500${poster}` : `${base}/og.jpg`
  const tags = { 'og:type': 'website', 'og:title': title, 'og:description': description, 'og:url': href, 'og:image': image, 'og:locale': 'ru_RU' }
  return `<!doctype html><html lang="ru"><head><meta charset="utf-8"><title>${escapeMeta(title)}</title><link rel="canonical" href="${href}">${Object.entries(tags).map(([key, value]) => `<meta property="${key}" content="${escapeMeta(value)}">`).join('')}<meta name="twitter:card" content="summary_large_image"></head><body><a href="${href}">${escapeMeta(title)}</a></body></html>`
}

async function excludedCatalogIds(request: IncomingMessage) {
  let body = ''
  for await (const chunk of request) {
    body += chunk.toString()
    if (body.length > 256_000) throw new Error('Catalog query too large')
  }
  const ids: unknown = JSON.parse(body)
  if (!Array.isArray(ids) || !ids.every(Number.isSafeInteger)) throw new Error('Invalid catalog query')
  return new Set<number>(ids)
}

export function createCatalogApi(catalog: CatalogFilm[], collectionByFilm: Record<string, number>, hiveOnly: CatalogFilm[] = []) {
  const preservedParts = collectionPartIds(collectionByFilm)
  const visible = (film: CatalogFilm) => publicMovieVisible(film, preservedParts) || !!knownFilmSeriesFor(film.id)
  const publicCatalog = catalog.every(visible) ? catalog : catalog.filter(visible)
  const decades = [...new Set(publicCatalog.map(film => Math.floor(Number(film.release_year) / 10) * 10)
    .filter(year => Number.isInteger(year) && year >= 1880))].sort((a, b) => b - a)
  const episodeCache = new Map<number, { expires: number; request: Promise<CatalogEpisode[]> }>()
  function loadEpisodes(film: CatalogFilm): Promise<CatalogEpisode[]> {
    if (typeof film.tmdb_seasons === 'string') {
      const seasons = JSON.parse(film.tmdb_seasons) as [number, number][]
      return Promise.resolve(seasons.flatMap(([season, count]) =>
        Array.from({ length: Math.min(1000, Math.max(0, count)) }, (_, index) => ({ season, episode: index + 1 }))))
    }
    const cached = episodeCache.get(film.id)
    if (cached && cached.expires > Date.now()) return cached.request
    const request = fetchProviderEpisodes(film.id, String(film.imdb_id ?? ''), AbortSignal.timeout(8000)).catch(error => {
      episodeCache.delete(film.id)
      throw error
    })
    if (episodeCache.size >= 500) episodeCache.delete(episodeCache.keys().next().value!)
    episodeCache.set(film.id, { expires: Date.now() + 3_600_000, request })
    return request
  }
  const extraDetails = new Map<number, Promise<Partial<CatalogFilm>>>()
  function loadExtra(film: CatalogFilm): Promise<Partial<CatalogFilm>> {
    const existing = extraDetails.get(film.id)
    if (existing) return existing
    const task = (async (): Promise<Partial<CatalogFilm>> => {
      if (film.id <= -1000000 && film.id > -2000000) {
        const showId = -1000000 - film.id
        const response = await fetch(`https://api.tvmaze.com/shows/${showId}?embed[]=cast&embed[]=akas`, { signal: AbortSignal.timeout(8000) })
        if (!response.ok) throw new Error('TVmaze unavailable')
        const show = await response.json() as { runtime?: number; averageRuntime?: number; _embedded?: { cast?: { person?: { name?: string; image?: { medium?: string } } }[]; akas?: { name: string; country?: { code?: string } }[] } }
        const cast = (show._embedded?.cast ?? []).flatMap(item => item.person?.name ? [item.person] : []).slice(0, 8)
        const photos = Object.fromEntries(cast.flatMap(person => person.name && person.image?.medium ? [[person.name, person.image.medium]] : []))
        const title = show._embedded?.akas?.find(aka => aka.country?.code === 'RU')?.name
        const runtime = show.averageRuntime || show.runtime
        return { ...(title && { title }), ...(runtime && { runtime }), ...(showId === 19 && { overview: 'Братья Сэм и Дин Винчестеры путешествуют по Америке и охотятся на сверхъестественных существ.' }), ...(cast.length && { cast: cast.map(person => person.name).join('|'), people_photos: JSON.stringify(photos) }) }
      }
      if (film.id <= -2000000) {
        const animeId = -2000000 - film.id
        const response = await fetch(`https://shikimori.one/api/animes/${animeId}`, {
          headers: { 'User-Agent': 'MovieHive local catalog' }, signal: AbortSignal.timeout(8000),
        })
        if (!response.ok) throw new Error('Shikimori unavailable')
        const anime = await response.json() as { russian?: string; description?: string; duration?: number; videos?: { kind?: string; url?: string }[] }
        const overview = anime.description?.replace(/\[(?:\/)?(?:character|person|anime|manga|url|spoiler|b|i|s|u|quote|color|size)[^\]]*\]/gi, '').replace(/\[[^\]]*[\u3040-\u30ff\u4e00-\u9fff][^\]]*\]/g, '').trim()
        const trailer = anime.videos?.find(video => video.url && ['trailer', 'pv', 'teaser'].includes(video.kind ?? ''))?.url
        return { ...(anime.russian && { title: anime.russian }), ...(anime.duration && { runtime: anime.duration }), ...(trailer && { trailer_url: trailer }), ...(overview && { overview, source_wikipedia: '' }) }
      }
      const token = process.env.MOVIE_HIVE_TMDB_TOKEN
      const tmdbId = Number(film.tmdb_id)
      if (token && Number.isSafeInteger(tmdbId) && tmdbId > 0) {
        const kind = film.tmdb_type === 'tv' ? 'tv' : 'movie'
        const response = await fetch(`https://api.themoviedb.org/3/${kind}/${tmdbId}?append_to_response=videos`, {
          headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(4000),
        })
        if (!response.ok) throw new Error('TMDB unavailable')
        const details = await response.json() as { runtime?: number; episode_run_time?: number[]; belongs_to_collection?: { id: number }; videos?: { results?: { site?: string; key?: string; type?: string; official?: boolean }[] } }
        const videos = details.videos?.results?.filter(video => video.site === 'YouTube' && video.type === 'Trailer' && /^[\w-]{11}$/.test(video.key ?? '')) ?? []
        const trailer = videos.find(video => video.official) ?? videos[0]
        const runtime = details.runtime || details.episode_run_time?.find(value => value > 0)
        return { ...(runtime && { runtime }), ...(trailer && { trailer_url: `https://www.youtube.com/watch?v=${trailer.key}` }), ...(kind === 'movie' && Number.isSafeInteger(details.belongs_to_collection?.id) && { tmdb_collection_id: details.belongs_to_collection!.id }) }
      }
      return {}
    })().catch(() => { extraDetails.delete(film.id); return {} })
    if (extraDetails.size >= 500) extraDetails.delete(extraDetails.keys().next().value!)
    extraDetails.set(film.id, task)
    return task
  }
  const byId = new Map([...hiveOnly, ...catalog].map(film => [film.id, film]))
  const importFilms = new Map<string, CatalogFilm[]>()
  for (const film of catalog) {
    const aliases = [film.title, film.original_title, ...String(film.search_aliases ?? '').split('|')]
      .map(value => matchTitle(String(value ?? ''))).filter(Boolean).map(value => 'title:' + value)
    const imdb = String(film.imdb_id ?? '').toLowerCase()
    const keys = new Set([...(imdb ? ['imdb:' + imdb] : []), ...(film.tmdb_id ? ['tmdb:' + film.tmdb_id] : []),
      ...(film.kinopoisk_id ? ['kinopoisk:' + film.kinopoisk_id] : []), ...aliases])
    for (const key of keys) {
      const matches = importFilms.get(key) ?? []
      matches.push(film)
      importFilms.set(key, matches)
    }
  }
  const summaries = new Map(catalog.map(film => [film.id, summarize(film)]))
  const searchCatalog = createCatalogFilter(publicCatalog)
  // Cache full public result order, not individual pages. Personal POSTs never
  // enter this cache. Bound both memory and the lifetime of ranked selections.
  const selectionCache = new Map<string, { results: CatalogFilm[]; correctedQuery: string; expires: number }>()
  const selectionCacheLimit = 24
  const selectionCacheTtl = 60_000
  const genres = [...new Set(publicCatalog.flatMap(film => String(film.genres || '').split(', ').filter(Boolean)))]
  const movies = publicCatalog.filter(film => film.tmdb_type === 'movie' || film.kind === 'movie')
  const movieGenres = [...new Set(movies.flatMap(film => String(film.genres || '').split(', ').filter(Boolean)))]
  const collectionMembers = new Map<number, CatalogFilm[]>()
  for (const film of catalog) {
    const group = collectionByFilm[film.id]
    if (!group) continue
    const members = collectionMembers.get(group) ?? []
    members.push(film)
    collectionMembers.set(group, members)
  }
  const universeByFilm = new Map(universes.flatMap(universe => universe.ids.map(id => [id, universe] as const)))
  const movieByTmdb = new Map(catalog.filter(film => film.tmdb_type === 'movie' || film.kind === 'movie').map(film => [Number(film.tmdb_id || film.id), film]))
  const remoteCollections = new Map<number, { expires: number; request: Promise<CatalogFilm[]> }>()
  async function fetchCollection(id: number): Promise<CatalogFilm[]> {
    const cached = remoteCollections.get(id)
    if (cached && cached.expires > Date.now()) return cached.request
    const token = process.env.MOVIE_HIVE_TMDB_TOKEN
    if (!token || !Number.isSafeInteger(id) || id <= 0) return []
    const request = (async () => {
      const response = await fetch(`https://api.themoviedb.org/3/collection/${id}`, {
        headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(4000),
      })
      if (!response.ok) throw new Error('Collection unavailable')
      const data = await response.json() as { parts?: { id: number }[] }
      return orderedFilmParts((data.parts ?? []).flatMap(part => movieByTmdb.get(part.id) ?? []))
    })().catch(() => { remoteCollections.delete(id); return [] })
    if (remoteCollections.size >= 128) remoteCollections.delete(remoteCollections.keys().next().value!)
    remoteCollections.set(id, { expires: Date.now() + 3_600_000, request })
    return request
  }
  function seriesFor(id: number) {
    const known = knownFilmSeriesFor(id)
    if (known) return { universe: undefined, collection: undefined, known, members: known.ids.flatMap(key => byId.get(key) ?? []) }
    const universe = universeByFilm.get(id)
    const collection = collectionByFilm[id]
    const members = (universe ? universe.ids.flatMap(key => byId.get(key) ?? []) : (collectionMembers.get(collection) ?? []).filter(item => !knownFilmSeriesFor(item.id)))
      .slice().sort((a, b) => Number(a.release_year) - Number(b.release_year) || String(a.release_date || '').localeCompare(String(b.release_date || '')) || a.id - b.id)
    return { universe, collection, members, known: undefined }
  }

  return (request: IncomingMessage, response: ServerResponse, next: () => void) => {
    const url = new URL(request.url ?? '/', 'http://localhost')
    const route = url.pathname
    if (route !== '/api/catalog' && !route.startsWith('/api/catalog/')) return next()

    const send = (value: unknown, status = 200) => {
      const cache = request.method === 'GET' && status === 200 && (route === '/api/catalog' || route === '/api/catalog/item')
      response.writeHead(status, {
        'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': cache ? 'no-cache' : 'private, no-store',
        ...(cache && { 'Vercel-CDN-Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400', 'Vercel-Cache-Tag': 'movie-hive-catalog' }),
      })
      response.end(JSON.stringify(value))
    }
    if (request.method !== 'GET' && !(request.method === 'POST' && (route === '/api/catalog' || route === '/api/catalog/import-match'))) return send({ error: 'Method not allowed' }, 405)
    const param = (key: string, limit = 120) => (url.searchParams.get(key) ?? '').slice(0, limit)
    const id = Number(param('id'))

    switch (route) {
      case '/api/catalog/import-match': {
        if (request.method !== 'POST') return send({ error: 'Method not allowed' }, 405)
        return void readImportQueries(request).then(queries => {
          if (response.destroyed) return
          send(queries.map(query => {
            const year = typeof query.year === 'number' && Number.isSafeInteger(query.year) ? query.year : undefined
            const title = typeof query.title === 'string' ? matchTitle(query.title.slice(0, 240)) : ''
            const imdb = typeof query.imdb === 'string' && /^tt\d{5,12}$/.test(query.imdb) ? query.imdb : ''
            const hive = typeof query.id === 'number' && Number.isSafeInteger(query.id) ? byId.get(query.id) : undefined
            const exact = imdb ? importFilms.get('imdb:' + imdb) : undefined
            const provider = typeof query.providerId === 'number' && Number.isSafeInteger(query.providerId) &&
              (query.provider === 'tmdb' || query.provider === 'kinopoisk') ? importFilms.get(query.provider + ':' + query.providerId) : undefined
            const named = title ? importFilms.get('title:' + title) : undefined
            const matches = hive ? [hive] : (exact?.length ? exact : provider?.length ? provider : named ?? [])
              .filter(film => !year || Number(film.release_year) === year)
            return matches.slice(0, 8).map(film => ({ ...summarize(film), original_title: film.original_title, imdb_id: film.imdb_id }))
          }))
        }).catch(() => { if (!response.destroyed) send({ error: 'Invalid import request' }, 400) })
      }
      case '/api/catalog/episodes': {
        const film = byId.get(id)
        if (!film || film.tmdb_type === 'movie' || (film.tmdb_type !== 'tv' && film.kind !== 'tv' && film.kind !== 'anime')) return send([])
        return void loadEpisodes(film).then(episodes => { if (!response.destroyed) send(episodes) })
          .catch(() => { if (!response.destroyed) send({ error: 'Episode provider unavailable' }, 502) })
      }
      case '/api/catalog': {
        const respond = (excluded: Set<number>) => {
          const decade = Number(param('decade'))
          const minRating = Number(param('minRating'))
          const beforeYear = Number(param('beforeYear'))
          const maxRuntime = Number(param('maxRuntime'))
          const includeAdult = param('adult') === '1'
          const query = param('q')
          const moreGenres = url.searchParams.getAll('genres').slice(0, 3).map(value => value.slice(0, 120))
          const kind = param('kind') || 'all'
          const genre = param('genre')
          const actor = param('actor')
          const director = param('director')
          const sort = param('sort') || 'default'
          const seed = Number(param('seed')) >>> 0
          const cacheKey = request.method === 'GET'
            ? JSON.stringify([query, kind, genre, actor, director, moreGenres, decade, minRating, beforeYear, maxRuntime, includeAdult, sort, seed,
              sort === 'default' && !query.trim() ? new Date().toISOString().slice(0, 10) : ''])
            : undefined
          const cached = cacheKey === undefined ? undefined : selectionCache.get(cacheKey)
          const find = (text: string) => searchCatalog(text, kind, genre, actor, director, moreGenres)
            .filter(item => !excluded.has(item.id) &&
              (includeAdult || !adultTitle(item)) &&
              (!decade || Math.floor(Number(item.release_year) / 10) * 10 === decade) &&
              (!beforeYear || Number(item.release_year) > 0 && Number(item.release_year) < beforeYear) &&
              (!maxRuntime || Number(item.runtime) > 0 && Number(item.runtime) <= maxRuntime) &&
              (!minRating || Number(item.vote_average) >= minRating))
          let results: CatalogFilm[]
          let alternative: string
          if (cached && cached.expires > Date.now()) {
            results = cached.results
            alternative = cached.correctedQuery
            // Refresh LRU order, but do not extend the original TTL.
            selectionCache.delete(cacheKey!)
            selectionCache.set(cacheKey!, cached)
          } else {
            results = find(query)
            alternative = !results.length && query ? alternateCatalogQuery(query) : ''
            if (alternative) results = find(alternative)
            if (sort === 'rating') results.sort(compareByRating)
            if (sort === 'default' && !query.trim()) results = rankDiscovery(results)
            if (sort === 'newest' || sort === 'default' && query.trim()) results.sort(compareNewest)
            if (sort === 'oldest') results.sort((a, b) => (Number(a.release_year) || Infinity) - (Number(b.release_year) || Infinity))
            if (sort === 'popular') results.sort(compareByPopularity)
            if (sort === 'shuffle') {
              results.sort((a, b) => shuffleKey(a.id, seed) - shuffleKey(b.id, seed) || a.id - b.id)
            }
            if (cacheKey !== undefined) {
              selectionCache.delete(cacheKey)
              selectionCache.set(cacheKey, { results, correctedQuery: alternative, expires: Date.now() + selectionCacheTtl })
              if (selectionCache.size > selectionCacheLimit) selectionCache.delete(selectionCache.keys().next().value!)
            }
          }
          const lastPage = Math.max(1, Math.ceil(results.length / CATALOG_PAGE_SIZE))
          const page = Math.min(lastPage, Math.max(1, Math.floor(Number(param('page')) || 1)))
          const start = (page - 1) * CATALOG_PAGE_SIZE
          return send({
            items: results.slice(start, start + CATALOG_PAGE_SIZE).map(film => summaries.get(film.id)),
            total: results.length, allTotal: publicCatalog.length, eraPolicy: ERA_POLICY, page, genres: includeAdult ? genres : genres.filter(value => value !== 'Adult'), decades,
            ...(alternative && results.length && { correctedQuery: alternative }),
          })
        }
        if (request.method === 'POST') {
          return void excludedCatalogIds(request).then(ids => { if (!response.destroyed) respond(ids) })
            .catch(() => { if (!response.destroyed) send({ error: 'Invalid catalog query' }, 400) })
        }
        return respond(new Set<number>())
      }
      case '/api/catalog/preview': {
        response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'private, no-store', Vary: 'User-Agent' })
        return response.end(filmPreview(byId.get(id)))
      }
      case '/api/catalog/item': {
        const { universe, members, known } = seriesFor(id)
        const film = byId.get(id)
        if (!film) return send({ film: null, related: members.filter(item => item.id !== id).map(summarize), ...(universe && { universe: universe.name }) })
        return void loadExtra(film).then(async extra => {
          let parts = members
          if (!known && !universe && Number(extra.tmdb_collection_id) > 0)
            parts = orderedFilmParts([...members, ...await fetchCollection(Number(extra.tmdb_collection_id))].filter(item => !knownFilmSeriesFor(item.id)))
          if (!response.destroyed) send({ film: { ...film, ...extra }, related: parts.filter(item => item.id !== id).map(summarize), ...(universe && { universe: universe.name }), ...(known && { collectionName: known.title }) })
        })
      }
      case '/api/catalog/series': {
        const ids = param('ids', 800).split(',').slice(0, CATALOG_PAGE_SIZE).map(Number)
        const groups = new Map<string, CatalogSeries>()
        for (const filmId of ids) {
          const { universe, collection, members, known } = seriesFor(filmId)
          if (members.length < 2) continue
          const key = known ? `series:${known.key}` : universe ? `universe:${universe.ids[0]}` : `collection:${collection}`
          groups.set(key, { key, title: known?.title ?? universe?.name ?? members[0].title, members: members.map(summarize) })
        }
        return send([...groups.values()])
      }
      case '/api/catalog/lookup': {
        const ids = new Set(param('ids', 800).split(',').slice(0, CATALOG_PAGE_SIZE).map(Number))
        return send([...ids].flatMap(key => {
          const item = summaries.get(key)
          const film = byId.get(key)
          return item && film ? [{ ...item, original_title: film.original_title, imdb_id: film.imdb_id }] : []
        }))
      }
      case '/api/catalog/random/genres':
        return send(movieGenres)
      case '/api/catalog/random': {
        const references = [...new Set(param('references').split(',').map(Number))]
          .slice(0, 2).flatMap(key => byId.get(key) ?? [])
        const excluded = new Set(param('excluded', 1024).split(',').map(Number))
        const genre = param('genre')
        const candidates = filterCatalog(movies, '', 'all', genre, '').filter(film =>
          !excluded.has(film.id) && !references.some(reference => reference.id === film.id))
        const tags = (film: CatalogFilm) => [
          ...String(film.genres).split(', ').filter(Boolean).map(value => ['genre:' + value, 2] as const),
          ...film.cast.split('|').filter(Boolean).map(value => ['actor:' + value, 3] as const),
        ]
        const profiles = references.map(reference => new Map(tags(reference)))
        const pool = profiles.length ? candidates.map(film => {
          const scores = profiles.map(profile => tags(film).reduce((sum, [tag]) => sum + (profile.get(tag) ?? 0), 0))
          return { film, score: scores.reduce((sum, score) => sum + score, 0) + Math.min(...scores) }
        }).filter(item => item.score > 0).sort((a, b) => b.score - a.score).slice(0, 24).map(item => item.film) : candidates
        const selected = pool[Math.floor(Math.random() * pool.length)]
        return send(selected ? { ...summarize(selected), genres: selected.genres } : null)
      }
      case '/api/catalog/similar': {
        const requestedKind = param('kind')
        const kind = requestedKind === 'tv' || requestedKind === 'anime' || requestedKind === 'cartoon' ? requestedKind : 'movie'
        const source = byId.get(id)
        const sourceGenres = String(source?.genres || param('genres', 320)).split(', ').filter(Boolean)
        const excluded = new Set(param('excluded', 1200).split(',').slice(0, 64).map(Number))
        return send(similarFilm({ tmdbId: id, kind, genres: sourceGenres }, publicCatalog, excluded) ?? null)
      }
      default:
        return send({ error: 'Unknown route' }, 404)
    }
  }
}

import type { IncomingMessage, ServerResponse } from 'node:http'
import type { CatalogFilm } from './app/cmps/views/film/view/local-catalog'

const lampac = new URL(process.env.MOVIE_HIVE_LAMPAC_ORIGIN ?? 'http://127.0.0.1:19118').origin
const legacyPath = '/api/playback/interstellar'
const playbackPath = '/api/playback'

type Stream = { method?: string; url?: string; title?: string; quality?: Record<string, string>; s?: number | string; e?: number | string }
type PlaybackResult = { type?: string; data?: Stream[] }
const movieProviders = ['kinogo', 'lordfilm', 'vkmovie'] as const

function trustedStream(value: unknown) {
  if (typeof value !== 'string' || !URL.canParse(value)) return
  const url = new URL(value)
  if (url.origin === lampac && !url.username && !url.password && url.pathname.startsWith('/proxy/')) return url.href
}

function listSources(item: Stream) {
  const qualities = Object.entries(item.quality ?? {}).flatMap(([label, value]) => {
    const url = trustedStream(value)
    return url && /^[1-9]\d{2,3}p$/.test(label) ? [{ label, url }] : []
  }).sort((a, b) => Number.parseInt(b.label) - Number.parseInt(a.label))
  if (qualities.length) return qualities
  const url = trustedStream(item.url)
  return url ? [{ label: 'Авто', url }] : []
}

function episodeNumber(value: string | null) {
  return value && /^[1-9]\d{0,3}$/.test(value) ? Number(value) : 0
}

async function lookup(url: URL, signal: AbortSignal): Promise<PlaybackResult | null> {
  const response = await fetch(url, { redirect: 'error', signal })
  if (response.status >= 500) throw new Error('Playback lookup failed')
  return response.ok ? response.json().catch(() => null) : null
}

async function followMovieMatch(result: PlaybackResult | null, path: string, titles: string[], year: string, signal: AbortSignal) {
  if (result?.type !== 'similar' || !Array.isArray(result.data)) return result
  const names = titles.map(title => title.trim().toLowerCase())
  const matches = result.data.flatMap(item => {
    if (item?.method !== 'link' || typeof item.url !== 'string' || !URL.canParse(item.url, lampac)) return []
    const url = new URL(item.url, lampac)
    if (url.origin !== lampac || url.pathname !== path || url.username || url.password) return []
    const title = (url.searchParams.get('title') || item.title || '').trim().toLowerCase()
    if (!names.includes(title) || url.searchParams.get('year') !== year || url.searchParams.get('serial') === '1') return []
    return [url]
  })
  if (matches.length !== 1) return null
  matches[0].searchParams.set('rjson', 'true')
  return lookup(matches[0], signal)
}

export function createLampacPlaybackApi(catalog: CatalogFilm[]) {
  const byId = new Map(catalog.map(film => [film.id, film]))
  return async (request: IncomingMessage, response: ServerResponse, next: () => void) => {
    const url = new URL(request.url ?? '/', 'http://localhost')
    const legacy = url.pathname === legacyPath
    if (!legacy && url.pathname !== playbackPath) return next()
    const send = (status: number, data: unknown) => {
      if (response.destroyed) return
      response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
      response.end(JSON.stringify(data))
    }
    if (request.method !== 'GET') return send(405, { error: 'Метод не поддерживается.' })
    const film = byId.get(legacy ? 157336 : Number(url.searchParams.get('id')))
    if (!film) return send(404, { error: 'Карточка не найдена в каталоге.' })

    const episodic = film.tmdb_type === 'tv' ||
      (film.tmdb_type !== 'movie' && (film.kind === 'tv' || film.kind === 'anime'))
    const season = episodeNumber(url.searchParams.get('season'))
    const episode = episodeNumber(url.searchParams.get('episode'))
    if (episodic && (!season || !episode)) return send(400, { error: 'Выберите сезон и серию.' })

    const imdbId = /^tt\d+$/.test(String(film.imdb_id)) ? String(film.imdb_id) : ''
    if (episodic && !imdbId) return send(404, { error: 'У этой карточки пока нет связи с видеоисточником.' })
    const original = String(film.original_title || film.title)
    const query = new URLSearchParams({
      original_title: original, imdb_id: imdbId, rjson: 'true',
    })
    const providerId = Number(film.tmdb_id) || (film.id > 0 ? film.id : 0)
    if (providerId) {
      query.set('id', String(providerId))
      query.set('tmdb_id', String(providerId))
      query.set('source', 'tmdb')
    }
    if (film.original_language) query.set('original_language', String(film.original_language))
    if (episodic) query.set('s', String(season))
    else {
      query.set('year', String(film.release_year))
      query.set('serial', '0')
    }

    const providers = episodic ? ['collaps'] as const : movieProviders
    const movieTitles = [...new Set([original, film.title])]
    let completedLookup = false
    for (const provider of providers) {
      if (response.destroyed) return
      const path = `/lite/${provider}`
      const signal = AbortSignal.timeout(provider === 'kinogo' || provider === 'lordfilm' ? 5_000 : 10_000)
      const titles = episodic || (legacy && provider === 'vkmovie') ? [original] : movieTitles
      for (const title of titles) {
        if (response.destroyed || signal.aborted) break
        query.set('title', title)
        try {
          let result = await lookup(new URL(`${path}?${query}`, lampac), signal)
          if (!episodic && provider !== 'vkmovie') {
            result = await followMovieMatch(result, path, movieTitles, String(film.release_year), signal)
          }
          completedLookup = true
          if (result?.type !== (episodic ? 'episode' : 'movie') || !Array.isArray(result.data)) continue
          for (const item of result.data) {
            if (item?.method !== 'play') continue
            if (episodic && (Number(item.s) !== season || Number(item.e) !== episode)) continue
            const sources = listSources(item)
            if (sources.length) return send(200, { sources, provider })
          }
        } catch {
          // A failed lookup must not prevent the next provider from responding.
        }
      }
    }
    if (!completedLookup) return send(503, { error: 'Источник видео недоступен. Проверьте подключение к Lampac.' })
    return send(404, { error: episodic ? 'Источник не нашёл видео для этой серии.' : 'Источник не нашёл видео для этого фильма.' })
  }
}

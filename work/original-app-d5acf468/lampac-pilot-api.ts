import type { IncomingMessage, ServerResponse } from 'node:http'
import { createHmac, timingSafeEqual } from 'node:crypto'
import { Readable } from 'node:stream'
import type { CatalogFilm } from './app/cmps/views/film/view/local-catalog'
import { streamFormat } from './app/cmps/views/film/view/playback-performance'
import { hasListedRussianDub, isRejectedRelease, isRussianDub, isTheaterAudio } from './app/utils/playback-audio'
import { checkMovieIdentity, needsMovieIdentity, normalizeMovieTitle, type MovieIdentity, type ProviderMovieIdentity, type VerifiedMovie } from './app/cmps/views/film/view/movie-identity'

const lampac = new URL(process.env.MOVIE_HIVE_LAMPAC_ORIGIN ?? 'http://127.0.0.1:19118').origin
const legacyPath = '/api/playback/interstellar'
const playbackPath = '/api/playback'
const streamPath = '/api/playback-stream'
const streamSecret = process.env.MOVIE_HIVE_STREAM_SECRET
const moanaRemakeId = 1108427

type Stream = ProviderMovieIdentity & { method?: string; url?: string; title?: string; translate?: string | number; year?: number | string; quality?: Record<string, string>; s?: number | string; e?: number | string }
type PlaybackResult = Stream & { type?: string; data?: Stream[] }
const movieProviders = ['veoveo'] as const
const animeProviders = ['aniliberty', 'kodik', ...movieProviders] as const
const animeMovieProviders = ['kodik', ...movieProviders] as const
const animeTitleAliases: Record<number, string[]> = {
  [-2057555]: ['Gekijouban Chainsaw Man: Reze Hen'],
  [-2037991]: ['JoJo no Kimyou na Bouken: Ougon no Kaze'],
}
const providerLabels: Record<string, string> = {
  veoveo: 'VeoVeo', aniliberty: 'AniLiberty', kodik: 'Kodik', lordfilm: 'LordFilm',
}

function trustedStream(value: unknown, allowLocalHls = false) {
  if (typeof value !== 'string') return
  const base = allowLocalHls && value.startsWith('/lite/lordfilm/video.m3u8?') ? lampac : undefined
  if (!URL.canParse(value, base)) return
  const url = new URL(value, base)
  if (url.origin !== lampac || url.username || url.password) return
  if (url.pathname.startsWith('/proxy/')) return url.href
  // The optional HLS endpoint is accepted only when returned by the configured
  // local service and protected by the existing signed playback URL.
  if (allowLocalHls && streamSecret && url.pathname === '/lite/lordfilm/video.m3u8' && url.searchParams.get('uri')) return url.href
}

function publicStream(value: string) {
  if (!streamSecret) return value
  const payload = Buffer.from(JSON.stringify({ url: value, expires: Date.now() + 12 * 60 * 60 * 1000 })).toString('base64url')
  const signature = createHmac('sha256', streamSecret).update(payload).digest('base64url')
  return `${streamPath}?token=${payload}.${signature}`
}

function verifyStream(token: string | null) {
  if (!streamSecret || !token || token.length > 8192) return
  const [payload, signature, extra] = token.split('.')
  if (!payload || !signature || extra) return
  const expected = createHmac('sha256', streamSecret).update(payload).digest()
  const actual = Buffer.from(signature, 'base64url')
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as { url?: string; expires?: number }
    if (!data.expires || data.expires < Date.now()) return
    return trustedStream(data.url, true)
  } catch { return }
}

async function resolveVeoVeoStream(item: Stream, signal: AbortSignal) {
  const url = localProviderUrl(item.url, '/lite/veoveo/parsed.m3u8')
  if (!url) return item
  const response = await fetch(url, { redirect: 'manual', signal })
  await response.body?.cancel()
  const location = response.headers.get('location')
  if (response.status !== 302 || !location || !URL.canParse(location)) return null
  const target = new URL(location)
  if (!target.pathname.startsWith('/content-router/')) return null
  return { ...item, url: target.href }
}

function listSources(item: Stream, provider: string) {
  function playbackUrl(value: unknown) {
    const local = trustedStream(value, provider === 'lordfilm')
    if (local) return publicStream(local)
    if (typeof value !== 'string' || !URL.canParse(value)) return
    const url = new URL(value)
    if (url.protocol !== 'https:' || url.port || url.username || url.password) return
    // The existing content router can return an opaque path without an HLS
    // filename. Keep the same host and route boundary; the client probes the
    // content type when the path does not identify a media format.
    if (provider === 'veoveo' && url.hostname === 'api.rstprgapipt.com' &&
        (url.pathname.endsWith('.m3u8') || url.pathname.startsWith('/content-router/'))) return url.href
    if (!url.pathname.endsWith('.m3u8')) return
    if (provider === 'aniliberty' && url.hostname === 'cache.libria.fun') return url.href
    if (provider === 'kodik' && /^p\d+\.solodcdn\.com$/.test(url.hostname)) return url.href
  }
  const formatHint = (value:unknown) => {const format=typeof value==='string'?streamFormat(value,lampac):'unknown';return format==='unknown'?{}:{format}}
  const qualities = Object.entries(item.quality ?? {}).flatMap(([label, value]) => {
    const url = playbackUrl(value)
    return url && /^[1-9]\d{2,3}p$/.test(label) ? [{ label, url, ...formatHint(value) }] : []
  }).sort((a, b) => Number.parseInt(b.label) - Number.parseInt(a.label))
  if (qualities.length) return qualities
  const url = playbackUrl(item.url)
  return url ? [{ label: 'Авто', url, ...formatHint(item.url) }] : []
}

function episodeNumber(value: string | null) {
  return value && /^[1-9]\d{0,3}$/.test(value) ? Number(value) : 0
}

async function lookup(url: URL, signal: AbortSignal): Promise<PlaybackResult | null> {
  const response = await fetch(url, { redirect: 'error', signal })
  if (response.status === 404 || response.status === 204) return null
  if (!response.ok) throw new Error('Playback lookup failed')
  // An invalid or empty JSON response is a service failure, not proof of absence.
  return await response.json()
}

async function followMovieMatch(result: PlaybackResult | null, path: string, titles: string[], year: string, signal: AbortSignal) {
  if (result?.type !== 'similar' || !Array.isArray(result.data)) return result
  const names = titles.map(normalizeMovieTitle)
  const matches = result.data.flatMap(item => {
    if (item?.method !== 'link' || typeof item.url !== 'string' || !URL.canParse(item.url, lampac)) return []
    const url = new URL(item.url, lampac)
    if (url.origin !== lampac || url.pathname !== path || url.username || url.password) return []
    const title = normalizeMovieTitle(url.searchParams.get('title') || item.title || '')
    const resultYear = url.searchParams.get('year') || String(item.year ?? '')
    if (!names.includes(title) || resultYear !== year || url.searchParams.get('serial') === '1') return []
    return [url]
  })
  if (matches.length !== 1) return null
  matches[0].searchParams.set('rjson', 'true')
  const match = await lookup(matches[0], signal)
  // The exact candidate itself supplies the year/title; never overwrite a contradictory response.
  return match?.type === 'movie' ? { ...match, year: match.year ?? year, movie_title: match.movie_title ?? matches[0].searchParams.get('title') ?? undefined } : match
}

function localProviderUrl(value: unknown, path: string) {
  if (typeof value !== 'string' || !URL.canParse(value, lampac)) return
  const url = new URL(value, lampac)
  if (url.origin === lampac && url.pathname === path && !url.username && !url.password) return url
}

function normalizeAnimeTitle(title: string) {
  return title.normalize('NFKC').toLowerCase()
    .replace(/\s*(?:\[(?:tv|тв)-\d+\]|\(tv\)|\(\d{4}\))\s*$/u, '')
    .replace(/[\p{P}\s]+/gu, ' ').trim()
}

async function followAnimeMatch(result: PlaybackResult | null, path: string, titles: string[], year: string, signal: AbortSignal) {
  if (result?.type !== 'similar' || !Array.isArray(result.data)) return null
  const names = titles.map(normalizeAnimeTitle).filter(Boolean)
  const matches = new Map<string, URL>()
  for (const item of result.data) {
    if (item?.method !== 'link' || String(item.year) !== year) continue
    if (!item.title?.split(' / ').some(title => names.includes(normalizeAnimeTitle(title)))) continue
    const url = localProviderUrl(item.url, path)
    if (!url) continue
    const key = path === '/lite/kodik' ? url.searchParams.get('pick') : url.searchParams.get('releases')
    if (key && (path === '/lite/kodik' || /^\d+$/.test(key))) matches.set(key, url)
  }
  if (matches.size !== 1) return null
  const [match] = matches.values()
  match.searchParams.delete('similar')
  match.searchParams.set('rjson', 'true')
  return lookup(match, signal)
}

async function followKodikSeason(result: PlaybackResult, season: number, standaloneRelease: boolean, signal: AbortSignal) {
  const seasons = new Map<number, URL>()
  for (const item of result.data ?? []) {
    if (item?.method !== 'link') continue
    const url = localProviderUrl(item.url, '/lite/kodik')
    if (!url) continue
    const number = episodeNumber(url.searchParams.get('s'))
    if (number) seasons.set(number, url)
  }
  const providerSeason = standaloneRelease && season === 1 && seasons.size === 1
    ? [...seasons.keys()][0]
    : season
  const url = seasons.get(providerSeason)
  if (!url) return { result: null, providerSeason }
  url.searchParams.set('rjson', 'true')
  return { result: await lookup(url, signal), providerSeason }
}

async function resolveKodikStream(item: Stream, path: string, signal: AbortSignal) {
  if (item.method !== 'call') return item
  const url = localProviderUrl(item.url, `${path}/video`)
  if (!url) return null
  url.searchParams.set('rjson', 'true')
  return lookup(url, signal)
}

export function createLampacPlaybackApi(catalog: CatalogFilm[]) {
  const byId = new Map(catalog.map(film => [film.id, film]))
  const titleIds = new Map<string, Set<number>>()
  for (const film of catalog) {
    if (film.tmdb_type === 'tv' || (film.tmdb_type !== 'movie' && (film.kind === 'tv' || film.kind === 'anime'))) continue
    for (const name of [film.title, film.original_title]) {
      if (!name) continue
      const normalized = normalizeMovieTitle(String(name))
      const ids = titleIds.get(normalized) ?? new Set<number>()
      ids.add(film.id); titleIds.set(normalized, ids)
    }
  }
  return async (request: IncomingMessage, response: ServerResponse, next: () => void) => {
    const url = new URL(request.url ?? '/', 'http://localhost')
    const legacy = url.pathname === legacyPath
    if (!legacy && url.pathname !== playbackPath && url.pathname !== streamPath) return next()
    const send = (status: number, data: unknown) => {
      if (response.destroyed) return
      response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
      response.end(JSON.stringify(data))
    }
    if (request.method !== 'GET') return send(405, { error: 'Метод не поддерживается.' })
    if (url.pathname === streamPath) {
      const target = verifyStream(url.searchParams.get('token'))
      if (!target) return send(403, { error: 'Ссылка на видео недействительна или устарела.' })
      try {
        const headers: Record<string, string> = {}
        if (request.headers.range && /^bytes=\d*-\d*$/.test(request.headers.range)) headers.range = request.headers.range
        const controller = new AbortController()
        const timeout = setTimeout(() => controller.abort(), 30_000)
        response.once('close', () => controller.abort())
        let upstream: Response
        try { upstream = await fetch(target, { headers, redirect: 'error', signal: controller.signal }) }
        finally { clearTimeout(timeout) }
        if (!upstream.ok || !upstream.body) return send(502, { error: 'Не удалось получить видео.' })
        if (upstream.headers.get('content-type')?.toLowerCase().includes('mpegurl')) {
          const declaredLength = Number(upstream.headers.get('content-length') || 0)
          if (declaredLength > 2_000_000) return send(502, { error: 'Список видео слишком большой.' })
          const playlist = await upstream.text()
          if (playlist.length > 2_000_000 || !playlist.startsWith('#EXTM3U')) return send(502, { error: 'Неверный список видео.' })
          const rewritten = playlist.replace(/https?:\/\/[^\s"']+/g, value => {
            const trusted = trustedStream(value)
            return trusted ? publicStream(trusted) : value
          })
          response.writeHead(200, { 'Content-Type': 'application/vnd.apple.mpegurl', 'Cache-Control': 'private, no-store' })
          response.end(rewritten)
          return
        }
        const outputHeaders: Record<string, string> = { 'Cache-Control': 'private, no-store' }
        for (const name of ['content-type', 'content-length', 'content-range', 'accept-ranges']) {
          const value = upstream.headers.get(name)
          if (value) outputHeaders[name] = value
        }
        response.writeHead(upstream.status, outputHeaders)
        const body = Readable.fromWeb(upstream.body as import('node:stream/web').ReadableStream)
        response.once('close', () => body.destroy())
        body.once('error', () => response.destroy())
        body.pipe(response)
      } catch { if (!response.headersSent) send(502, { error: 'Источник видео недоступен.' }); else response.destroy() }
      return
    }
    const requestedFilm = byId.get(legacy ? 157336 : Number(url.searchParams.get('id')))
    const canonical = requestedFilm?.catalog_cross_type_alias===1 ? byId.get(Number(requestedFilm.catalog_duplicate_of)) : undefined
    const film = canonical && canonical.imdb_id===requestedFilm?.imdb_id ? canonical : requestedFilm
    if (!film) return send(404, { error: 'Карточка не найдена в каталоге.' })
    if (film.id === 1595124 || (film.tmdb_type === 'movie' && Number(film.tmdb_id) === 1595124)) return send(404, { error: 'Корректная версия «Сводных сестёр» с русской озвучкой пока не подтверждена. Ошибочный видеопоток отключён.' })

    const episodic = film.tmdb_type === 'tv' ||
      (film.tmdb_type !== 'movie' && (film.kind === 'tv' || film.kind === 'anime'))
    const anime = film.kind === 'anime'
    const season = episodeNumber(url.searchParams.get('season'))
    const episode = episodeNumber(url.searchParams.get('episode'))
    if (episodic && (!season || !episode)) return send(400, { error: 'Выберите сезон и серию.' })

    const imdbId = /^tt\d+$/.test(String(film.imdb_id)) ? String(film.imdb_id) : ''
    if (episodic && !anime && !imdbId) return send(404, { error: 'У этой карточки пока нет связи с видеоисточником.' })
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

    const requestedProvider = url.searchParams.get('provider')
    if (requestedProvider && ['collaps','kinogo','kinolord'].includes(requestedProvider)) {
      return send(410, { error: 'Источник отключён. Выберите другой источник.' })
    }
    const availableProviders = anime ? (episodic ? animeProviders : animeMovieProviders) : movieProviders
    if (requestedProvider && requestedProvider !== 'lordfilm' && !availableProviders.some(provider => provider === requestedProvider)) {
      return send(400, { error: 'Неизвестный источник видео.' })
    }
    const providersWithoutImdb = availableProviders.filter(provider => provider === 'aniliberty' || provider === 'kodik')
    const needsAnimeLookup = anime && !imdbId && (episodic || !providerId)
    if (needsAnimeLookup && requestedProvider && !providersWithoutImdb.some(provider => provider === requestedProvider)) {
      return send(404, { error: 'Для этого источника ещё нет связи с карточкой. Попробуйте Kodik.' })
    }
    const providers: readonly string[] = requestedProvider ? [requestedProvider]
      : needsAnimeLookup ? providersWithoutImdb : availableProviders
    const isMoanaRemake = film.id === moanaRemakeId
    const isResidentEvilRemake = !episodic && (film.id === 1423191 || Number(film.tmdb_id) === 1423191 || imdbId === 'tt35538033' || (Number(film.release_year) === 2026 && /^(resident evil|обитель зла)$/i.test(String(film.title).trim())))
    const releaseYear = String(film.release_year)
    const movieTitles = [...new Set([original, film.title])]
    const animeTitles = [...new Set([film.title, original, ...(animeTitleAliases[film.id] ?? [])])]
    const identity: MovieIdentity = { id: film.id, tmdbId: Number(film.tmdb_id) > 0 ? Number(film.tmdb_id) : undefined, imdbId: imdbId || undefined, year: Number(film.release_year), titles: movieTitles }
    const ambiguous = movieTitles.some(name => (titleIds.get(normalizeMovieTitle(name))?.size ?? 0) > 1)
    const requiresVerification = !episodic && needsMovieIdentity(identity, ambiguous || isMoanaRemake || isResidentEvilRemake)
    const dubbedOnly = film.kind === 'movie' || film.kind === 'cartoon'
    let fallback: { sources: ReturnType<typeof listSources>; provider: string; verifiedReleaseYear?: number; verifiedMovie?: VerifiedMovie } | undefined
    let completedLookup = false
    let lookupFailed = false
    for (const provider of providers) {
      if (response.destroyed) return
      // VeoVeo currently returns the 2016 animation for the remake's TMDB ID.
      if (isMoanaRemake && provider === 'veoveo') continue
      const path = `/lite/${provider}`
      const signal = AbortSignal.timeout(10_000)
      const searchAnimeByTitle = provider === 'aniliberty' || (provider === 'kodik' && !imdbId)
      const titles = searchAnimeByTitle ? animeTitles : episodic ? [original] : movieTitles
      for (const title of titles) {
        if (response.destroyed || signal.aborted) break
        const params = new URLSearchParams(query)
        params.set('title', title)
        if (searchAnimeByTitle) {
          params.set('similar', 'true')
          if (provider === 'kodik') {
            params.set('original_title', title)
            params.delete('s')
          }
        }
        try {
          let providerSeason = season
          let result = await lookup(new URL(`${path}?${params}`, lampac), signal)
          if (searchAnimeByTitle) {
            result = await followAnimeMatch(result, path, animeTitles, String(film.release_year), signal)
          } else if (!episodic && provider !== 'kodik') {
            result = await followMovieMatch(result, path, movieTitles, releaseYear, signal)
          }
          if (provider === 'kodik' && episodic && result?.type === 'season') {
            ({ result, providerSeason } = await followKodikSeason(result, season, searchAnimeByTitle && film.id <= -2000000, signal))
          }
          completedLookup = true
          if (result?.type !== (episodic ? 'episode' : 'movie') || !Array.isArray(result.data)) continue
          if (!episodic && result.year != null && String(result.year) !== releaseYear) continue
          for (const item of result.data) {
            if (!item) continue
            if (episodic && (Number(item.s) !== providerSeason || Number(item.e) !== episode)) continue
            if (!episodic && item.year != null && String(item.year) !== releaseYear) continue
            const identityCheck = episodic ? 'unknown' : checkMovieIdentity(identity, result, item)
            if (identityCheck === 'mismatch' || requiresVerification && identityCheck !== 'verified') continue
            // Film titles may contain words that also occur in release tags. Check the provider's track label only.
            const audioLabel = [typeof item.translate === 'string' ? item.translate : '', item.title?.match(/\(([^()]*)\)\s*$/u)?.[1]]
              .filter(Boolean).join(' ')
            // A structured track-list label may explicitly advertise Russian dub
            // plus other languages. Keep foreign-only and cinema releases out;
            // do not weaken the identity checks or the allowed stream origins.
            const listedRussianDub = !isTheaterAudio(audioLabel) && hasListedRussianDub(item.translate)
            const dubbed = isRussianDub(audioLabel) || listedRussianDub
            if (dubbedOnly && isRejectedRelease(audioLabel) && !listedRussianDub) continue
            if (provider === 'veoveo' && film.id === 569094 && !dubbed) continue
            let stream: Stream | null = item
            if (provider === 'kodik') stream = await resolveKodikStream(item, path, signal)
            if (provider === 'veoveo' && item.method === 'play') stream = await resolveVeoVeoStream(item, signal)
            if (stream?.method !== 'play') continue
            const sources = listSources(stream, provider)
            if (!sources.length) continue
            const reply = { sources, provider, ...(identityCheck === 'verified' ? { verifiedMovie: { id: film.id, year: identity.year } } : {}), ...(isResidentEvilRemake && identityCheck === 'verified' ? {verifiedReleaseYear:2026} : {}) }
            if (dubbed) return send(200, reply)
            fallback ??= reply
          }
        } catch {
          lookupFailed = true
          // A failed lookup must not prevent the next provider from responding.
        }
      }
    }
    if (fallback) return send(200, fallback)
    if (lookupFailed) return send(503, { error: 'Источник временно недоступен или вернул некорректный ответ. Повторите запрос позже.', code: 'source_unavailable' })
    if (isResidentEvilRemake) return send(404, { error: 'Не найден подтверждённый источник фильма «Обитель зла» (2026). Старый фильм не будет воспроизводиться.' })
    if (isMoanaRemake) return send(404, { error: 'Видео для «Моаны» (2026) пока недоступно.' })
    if (requiresVerification && completedLookup) return send(404, { error: 'Источник не подтвердил именно этот фильм. Другая версия не будет воспроизводиться.' })
    const source = requestedProvider ? providerLabels[requestedProvider] : 'Доступные источники'
    const target = episodic ? 'этой серии' : 'этого фильма'
    return send(completedLookup ? 404 : 503, { error: `${source}: не удалось получить видео для ${target}. Попробуйте другой источник.` })
  }
}

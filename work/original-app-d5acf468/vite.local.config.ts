import { catalogAdditions } from './app/cmps/views/film/view/catalog-additions'
import { defineConfig, loadEnv, type ProxyOptions } from 'vite'
import { existsSync, readFileSync } from 'node:fs'
import upstream from './vite.config'
import { createCatalogApi } from './catalog-api'
import { createVoteRoomApi } from './vote-room-api'
import { createChoiceRoomApi } from './choice-room-api'
import { createFriendsApi } from './friends-api'
import { createLampacPlaybackApi } from './lampac-pilot-api'
import type { CatalogFilm } from './app/cmps/views/film/view/local-catalog'

const russianLabels = JSON.parse(readFileSync(new URL('../catalog-data/tmdb-russian-labels-v7.json', import.meta.url), 'utf8')) as Record<string, { title: string }>
russianLabels['635910'] = { title: 'Последнее путешествие «Деметра»' }
const curatedCatalog = JSON.parse(readFileSync(new URL('../reference-adapter/src/catalog.json', import.meta.url), 'utf8')) as { id: number; tmdbId?: number; title: string; original: string; kind: string; year: number; genres: string[]; cast: string[]; description: string; posterSource: string; rating?: number }[]
for (const film of curatedCatalog) if (film.tmdbId) russianLabels[String(film.tmdbId)] = { title: film.title }
const originalMetadata = JSON.parse(readFileSync(new URL('../catalog-data/reference-metadata.json', import.meta.url), 'utf8')) as Record<string, string | number>[]
const metadataById = new Map(originalMetadata.map(film => [Number(film.id), film]))
// IMDb IDs verified against the TVmaze records in the curated catalog.
const curatedImdbIds: Record<number, string> = {
  42: 'tt0903747', 43: 'tt4574334', 44: 'tt5753856', 45: 'tt2560140',
  46: 'tt0877057', 47: 'tt0213338', 48: 'tt11126994',
}
const localCatalog = curatedCatalog.flatMap<CatalogFilm>(film => {
  const metadata = film.tmdbId ? metadataById.get(film.tmdbId) : undefined
  if (film.kind !== 'movie') return [{
    id: -100000 - film.id, title: film.title, original_title: film.original,
    kind: film.kind, release_year: film.year, genres: film.genres.map(genre => genre === 'Science-Fiction' ? 'Science Fiction' : genre).join(', '),
    vote_average: '', popularity: 0, poster_path: '', poster_url: film.posterSource,
    backdrop_path: '', imdb_id: curatedImdbIds[film.id] ?? '', tagline: '', overview: film.description,
    cast: film.cast.slice(0, 4).join('|'),
  }]
  return metadata ? [{
    id: Number(metadata.id), title: film.title, original_title: metadata.title, kind: 'movie', release_year: metadata.release_year,
    vote_average: metadata.vote_average, popularity: metadata.popularity,
    poster_path: metadata.poster_path, backdrop_path: metadata.backdrop_path,
    genres: metadata.genres, imdb_id: metadata.imdb_id, tagline: metadata.tagline,
    overview: film.description || metadata.overview, cast: film.cast.slice(0, 4).join('|'),
  }] : []
})
const universeAdditions: [number, string][] = [
  [671, 'Гарри Поттер и философский камень'],
  [12444, 'Гарри Поттер и Дары Смерти: Часть 1'],
  [259316, 'Фантастические твари и где они обитают'],
  [338952, 'Фантастические твари: Преступления Грин-де-Вальда'],
  [338953, 'Фантастические твари: Тайны Дамблдора'],
  [559969, 'Эль Камино: Во все тяжкие'],
]
for (const [id, title] of universeAdditions) {
  const source = metadataById.get(id)
  if (!source || localCatalog.some(film => film.id === id)) continue
  localCatalog.push({ ...source, id, title, original_title: source.title, kind: 'movie', cast: '' })
  russianLabels[String(id)] = { title }
}
const collectionByFilm = JSON.parse(readFileSync(new URL('../catalog-data/film-collections.json', import.meta.url), 'utf8')) as Record<string, number>
const catalogOverrides = JSON.parse(readFileSync(new URL('../catalog-data/expansion-existing.json', import.meta.url), 'utf8')) as Record<string, Partial<CatalogFilm>>
const extraMovies = JSON.parse(readFileSync(new URL('../catalog-data/expansion-movies.json', import.meta.url), 'utf8')) as CatalogFilm[]
const extraShows = JSON.parse(readFileSync(new URL('../catalog-data/expansion-tvmaze.json', import.meta.url), 'utf8')) as CatalogFilm[]
const tvTitlesPath = new URL('../catalog-data/tv-russian-titles.json', import.meta.url)
const tvTitles = existsSync(tvTitlesPath) ? JSON.parse(readFileSync(tvTitlesPath, 'utf8')) as Record<string, string> : {}
for (const film of extraShows) {
  if (tvTitles[String(film.id)]) film.title = tvTitles[String(film.id)]
}
const extraAnime = JSON.parse(readFileSync(new URL('../catalog-data/expansion-anime.json', import.meta.url), 'utf8')) as CatalogFilm[]
const animeTitles = JSON.parse(readFileSync(new URL('../catalog-data/anime-russian-titles.json', import.meta.url), 'utf8')) as Record<string, string>
for (const film of extraAnime) {
  if (animeTitles[String(film.id)]) film.title = animeTitles[String(film.id)]
}
for (const film of localCatalog) {
  if (film.kind === 'movie') Object.assign(film, { tmdb_id: film.id, tmdb_type: 'movie' })
  Object.assign(film, catalogOverrides[film.id])
}
localCatalog.push(...extraMovies, ...extraShows, ...extraAnime)
const runtimePath = new URL('../catalog-data/catalog-runtime.json', import.meta.url)
const runtimeById = existsSync(runtimePath)
  ? JSON.parse(readFileSync(runtimePath, 'utf8')) as Record<string, [string, number, number]>
  : {}
for (const film of localCatalog) {
  const known = runtimeById[film.id] ?? runtimeById[Number(film.tmdb_id)]
  if (!known || known[0] !== film.imdb_id) continue
  if (known[1] && !film.runtime) film.runtime = known[1]
  if (known[2]) film.adult = 1
}
const wikiPath = new URL('../catalog-data/russian-wikidata.json', import.meta.url)
const wikiData = existsSync(wikiPath)
  ? JSON.parse(readFileSync(wikiPath, 'utf8')) as Record<string, { title?: string; overview?: string; wikipedia?: string }>
  : {}
for (const film of localCatalog) {
  if (film.overview && !film.source_wikipedia) film.game_plot = film.overview
  const localized = wikiData[String(film.id)]
  if (!localized) continue
  if (localized.title && !/[А-Яа-яЁё]/.test(film.title)) film.title = localized.title
  if (localized.overview && !/[А-Яа-яЁё]/.test(String(film.overview || ''))) {
    film.overview = localized.overview
    if (localized.wikipedia) film.source_wikipedia = localized.wikipedia
  }
}
const filmCredits = JSON.parse(readFileSync(new URL('../catalog-data/film-credits.json', import.meta.url), 'utf8')) as Record<string, { director: string; cast: string; photos?: Record<string, string> }>
const additionalActors = JSON.parse(readFileSync(new URL('../catalog-data/wikidata-actors.json', import.meta.url), 'utf8')) as Record<string, string>
const tmdbLocalizationPath = new URL('../catalog-data/tmdb-localization.json', import.meta.url)
const tmdbLocalization = existsSync(tmdbLocalizationPath)
  ? JSON.parse(readFileSync(tmdbLocalizationPath, 'utf8')) as Record<string, Partial<CatalogFilm>>
  : {}
for (const film of localCatalog) {
  if (film.tmdb_type !== 'movie') continue
  const currentMetadata = metadataById.get(Number(film.tmdb_id))
  if (currentMetadata?.poster_path) film.poster_path = String(currentMetadata.poster_path)
  const credits = filmCredits[String(film.tmdb_id)]
  if (credits) {
    film.director = credits.director
    film.people_photos = JSON.stringify(credits.photos ?? {})
    if (!film.cast) film.cast = credits.cast
  }
  if (!film.cast && additionalActors[String(film.tmdb_id)]) film.cast = additionalActors[String(film.tmdb_id)]
}
for (const film of localCatalog) {
  const localized = tmdbLocalization[String(film.id)]
  if (!localized) continue
  if (localized.title && !/[А-Яа-яЁё]/.test(film.title)) film.title = String(localized.title)
  if (localized.overview && !/[А-Яа-яЁё]/.test(String(film.overview || ''))) {
    film.overview = localized.overview
    film.source_wikipedia = ''
    film.game_plot = localized.overview
  }
  if (!film.cast && localized.cast) film.cast = String(localized.cast)
  if (!film.director && localized.director) film.director = localized.director
  if (!film.people_photos && localized.people_photos) film.people_photos = localized.people_photos
  if (!film.tmdb_id && localized.tmdb_id) film.tmdb_id = localized.tmdb_id
}
const localizedDetails: Record<number, { title: string; overview: string }> = {
  11660: { title: 'Преследование', overview: 'Молодой писатель следит за незнакомцами на улицах Лондона и оказывается втянут в преступный мир.' },
  9289: { title: 'Самый длинный день', overview: 'История высадки союзников в Нормандии 6 июня 1944 года, показанная с разных сторон.' },
  43629: { title: 'Жук-скакун', overview: 'Мужчина пытается поймать насекомое в своей квартире.' },
  423204: { title: 'Падение Ангела', overview: 'Агента секретной службы обвиняют в покушении на президента. Спасаясь от преследования, он пытается выяснить правду.' },
}
const importedCatalog = ['recent-movies', 'recent-series'].flatMap(name => {
  const path = new URL(`../catalog-data/${name}.json`, import.meta.url)
  return existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) as CatalogFilm[] : []
})
const existingIds = new Set(localCatalog.map(film => film.id))
const tmdbKey = (film: CatalogFilm) => `${film.tmdb_type}:${film.tmdb_id}`
const imdbKey = (film: CatalogFilm) => `${film.tmdb_type}:${film.imdb_id}`
const existingTmdb = new Map(localCatalog.filter(film => film.tmdb_id && film.tmdb_type).map(film => [tmdbKey(film), film]))
const existingImdb = new Map(localCatalog.filter(film => /^tt\d+$/.test(String(film.imdb_id))).map(film => [imdbKey(film), film]))
const titleKeys = (film: CatalogFilm) => [film.title, film.original_title]
  .map(value => String(value ?? '').normalize('NFKC').toLocaleLowerCase('ru').replace(/ё/g, 'е').replace(/[^\p{L}\p{N}]/gu, ''))
  .filter(Boolean).map(title => `${film.tmdb_type}:${film.release_year}:${title}`)
const existingTitles = new Set(localCatalog.flatMap(titleKeys))
for (const item of importedCatalog) {
  const existing = existingTmdb.get(tmdbKey(item)) || (item.imdb_id && existingImdb.get(imdbKey(item)))
  const releaseYear = Number(item.release_year)
  const referenceYear = item.tmdb_type === 'movie' ? metadataById.get(Number(item.tmdb_id))?.release_year : undefined
  const knownYear = Number((existing && existing.release_year) ?? referenceYear)
  if (existing) {
    Object.assign(existing, {
      ...(knownYear === releaseYear && { release_date: item.release_date }),
      vote_average: item.vote_average, vote_count: item.vote_count, popularity: item.popularity,
    })
  } else if (!existingIds.has(item.id) && !(knownYear > 0 && knownYear < releaseYear)) {
    const keys = titleKeys(item)
    if (keys.some(key => existingTitles.has(key))) continue
    localCatalog.push(item)
    existingIds.add(item.id)
    existingTmdb.set(tmdbKey(item), item)
    if (item.imdb_id) existingImdb.set(imdbKey(item), item)
    keys.forEach(key => existingTitles.add(key))
  }
}
for (const item of catalogAdditions) if (!localCatalog.some(film => film.id === item.id || film.tmdb_type === item.tmdb_type && film.tmdb_id === item.tmdb_id)) localCatalog.push({ ...item })
const catalogById = new Map(localCatalog.map(film => [film.id, film]))
for (const film of localCatalog) {
  const localized = localizedDetails[film.id]
  if (localized) Object.assign(film, localized)
  if (film.id === 43629) film.poster_url = 'https://m.media-amazon.com/images/M/MV5BNGYyMmIwNzYtMzU5Ni00NjkzLWI2ZTYtNzAzZTViNTUxMDI0XkEyXkFqcGc%40._V1_.jpg'
}
const hiveOnly = [423204].flatMap(id => {
  const source = metadataById.get(id)
  if (!source) return []
  return [{ ...source, ...localizedDetails[id], id, kind: 'movie', tmdb_type: 'movie', tmdb_id: id,
    cast: 'Gerard Butler|Morgan Freeman|Danny Huston|Jada Pinkett Smith', director: 'Ric Roman Waugh' } as CatalogFilm]
})
const catalogApi = createCatalogApi(localCatalog, collectionByFilm, hiveOnly)
const lampacPlaybackApi = createLampacPlaybackApi([...hiveOnly, ...localCatalog])
const voteRoomApi = createVoteRoomApi(localCatalog)

const assetProxy: Record<string, ProxyOptions> = {
  '^/original-localized/json/': {
    target: 'https://ntw-assets.port80.ch', changeOrigin: true, selfHandleResponse: true,
    rewrite: path => path.replace(/^\/original-localized/, ''),
    configure(proxy) {
      proxy.on('proxyReq', request => {
        for (const header of ['cookie', 'authorization', 'proxy-authorization', 'accept-encoding']) request.removeHeader(header)
      })
      proxy.on('proxyRes', (incoming, _request, response) => {
        const chunks: Buffer[] = []
        const sendAsset = (status: number, body: string, headers?: Record<string, string>) => {
          if (response.headersSent || response.writableEnded || response.destroyed) return
          response.writeHead(status, headers)
          response.end(body)
        }
        incoming.on('data', chunk => chunks.push(Buffer.from(chunk)))
        incoming.once('error', () => sendAsset(502, 'Asset response failed'))
        incoming.on('end', () => {
          try {
            const films = JSON.parse(Buffer.concat(chunks).toString('utf8'))
            if (!Array.isArray(films) || incoming.statusCode !== 200) throw new Error('Invalid film batch')
            for (const film of films) {
              const label = russianLabels[String(film.id)]
              if (label) { film.original_title = film.title; film.title = label.title }
              if (localizedDetails[Number(film.id)]) Object.assign(film, localizedDetails[Number(film.id)])
              if (Number(film.id) === 635910) film.overview = 'Во время плавания из Карпат в Лондон экипаж торгового судна сталкивается с опасным существом.'
              const local = catalogById.get(Number(film.id))
              if (local) {
                if (/[А-Яа-яЁё]/.test(local.title)) film.title = local.title
                if (/[А-Яа-яЁё]/.test(String(local.overview || ''))) film.overview = local.overview
              }
            }
            sendAsset(200, JSON.stringify(films), { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-cache' })
          } catch {
            sendAsset(502, 'Invalid film metadata')
          }
        })
      })
    },
  },
  '^/original-assets/(media|json)/': {
    target: 'https://ntw-assets.port80.ch',
    changeOrigin: true,
    rewrite: path => path.replace(/^\/original-assets/, ''),
    configure(proxy) {
      proxy.on('proxyReq', request => {
        request.removeHeader('cookie')
        request.removeHeader('authorization')
        request.removeHeader('proxy-authorization')
      })
    },
  },
}

// Local environment adapter only; original application, shaders and UI are unchanged.
export default defineConfig(async context => {
  const atlasVersion = process.env.MOVIE_HIVE_ATLAS_VERSION
  if (atlasVersion && !/^[a-f0-9]{20}$/.test(atlasVersion)) throw new Error('Invalid Movie Hive atlas version')
  const publicAccountEnv = loadEnv(context.mode, process.cwd(), 'VITE_SUPABASE_')
  const choiceRoomApi = createChoiceRoomApi(localCatalog, async request => {
    const url = publicAccountEnv.VITE_SUPABASE_URL
    const apikey = publicAccountEnv.VITE_SUPABASE_PUBLISHABLE_KEY
    const authorization = request.headers.authorization
    if (!url || !apikey || !authorization?.startsWith('Bearer ')) return
    const response = await fetch(new URL('/auth/v1/user', url), {
      headers: { authorization, apikey }, signal: AbortSignal.timeout(5000),
    })
    if (!response.ok) return
    const user = await response.json() as { id?: string }
    return typeof user.id === 'string' ? user.id : undefined
  })
  const friendsApi = createFriendsApi(
    [...hiveOnly, ...localCatalog],
    publicAccountEnv.VITE_SUPABASE_URL,
    publicAccountEnv.VITE_SUPABASE_PUBLISHABLE_KEY,
  )
  const config = typeof upstream === 'function' ? await upstream(context) : upstream
  return {
    ...config,
    plugins: [{
      name: 'local-film-catalog',
      configureServer(server) {
        server.middlewares.use(catalogApi)
        server.middlewares.use(voteRoomApi)
        server.middlewares.use(choiceRoomApi)
        server.middlewares.use(friendsApi)
        server.middlewares.use(lampacPlaybackApi)
      },
      configurePreviewServer(server) {
        server.middlewares.use(catalogApi)
        server.middlewares.use(voteRoomApi)
        server.middlewares.use(choiceRoomApi)
        server.middlewares.use(friendsApi)
        server.middlewares.use(lampacPlaybackApi)
      },
    }, {
      name: 'local-webgl-index-compat',
      enforce: 'pre',
      transform(code, id) {
        const path = id.replaceAll('\\', '/').split('?')[0]
        if (path.endsWith('/app/main.tsx')) return { code: "import '../local-webgl-compat.js'\n" + code, map: null }
        if (!path.endsWith('/app/vf/config/display/main.frag')) return
        for (const [from, to] of [
          ['uintBitsToFloat(plot.indices + 1u)', 'vec4(plot.indices + 1u)'],
          ['uintBitsToFloat(plot.indices2 + 1u)', 'vec4(plot.indices2 + 1u)'],
          ['floatBitsToUint(texelFetch(uVoroIndexBufferTexture, ivec2(position), 0))', 'uvec4(texelFetch(uVoroIndexBufferTexture, ivec2(position), 0))'],
          ['floatBitsToUint(texelFetch(uVoroIndexBuffer2Texture, ivec2(position), 0))', 'uvec4(texelFetch(uVoroIndexBuffer2Texture, ivec2(position), 0))'],
        ]) {
          if (!code.includes(from)) throw new Error('Unexpected upstream index shader')
          code = code.replaceAll(from, to)
        }
        return { code, map: null }
      },
    }, ...(config.plugins ?? [])],
    envPrefix: 'NTW_BASELINE_',
    define: {
      ...config.define,
      'import.meta.env.VITE_TEXTURES_BASE_URL': JSON.stringify('/original-assets/media'),
      'import.meta.env.VITE_DDS_ATLAS_BASE_URL': atlasVersion ? JSON.stringify(`/original-assets/atlas/${atlasVersion}`) : 'undefined',
      'import.meta.env.VITE_FILM_INFO_BASE_URL': JSON.stringify('/original-localized/json'),
      'import.meta.env.VITE_MEDIA_VERSION_0_LAYERS': JSON.stringify('1'),
      'import.meta.env.VITE_MEDIA_VERSION_1_LAYERS': JSON.stringify('10'),
      'import.meta.env.VITE_MEDIA_VERSION_2_LAYERS': JSON.stringify('241'),
      'import.meta.env.VITE_TELEMETRY_ENABLED': JSON.stringify('false'),
      'import.meta.env.VITE_TELEMETRY_ENDPOINT': JSON.stringify(''),
      'import.meta.env.VITE_SUPABASE_URL': JSON.stringify(publicAccountEnv.VITE_SUPABASE_URL ?? ''),
      'import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY': JSON.stringify(publicAccountEnv.VITE_SUPABASE_PUBLISHABLE_KEY ?? ''),
    },
    server: { ...config.server, host: '127.0.0.1', port: 4178, strictPort: true, proxy: assetProxy },
    preview: {
      host: '127.0.0.1', port: 4178, strictPort: true,
      headers: config.server?.headers,
      proxy: assetProxy,
    },
  }
})

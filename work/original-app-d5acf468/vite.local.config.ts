import { defineConfig, type ProxyOptions } from 'vite'
import { readFileSync } from 'node:fs'
import upstream from './vite.config'
import { createCatalogApi } from './catalog-api'
import { createVoteRoomApi } from './vote-room-api'
import { lampacPilotApi } from './lampac-pilot-api'
import type { CatalogFilm } from './app/cmps/views/film/view/local-catalog'

const russianLabels = JSON.parse(readFileSync(new URL('../catalog-data/tmdb-russian-labels-v7.json', import.meta.url), 'utf8')) as Record<string, { title: string }>
const curatedCatalog = JSON.parse(readFileSync(new URL('../reference-adapter/src/catalog.json', import.meta.url), 'utf8')) as { id: number; tmdbId?: number; title: string; original: string; kind: string; year: number; genres: string[]; cast: string[]; description: string; posterSource: string; rating?: number }[]
for (const film of curatedCatalog) if (film.tmdbId) russianLabels[String(film.tmdbId)] = { title: film.title }
const originalMetadata = JSON.parse(readFileSync(new URL('../catalog-data/reference-metadata.json', import.meta.url), 'utf8')) as Record<string, string | number>[]
const metadataById = new Map(originalMetadata.map(film => [Number(film.id), film]))
const localCatalog = curatedCatalog.flatMap<CatalogFilm>(film => {
  const metadata = film.tmdbId ? metadataById.get(film.tmdbId) : undefined
  if (film.kind !== 'movie') return [{
    id: -100000 - film.id, title: film.title, original_title: film.original,
    kind: film.kind, release_year: film.year, genres: film.genres.map(genre => genre === 'Science-Fiction' ? 'Science Fiction' : genre).join(', '),
    vote_average: '', popularity: 0, poster_path: '', poster_url: film.posterSource,
    backdrop_path: '', imdb_id: '', tagline: '', overview: film.description,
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
const catalogApi = createCatalogApi(localCatalog, collectionByFilm)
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
        incoming.on('data', chunk => chunks.push(Buffer.from(chunk)))
        incoming.on('error', () => { response.writeHead(502); response.end('Asset response failed') })
        incoming.on('end', () => {
          try {
            const films = JSON.parse(Buffer.concat(chunks).toString('utf8'))
            if (!Array.isArray(films) || incoming.statusCode !== 200) throw new Error('Invalid film batch')
            for (const film of films) {
              const label = russianLabels[String(film.id)]
              if (label) { film.original_title = film.title; film.title = label.title }
            }
            response.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-cache' })
            response.end(JSON.stringify(films))
          } catch {
            response.writeHead(502); response.end('Invalid film metadata')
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
  const config = typeof upstream === 'function' ? await upstream(context) : upstream
  return {
    ...config,
    plugins: [{
      name: 'local-film-catalog',
      configureServer(server) {
        server.middlewares.use(catalogApi)
        server.middlewares.use(voteRoomApi)
        server.middlewares.use(lampacPilotApi)
      },
      configurePreviewServer(server) {
        server.middlewares.use(catalogApi)
        server.middlewares.use(voteRoomApi)
        server.middlewares.use(lampacPilotApi)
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
      'import.meta.env.VITE_FILM_INFO_BASE_URL': JSON.stringify('/original-localized/json'),
      'import.meta.env.VITE_MEDIA_VERSION_0_LAYERS': JSON.stringify('1'),
      'import.meta.env.VITE_MEDIA_VERSION_1_LAYERS': JSON.stringify('10'),
      'import.meta.env.VITE_MEDIA_VERSION_2_LAYERS': JSON.stringify('241'),
      'import.meta.env.VITE_TELEMETRY_ENABLED': JSON.stringify('false'),
      'import.meta.env.VITE_TELEMETRY_ENDPOINT': JSON.stringify(''),
    },
    server: { ...config.server, host: '127.0.0.1', port: 4178, strictPort: true, proxy: assetProxy },
    preview: {
      host: '127.0.0.1', port: 4178, strictPort: true,
      headers: config.server?.headers,
      proxy: assetProxy,
    },
  }
})

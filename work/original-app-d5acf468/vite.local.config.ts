import { defineConfig, loadEnv, type ProxyOptions } from 'vite'
import { readFileSync } from 'node:fs'
import upstream from './vite.config'
import { createCatalogApi } from './catalog-api'
import { createVoteRoomApi } from './vote-room-api'
import { createChoiceRoomApi } from './choice-room-api'
import { createFriendsApi } from './friends-api'
import { createLampacPlaybackApi } from './lampac-pilot-api'
import { loadCatalogData } from './catalog-data'

const { localCatalog, collectionByFilm, hiveOnly, russianLabels, localizedDetails, catalogById } = loadCatalogData(new URL('../', import.meta.url))
const catalogApi = createCatalogApi(localCatalog, collectionByFilm, hiveOnly)
const lampacPlaybackApi = createLampacPlaybackApi([...hiveOnly, ...localCatalog])
const voteRoomApi = createVoteRoomApi(localCatalog)

const assetProxy: Record<string, ProxyOptions> = {
  '^/poster-image/(w92|w154|w185|w342|w500|w780|w1280|w300_and_h450_bestv2)/[A-Za-z0-9_-]+\\.(jpg|jpeg|png|webp)$': {
    target:'https://image.tmdb.org',changeOrigin:true,rewrite:path=>path.replace(/^\/poster-image\//,'/t/p/'),
    configure(proxy){proxy.on('proxyReq',request=>{for(const header of ['cookie','authorization','proxy-authorization','referer','origin'])request.removeHeader(header)})},
  },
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
  let hiveStatic:{revision:string;metadata:number[];atlas:string[]}|undefined
  try {
    const candidate=JSON.parse(readFileSync(new URL('./public/hive-static/manifest.json',import.meta.url),'utf8'))
    if(/^[a-f0-9]{20}$/.test(candidate.revision)&&Array.isArray(candidate.metadata)&&Array.isArray(candidate.atlas))hiveStatic=candidate
  } catch {}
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
      'import.meta.env.VITE_HIVE_STATIC_BASE': JSON.stringify(hiveStatic?'/hive-static/'+hiveStatic.revision:''),
      'import.meta.env.VITE_HIVE_STATIC_METADATA': JSON.stringify(hiveStatic?.metadata??[]),
      'import.meta.env.VITE_HIVE_STATIC_ATLAS': JSON.stringify(hiveStatic?.atlas??[]),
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

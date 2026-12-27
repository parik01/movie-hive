import { existsSync } from 'node:fs'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { createCatalogApi } from '../catalog-api'
import { loadCatalogData } from '../catalog-data'
import { createChoiceRoomApi, type Room } from '../choice-room-api'
import { createFriendsApi } from '../friends-api'
import { createLampacPlaybackApi } from '../lampac-pilot-api'
import { createVoteRoomApi } from '../vote-room-api'
import { localizeFilms } from './localize-films'
import { createFileRoomStorage } from './room-storage'
import { serveStatic } from './static-files'
import { createUpstream } from './upstream'

type Handler = (request: IncomingMessage, response: ServerResponse, next: () => void) => unknown

// Run from the application folder: node dist-server/server.mjs
const app = process.cwd()
// Same order as Vite: values already set win over later files.
for (const name of ['.env.production.local', '.env.production', '.env.local', '.env'])
  if (existsSync(resolve(app, name))) process.loadEnvFile(resolve(app, name))
const host = process.env.MOVIE_HIVE_HOST ?? '127.0.0.1'
const port = Number(process.env.MOVIE_HIVE_PORT ?? 4189)
const authUrl = process.env.VITE_SUPABASE_URL
const authKey = process.env.VITE_SUPABASE_PUBLISHABLE_KEY

const data = loadCatalogData(new URL('../', pathToFileURL(app + '/')))
const everything = [...data.hiveOnly, ...data.localCatalog]
const storage = process.env.MOVIE_HIVE_ROOMS_FILE ? createFileRoomStorage<Room>(process.env.MOVIE_HIVE_ROOMS_FILE) : undefined

async function verifyAccount(request: IncomingMessage) {
  const authorization = request.headers.authorization
  if (!authUrl || !authKey || !authorization?.startsWith('Bearer ')) return undefined
  const response = await fetch(new URL('/auth/v1/user', authUrl), { headers: { authorization, apikey: authKey }, signal: AbortSignal.timeout(5000) })
  if (!response.ok) return undefined
  const user = await response.json() as { id?: string }
  return typeof user.id === 'string' ? user.id : undefined
}

const handlers: Handler[] = [
  (request, response, next) => request.url?.split('?')[0] === '/healthz'
    ? response.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }).end('{"status":"ok"}') : next(),
  createCatalogApi(data.localCatalog, data.collectionByFilm, data.hiveOnly),
  createVoteRoomApi(data.localCatalog),
  createChoiceRoomApi(data.localCatalog, verifyAccount, undefined, storage),
  createFriendsApi(everything, authUrl, authKey),
  ...(process.env.MOVIE_HIVE_LAMPAC_ORIGIN ? [createLampacPlaybackApi(everything)] : []),
  createUpstream(body => localizeFilms(body, data)),
  (request, response, next) => request.url?.startsWith('/api/')
    ? response.writeHead(404, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }).end('{"error":"Не найдено."}') : next(),
  serveStatic(resolve(app, 'dist')),
]

const server = createServer((request, response) => {
  response.setHeader('Cross-Origin-Embedder-Policy', 'credentialless')
  response.setHeader('Cross-Origin-Opener-Policy', 'same-origin')
  response.setHeader('X-Content-Type-Options', 'nosniff')
  const fail = (error: unknown) => {
    console.error('Request failed:', error instanceof Error ? error.message : 'unknown')
    if (response.headersSent) response.destroy()
    else response.writeHead(500, { 'Content-Type': 'application/json' }).end('{"error":"Внутренняя ошибка."}')
  }
  const run = (index: number) => {
    try { Promise.resolve(handlers[index](request, response, () => run(index + 1))).catch(fail) }
    catch (error) { fail(error) }
  }
  run(0)
})
server.listen(port, host, () => console.log(`Movie Hive · http://${host}:${port}`))
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.once(signal, () => {
  storage?.flush()
  server.close(() => process.exit(0))
  server.closeIdleConnections()
  setTimeout(() => process.exit(0), 5000).unref()
})

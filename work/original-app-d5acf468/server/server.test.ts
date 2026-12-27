import { mkdtempSync, mkdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { createChoiceRoomApi, type Room } from '../choice-room-api'
import { defaultRoomSettings } from '../choice-games'
import type { CatalogFilm } from '../app/cmps/views/film/view/local-catalog'
import { createFileRoomStorage } from './room-storage'
import { serveStatic } from './static-files'
import { createUpstream } from './upstream'

type Handler = (request: IncomingMessage, response: ServerResponse, next: () => void) => unknown
const cleanup: (() => void)[] = []
afterEach(() => { while (cleanup.length) cleanup.pop()!() })

function folder() {
  const path = mkdtempSync(join(tmpdir(), 'movie-hive-'))
  cleanup.push(() => rmSync(path, { recursive: true, force: true }))
  return path
}
async function listen(handler: Handler) {
  const server = createServer((request, response) => { void handler(request, response, () => response.writeHead(418).end()) })
  await new Promise<void>(done => server.listen(0, '127.0.0.1', done))
  cleanup.push(() => server.close())
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`
}

describe('game rooms', () => {
  it('survive a server restart', async () => {
    const file = join(folder(), 'state', 'rooms.json')
    const films = Array.from({ length: 12 }, (_, i) => ({ id: 900001 + i, title: `Фильм ${i}`, kind: 'movie', tmdb_type: 'movie', genres: 'Drama', vote_average: 8, release_year: 2020, runtime: 110, poster_path: '/p.jpg' })) as CatalogFilm[]
    const players = ['0a123456-1234-4123-8123-123456789abc', '0b123456-1234-4123-8123-123456789abc']
    const call = async (base: string, player: number, query: string, body?: object) => {
      const response = await fetch(`${base}/api/choice-room?${query}`, { method: body ? 'POST' : 'GET', headers: { 'x-room-player': players[player] }, body: body && JSON.stringify(body) })
      return { status: response.status, data: await response.json() }
    }
    const storage = createFileRoomStorage<Room>(file)
    const before = await listen(createChoiceRoomApi(films, undefined, undefined, storage))
    const { data: created } = await call(before, 0, 'action=create', { mode: 'vote', settings: { ...defaultRoomSettings, watched: 'any' }, watched: [900001] })
    await call(before, 1, `code=${created.code}&action=join`, { mode: 'vote', watched: [] })
    storage.flush()
    expect(statSync(file).mode & 0o777).toBe(0o600)

    const after = await listen(createChoiceRoomApi(films, undefined, undefined, createFileRoomStorage<Room>(file)))
    const { status, data } = await call(after, 1, `code=${created.code}`)
    expect([status, data.players, data.phase]).toEqual([200, 2, 'vote'])
    const voted = await call(after, 0, `code=${created.code}&action=vote`, { revision: data.revision, value: 'skip' })
    expect(voted.status).toBe(200)
  })

  it('start empty when the saved file is damaged', () => {
    const file = join(folder(), 'rooms.json')
    writeFileSync(file, '{broken')
    expect(createFileRoomStorage(file).load()).toEqual([])
  })
})

describe('static files', () => {
  it('serves pages and assets but nothing outside the build', async () => {
    const root = join(folder(), 'dist')
    mkdirSync(join(root, 'assets'), { recursive: true })
    writeFileSync(join(root, 'index.html'), 'page')
    writeFileSync(join(root, 'assets', 'app-AbCd1234.js'), 'code')
    writeFileSync(join(root, '..', 'secret.txt'), 'secret')
    const base = await listen(serveStatic(root))
    expect(await (await fetch(`${base}/catalog`)).text()).toBe('page')
    const asset = await fetch(`${base}/assets/app-AbCd1234.js`)
    expect(asset.headers.get('cache-control')).toContain('immutable')
    expect((await fetch(`${base}/assets/app-AbCd1234.js`, { headers: { 'if-none-match': asset.headers.get('etag')! } })).status).toBe(304)
    expect((await fetch(`${base}/assets/missing.js`)).status).toBe(404)
    expect(await (await fetch(`${base}/%2e%2e%2fsecret.txt`)).text()).not.toContain('secret')
  })
})

describe('upstream assets', () => {
  it('opens only known addresses and never forwards visitor credentials', async () => {
    const requested: [string, RequestInit | undefined][] = []
    const load = (async (url: string, init?: RequestInit) => { requested.push([url, init]); return new Response('[]') }) as unknown as typeof fetch
    const base = await listen(createUpstream(body => body, load))
    expect((await fetch(`${base}/poster-image/w342/abc.jpg`, { headers: { cookie: 'a=b', authorization: 'Bearer x' } })).status).toBe(200)
    expect((await fetch(`${base}/original-localized/json/1/2.json`)).status).toBe(200)
    expect((await fetch(`${base}/poster-image/w9999/abc.jpg`)).status).toBe(418)
    expect((await fetch(`${base}/original-assets/private/x`)).status).toBe(418)
    expect(requested.map(([url]) => url)).toEqual(['https://image.tmdb.org/t/p/w342/abc.jpg', 'https://ntw-assets.port80.ch/json/1/2.json'])
    expect(requested.every(([, init]) => !init?.headers)).toBe(true)
  })
})

import { afterEach, describe, expect, it, vi } from 'vitest'
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { CatalogFilm } from './app/cmps/views/film/view/local-catalog'
import { authorizedLordFilmIds, createLampacPlaybackApi } from './lampac-pilot-api'

afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals() })

describe('manual authorized source', () => {
  const catalog = [{ id: 42, title: 'Test fixture', kind: 'movie', tmdb_type: 'movie' },
    { id: 43, title: 'Other fixture', kind: 'movie', tmdb_type: 'movie' }] as unknown as CatalogFilm[]
  async function request(path: string) {
    const writeHead = vi.fn()
    const end = vi.fn()
    const response = { writeHead, end, destroyed: false } as unknown as ServerResponse
    await createLampacPlaybackApi(catalog)({ url: path, method: 'GET' } as IncomingMessage, response, vi.fn())
    return { status: writeHead.mock.calls[0]?.[0], body: JSON.parse(end.mock.calls[0]?.[0] ?? '{}') }
  }
  it('defaults to no authorized IDs and ignores invalid values', () => {
    expect([...authorizedLordFilmIds(undefined)]).toEqual([])
    expect([...authorizedLordFilmIds('42, -12, 42, x, 0, 1.2, 9007199254740993')]).toEqual([42, -12])
  })
  it('advertises the manual source only for explicitly authorized titles', async () => {
    vi.stubEnv('MOVIE_HIVE_LORDFILM_AUTHORIZED_IDS', '42')
    expect(await request('/api/playback?id=42&capabilities=1')).toEqual({ status: 200, body: { manualProviders: ['lordfilm'] } })
    expect(await request('/api/playback?id=43&capabilities=1')).toEqual({ status: 200, body: { manualProviders: [] } })
  })
  it('rejects unauthorized source selection before contacting the provider', async () => {
    vi.stubEnv('MOVIE_HIVE_LORDFILM_AUTHORIZED_IDS', '42')
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    expect((await request('/api/playback?id=43&provider=lordfilm')).status).toBe(410)
    expect(fetchMock).not.toHaveBeenCalled()
  })
  it('accepts explicit selection for an authorized title without changing automatic providers', async () => {
    vi.stubEnv('MOVIE_HIVE_LORDFILM_AUTHORIZED_IDS', '42')
    const fetchMock = vi.fn().mockImplementation(async () => new Response(JSON.stringify({ type: 'movie', data: [] })))
    vi.stubGlobal('fetch', fetchMock)
    expect((await request('/api/playback?id=42&provider=lordfilm')).status).toBe(404)
    expect(fetchMock).toHaveBeenCalled()
    expect(String(fetchMock.mock.calls[0][0])).toContain('/lite/lordfilm?')
    fetchMock.mockClear()
    await request('/api/playback?id=42')
    expect(fetchMock).toHaveBeenCalled()
    expect(String(fetchMock.mock.calls[0][0])).toContain('/lite/veoveo?')
    expect(fetchMock.mock.calls.every(call => !String(call[0]).includes('/lite/lordfilm?'))).toBe(true)
  })
})

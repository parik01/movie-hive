import { afterEach, describe, expect, it, vi } from 'vitest'
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { CatalogFilm } from './app/cmps/views/film/view/local-catalog'
import { createLampacPlaybackApi } from './lampac-pilot-api'

afterEach(() => vi.unstubAllGlobals())

describe('manual source selection', () => {
  const catalog = [{ id: 42, title: 'Test fixture', kind: 'movie', tmdb_type: 'movie', release_year: 1922 }] as unknown as CatalogFilm[]
  async function request(path: string) {
    const writeHead = vi.fn()
    const end = vi.fn()
    const response = { writeHead, end, destroyed: false } as unknown as ServerResponse
    await createLampacPlaybackApi(catalog)({ url: path, method: 'GET' } as IncomingMessage, response, vi.fn())
    return { status: writeHead.mock.calls[0]?.[0], body: JSON.parse(end.mock.calls[0]?.[0] ?? '{}') }
  }
  it('accepts manual selection without changing automatic sources', async () => {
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
  it('keeps previously retired providers disabled', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    for (const provider of ['collaps', 'kinogo', 'kinolord']) {
      expect((await request('/api/playback?id=42&provider=' + provider)).status).toBe(410)
    }
    expect(fetchMock).not.toHaveBeenCalled()
  })
})

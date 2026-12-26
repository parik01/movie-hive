import { afterEach, describe, expect, it, vi } from 'vitest'
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { CatalogFilm } from './app/cmps/views/film/view/local-catalog'
import { createLampacPlaybackApi } from './lampac-pilot-api'

afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.resetModules() })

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
  it('accepts only the signed local HLS endpoint returned by the selected provider', async () => {
    vi.stubEnv('MOVIE_HIVE_STREAM_SECRET', 'fixture-secret')
    vi.stubEnv('MOVIE_HIVE_LAMPAC_ORIGIN', 'http://127.0.0.1:19118')
    vi.resetModules()
    const { createLampacPlaybackApi: signedApi } = await import('./lampac-pilot-api')
    const fixture = '/lite/lordfilm/video.m3u8?uri=https%3A%2F%2Fexample.com%2Ffixture.m3u8#.m3u8'
    const fetchMock = vi.fn().mockResolvedValueOnce(new Response(JSON.stringify({
      type: 'movie', data: [{ method: 'play', translate: 'Дубляж', url: fixture }],
    })))
    vi.stubGlobal('fetch', fetchMock)
    const writeHead = vi.fn()
    const end = vi.fn()
    const response = { writeHead, end, destroyed: false } as unknown as ServerResponse
    await signedApi(catalog)({ url: '/api/playback?id=42&provider=lordfilm', method: 'GET' } as IncomingMessage, response, vi.fn())
    expect(writeHead.mock.calls[0]?.[0]).toBe(200)
    const body = JSON.parse(end.mock.calls[0]?.[0] ?? '{}')
    expect(body.provider).toBe('lordfilm')
    expect(body.sources[0].url).toMatch(/^\/api\/playback-stream\?token=/)
    expect(body.sources[0].format).toBe('hls')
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

describe('Resident Evil 2026 release identity',()=>{
  const catalog=[{id:1423191,tmdb_id:1423191,imdb_id:'tt35538033',title:'Обитель зла',original_title:'Resident Evil',kind:'movie',tmdb_type:'movie',release_year:2026}] as unknown as CatalogFilm[]
  async function request(year?:number,itemYear?:number){
    vi.stubGlobal('fetch',vi.fn().mockImplementation(async()=>new Response(JSON.stringify({type:'movie',year,movie_title:'Resident Evil',data:[{method:'play',year:itemYear,translate:'Дубляж',url:'http://127.0.0.1:19118/proxy/test.m3u8'}]}))))
    const writeHead=vi.fn(),end=vi.fn()
    await createLampacPlaybackApi(catalog)({url:'/api/playback?id=1423191&provider=lordfilm',method:'GET'} as IncomingMessage,{writeHead,end,destroyed:false} as unknown as ServerResponse,vi.fn())
    return {status:writeHead.mock.calls[0]?.[0],body:JSON.parse(end.mock.calls[0]?.[0]??'{}')}
  }
  it('rejects old and unknown release years',async()=>{
    expect((await request(2002)).status).toBe(404)
    expect((await request()).status).toBe(404)
    expect((await request(2026,2002)).status).toBe(404)
  })
  it('accepts an explicitly matching release year',async()=>{
    const result=await request(2026)
    expect(result.status).toBe(200)
    expect(result.body.verifiedReleaseYear).toBe(2026)
  })
})

describe('movie identity regression', () => {
  const catalog = [
    { id: 1304313, tmdb_id: 1304313, title: 'Мумия', original_title: "Lee Cronin's The Mummy", kind: 'movie', tmdb_type: 'movie', release_year: 2026 },
    { id: 99, tmdb_id: 99, imdb_id: 'tt1234', title: 'Мумия', original_title: 'The Mummy', kind: 'movie', tmdb_type: 'movie', release_year: 1999 },
  ] as unknown as CatalogFilm[]
  async function request(id: number, metadata: object, itemMetadata: object = {}) {
    vi.stubGlobal('fetch', vi.fn().mockImplementation(async () => new Response(JSON.stringify({ type: 'movie', ...metadata, data: [{ method: 'play', translate: 'Дубляж', url: 'http://127.0.0.1:19118/proxy/fixture.m3u8', ...itemMetadata }] }))))
    const writeHead = vi.fn(), end = vi.fn()
    await createLampacPlaybackApi(catalog)({ url: `/api/playback?id=${id}&provider=lordfilm`, method: 'GET' } as IncomingMessage, { writeHead, end, destroyed: false } as unknown as ServerResponse, vi.fn())
    return { status: writeHead.mock.calls[0]?.[0], body: JSON.parse(end.mock.calls[0]?.[0] ?? '{}') }
  }
  it('rejects the wrong or unconfirmed Mummy (2026)', async () => {
    for (const evidence of [{ year: 1999 }, {}, { year: 2026 }, { tmdb_id: 99, year: 2026 }, { tmdb_id: 1304313 }, { year: 2026, movie_title: 'Different movie' }]) {
      expect((await request(1304313, evidence)).status).toBe(404)
    }
  })
  it('accepts consistent explicit identity but rejects conflicting individual items', async () => {
    const evidence = { year: 2026, movie_title: "Lee Cronin's The Mummy", tmdb_id: 1304313 }
    expect((await request(1304313, evidence)).body.verifiedMovie).toEqual({ id: 1304313, year: 2026 })
    expect((await request(1304313, evidence, { tmdb_id: 99 })).status).toBe(404)
    expect((await request(99, {})).status).toBe(404)
    expect((await request(99, { imdb_id: 'tt1234', year: 1999 })).status).toBe(200)
  })
})

// Regression: an episode lookup may return the same allowlisted router with
// an opaque pathname. No stream requests are performed by these fixtures.
describe('episodic opaque media metadata', () => {
  const series = [{ id: -1000019, title: 'Fixture series', original_title: 'Fixture series', imdb_id: 'tt0460681', kind: 'tv', tmdb_type: 'tv', release_year: 2005 }] as unknown as CatalogFilm[]
  const allowed = 'https://api.rstprgapipt.com/content-router/fixture-episode'
  async function episodeRequest(url: string, season = 2, episode = 3) {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ type: 'episode', data: [
      { method: 'play', s: 2, e: 2, url: 'https://api.rstprgapipt.com/content-router/wrong-episode' },
      { method: 'play', s: season, e: episode, url },
    ] })))
    vi.stubGlobal('fetch', fetchMock)
    const writeHead = vi.fn(), end = vi.fn()
    await createLampacPlaybackApi(series)({ url: '/api/playback?id=-1000019&provider=veoveo&season=2&episode=3', method: 'GET' } as IncomingMessage, { writeHead, end, destroyed: false } as unknown as ServerResponse, vi.fn())
    expect(fetchMock).toHaveBeenCalledTimes(1)
    return { status: writeHead.mock.calls[0]?.[0], body: JSON.parse(end.mock.calls[0]?.[0] ?? '{}') }
  }
  it('passes the exact episode from the existing trusted router without assuming its format', async () => {
    expect(await episodeRequest(allowed)).toEqual({ status: 200, body: { provider: 'veoveo', sources: [{ label: 'Авто', url: allowed }] } })
  })
  it('retains the restrictions on hosts, protocols and paths', async () => {
    for (const url of ['https://example.test/content-router/fixture', 'http://api.rstprgapipt.com/content-router/fixture', 'https://api.rstprgapipt.com:8443/content-router/fixture', 'https://user@api.rstprgapipt.com/content-router/fixture', 'https://api.rstprgapipt.com/other/fixture']) {
      expect((await episodeRequest(url)).status).toBe(404)
    }
  })
  it('does not accept an unrelated season or episode', async () => {
    expect((await episodeRequest(allowed, 1, 3)).status).toBe(404)
    expect((await episodeRequest(allowed, 2, 4)).status).toBe(404)
  })
})

// The metadata fixture lists multiple distinct translations. It never loads
// media or contacts an external provider.
describe('Russian-dub inventory regression',()=>{
 const movie=[{id:4242,tmdb_id:4242,title:'Synthetic film',original_title:'Synthetic film',kind:'movie',tmdb_type:'movie',release_year:2000,imdb_id:'tt1234567'}] as unknown as CatalogFilm[]
 async function request(translate:string,url='http://127.0.0.1:19118/proxy/fixture.m3u8',year=2000){
  const fetchMock=vi.fn().mockResolvedValue(new Response(JSON.stringify({type:'movie',year,data:[{method:'play',translate,url}]})))
  vi.stubGlobal('fetch',fetchMock)
  const writeHead=vi.fn(),end=vi.fn()
  await createLampacPlaybackApi(movie)({url:'/api/playback?id=4242&provider=lordfilm',method:'GET'} as IncomingMessage,{writeHead,end,destroyed:false} as unknown as ServerResponse,vi.fn())
  expect(fetchMock).toHaveBeenCalledTimes(1)
  return {status:writeHead.mock.calls[0]?.[0],body:JSON.parse(end.mock.calls[0]?.[0]??'{}')}
 }
 it('keeps the existing allowed source when an independently labelled Russian dub is available',async()=>{
  const reply=await request('Рус. Дублированный, Омикрон (укр), Eng.Original')
  expect(reply.status).toBe(200);expect(reply.body.sources).toHaveLength(1)
 })
 it('continues to reject foreign-only, ambiguous audio and cinema audio',async()=>{
  for(const label of ['English original, Украинский дубляж','Русский дубляж (English original), Eng.Original','Русский дубляж HDTS, English original','Дублированный, Eng.Original'])expect((await request(label)).status).toBe(404)
 })
 it('does not relax host or film identity restrictions',async()=>{
  const label='Русский дубляж, English original'
  expect((await request(label,'https://untrusted.example/fixture.m3u8')).status).toBe(404)
  expect((await request(label,'http://127.0.0.1:19118/proxy/fixture.m3u8',1999)).status).toBe(404)
 })
})

describe('playback lookup error classification', () => {
  const film = { id: 21, tmdb_id: 21, title: 'Fixture title', original_title: 'Fixture title', kind: 'movie', tmdb_type: 'movie', release_year: 2020 } as unknown as CatalogFilm
  async function check(response: () => Response) {
    vi.stubGlobal('fetch', vi.fn(async () => response()))
    const writeHead = vi.fn(), end = vi.fn()
    await createLampacPlaybackApi([film])({ url: '/api/playback?id=21&provider=veoveo', method: 'GET' } as IncomingMessage, { writeHead, end, destroyed: false } as unknown as ServerResponse, vi.fn())
    return { status: writeHead.mock.calls[0]?.[0], body: JSON.parse(end.mock.calls[0]?.[0] ?? '{}') }
  }
  it('distinguishes upstream errors and malformed replies from a confirmed empty lookup', async () => {
    for (const status of [408, 429, 500, 503]) {
      expect(await check(() => new Response(null, { status }))).toMatchObject({ status: 503, body: { code: 'source_unavailable' } })
    }
    expect(await check(() => new Response('not json'))).toMatchObject({ status: 503, body: { code: 'source_unavailable' } })
    expect((await check(() => new Response(null, { status: 404 }))).status).toBe(404)
    expect((await check(() => new Response(JSON.stringify({ type: 'movie', data: [] })))).status).toBe(404)
  })
})

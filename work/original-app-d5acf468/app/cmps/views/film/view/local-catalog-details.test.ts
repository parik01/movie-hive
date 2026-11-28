import { afterEach, describe, expect, it, vi } from 'vitest'
import { loadCatalogDetails, type CatalogDetails } from './local-catalog'

const fixture = (id: number): CatalogDetails => ({ film: { id, title: 'Film', cast: '' }, related: [] })

function pendingFetch() {
  let finish!: (response: Response) => void
  const fetchMock = vi.fn((_url: string, options?: RequestInit) => new Promise<Response>((resolve, reject) => {
    finish = resolve
    const signal = options?.signal
    signal?.addEventListener('abort', () => reject(signal.reason), { once: true })
  }))
  vi.stubGlobal('fetch', fetchMock)
  return { fetchMock, complete: (id: number) => finish(new Response(JSON.stringify(fixture(id)))) }
}

afterEach(() => vi.unstubAllGlobals())

describe('film details request sharing', () => {
  it('joins a pending prefetch and reuses the completed response', async () => {
    const { fetchMock, complete } = pendingFetch()
    const prefetch = loadCatalogDetails(81001)
    const opened = loadCatalogDetails(81001)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    complete(81001)
    expect(await prefetch).toEqual(fixture(81001))
    expect(await opened).toEqual(fixture(81001))
    expect(await loadCatalogDetails(81001)).toEqual(fixture(81001))
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('cancels only the caller when another consumer is active', async () => {
    const { fetchMock, complete } = pendingFetch()
    const controller = new AbortController()
    const prefetch = loadCatalogDetails(81002, controller.signal)
    const rejected = expect(prefetch).rejects.toMatchObject({ name: 'AbortError' })
    const opened = loadCatalogDetails(81002)
    controller.abort()
    await rejected
    expect(fetchMock.mock.calls[0][1]?.signal?.aborted).toBe(false)
    complete(81002)
    expect(await opened).toEqual(fixture(81002))
  })

  it('aborts an abandoned request and permits a new one', async () => {
    const { fetchMock, complete } = pendingFetch()
    const controller = new AbortController()
    const abandoned = loadCatalogDetails(81003, controller.signal)
    const rejected = expect(abandoned).rejects.toMatchObject({ name: 'AbortError' })
    controller.abort()
    await rejected
    expect(fetchMock.mock.calls[0][1]?.signal?.aborted).toBe(true)
    const reopened = loadCatalogDetails(81003)
    expect(fetchMock).toHaveBeenCalledTimes(2)
    complete(81003)
    expect(await reopened).toEqual(fixture(81003))
  })

  it('does not cache failed requests or fetch for already aborted callers', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response('', { status: 503 }))
      .mockResolvedValueOnce(new Response(JSON.stringify(fixture(81004))))
    vi.stubGlobal('fetch', fetchMock)
    const controller = new AbortController()
    controller.abort()
    await expect(loadCatalogDetails(81004, controller.signal)).rejects.toMatchObject({ name: 'AbortError' })
    expect(fetchMock).not.toHaveBeenCalled()
    await expect(loadCatalogDetails(81004)).rejects.toThrow('Catalog unavailable')
    expect(await loadCatalogDetails(81004)).toEqual(fixture(81004))
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('does not cache a missing film', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ film: null, related: [] })))
      .mockResolvedValueOnce(new Response(JSON.stringify(fixture(81005))))
    vi.stubGlobal('fetch', fetchMock)
    expect((await loadCatalogDetails(81005)).film).toBeNull()
    expect(await loadCatalogDetails(81005)).toEqual(fixture(81005))
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })
})

it('resolves Toy Story installments separately from the cinematic universe', async () => {
  const films = [
    { id: 862, title: 'История игрушек', kind: 'cartoon', tmdb_type: 'movie', release_year: 1995 },
    { id: 863, title: 'История игрушек 2', kind: 'cartoon', tmdb_type: 'movie', release_year: 1999 },
    { id: 10193, title: 'История игрушек: Большой побег', kind: 'cartoon', tmdb_type: 'movie', release_year: 2010 },
    { id: 301528, title: 'История игрушек 4', kind: 'cartoon', tmdb_type: 'movie', release_year: 2019 },
    { id: 1084244, title: 'История игрушек 5', kind: 'cartoon', tmdb_type: 'movie', release_year: 2026 },
    { id: 718789, title: 'Базз Лайтер', kind: 'cartoon', tmdb_type: 'movie', release_year: 2022 },
  ]
  const mock = vi.fn(async (url: string) => new Response(JSON.stringify(url.includes('/item?')
    ? { film: { ...films[4], cast: '' }, related: [] }
    : films.filter(item => item.id !== 1084244).reverse())))
  vi.stubGlobal('fetch', mock)
  const result = await loadCatalogDetails(1084244)
  expect(result.related.map(item => item.id)).toEqual([862, 863, 10193, 301528])
  expect(result.cinematicUniverse?.items.map(item => item.id)).toContain(718789)
  expect(result.related.map(item => item.id)).not.toContain(718789)
  expect(result.related.map(item => item.id)).not.toContain(1084242)
  expect(mock).toHaveBeenCalledTimes(3)
})

it('restores the omitted second Avatar film when the old API has no record', async () => {
  const first = { id: 19995, title: 'Аватар', tmdb_type: 'movie', release_year: 2009 }
  const third = { id: 83533, title: 'Аватар: Пламя и пепел', tmdb_type: 'movie', release_year: 2025 }
  vi.stubGlobal('fetch', vi.fn(async (url: string) => new Response(JSON.stringify(url.includes('/item?')
    ? { film: { ...third, cast: '' }, related: [first] }
    : []))))
  const result = await loadCatalogDetails(83533)
  expect(result.related.map(item => item.id)).toEqual([19995, 76600])
  expect(result.related[1].title).toBe('Аватар: Путь воды')
  expect(result.franchiseIds).toEqual(expect.arrayContaining([19995, 76600, 83533]))
})


it('connects VisionQuest to both the WandaVision trilogy and the mixed-media MCU without film-franchise awards', async () => {
  const films = [
    { id:1726, title:'Iron Man', tmdb_type:'movie', release_year:2008 },
    { id:-1041748, title:'WandaVision', tmdb_type:'tv', imdb_id:'tt9140560', release_year:2021 },
    { id:-1058948, title:'Agatha All Along', tmdb_type:'tv', imdb_id:'tt15571732', release_year:2024 },
    { id:-1064950, title:'VisionQuest', tmdb_type:'tv', imdb_id:'tt23112594', release_year:2026 },
    { id:-98123, title:'Loki', tmdb_type:'tv', imdb_id:'tt9140554', release_year:2021 },
  ]
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    if (url.includes('/item?')) return new Response(JSON.stringify({ film:{...films[3],cast:''},related:[] }))
    if (url.endsWith('/import-match')) {
      const queries = JSON.parse(String(init?.body)) as {imdb:string}[]
      return new Response(JSON.stringify(queries.map(query => films.filter(film=>film.imdb_id === query.imdb))))
    }
    const ids = new URL(url,'https://example.test').searchParams.get('ids')?.split(',').map(Number) ?? []
    return new Response(JSON.stringify(films.filter(film=>ids.includes(film.id))))
  }))
  const result = await loadCatalogDetails(-1064950)
  expect(result.cinematicUniverse?.title).toBe('Кинематографическая вселенная Marvel')
  expect(result.cinematicUniverse?.items.map(item=>item.id)).toEqual(expect.arrayContaining([1726,-1041748,-1058948,-98123]))
  expect(result.connectedStories?.items.map(item=>item.id)).toEqual([-1041748,-1058948])
  expect(result.related).toEqual([])
  expect(result.franchiseIds).toBeUndefined()
})


it('resolves Alien and Alien: Earth in both directions without counting the series as a film installment', async () => {
  const films = [
    {id:348,title:'Alien',tmdb_type:'movie',release_year:1979},
    {id:679,title:'Aliens',tmdb_type:'movie',release_year:1986},
    {id:-70001,title:'Alien: Earth',tmdb_type:'tv',imdb_id:'tt13623632',release_year:2025},
    {id:-70002,title:'Unrelated title',tmdb_type:'tv',imdb_id:'tt9999999',release_year:2025},
  ]
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    if (url.endsWith('/import-match')) {
      const queries = JSON.parse(String(init?.body)) as {imdb:string}[]
      return new Response(JSON.stringify(queries.map(query=>films.filter(item=>item.imdb_id===query.imdb))))
    }
    const params = new URL(url,'https://example.test').searchParams
    if (url.includes('/item?')) return new Response(JSON.stringify({film:{...films.find(item=>item.id===Number(params.get('id'))),cast:''},related:[]}))
    const ids = params.get('ids')?.split(',').map(Number) ?? []
    return new Response(JSON.stringify(films.filter(item=>ids.includes(item.id))))
  }))
  const movie = await loadCatalogDetails(348)
  const series = await loadCatalogDetails(-70001)
  expect(movie.cinematicUniverse?.key).toBe('alien')
  expect(movie.cinematicUniverse?.items.map(item=>item.id)).toContain(-70001)
  expect(movie.related.map(item=>item.id)).not.toContain(-70001)
  expect(series.cinematicUniverse?.items.map(item=>item.id)).toEqual(expect.arrayContaining([348,679]))
  expect(series.related).toEqual([])
  expect(series.franchiseIds).toBeUndefined()
})

it('keeps animation spin-offs in the correct universe, not another Disney franchise', async () => {
  const { cinemaUniverseFor } = await import('./cinema-universes')
  expect(cinemaUniverseFor(-80001,'tt13622956','tv')?.key).toBe('zootopia')
  expect(cinemaUniverseFor(-80002,'tt13622958','tv')?.key).toBe('big-hero-six')
  expect(cinemaUniverseFor(-80003,'tt11981568','tv')?.key).toBe('cars')
  expect(cinemaUniverseFor(-80004,'tt13159924','tv')?.key).toBe('the-boys')
  expect(cinemaUniverseFor(-80005,'tt33043892','tv')?.key).toBe('dexter')
  expect(cinemaUniverseFor(-80006,'tt15435876','tv')?.key).toBe('batman-reeves')
  expect(cinemaUniverseFor(-80007,'tt26545355','tv')?.key).toBe('dcu')
  expect(cinemaUniverseFor(414906,undefined,'movie')?.key).toBe('batman-reeves')
  expect(cinemaUniverseFor(268,undefined,'movie')).toBeUndefined()
  expect(cinemaUniverseFor(-80008,'tt9999999','tv')).toBeUndefined()
  expect(cinemaUniverseFor(348,undefined,'tv')).toBeUndefined()
})


it('recognizes the real VisionQuest catalog URL even when IMDb metadata is missing', async () => {
  const films = [
    { id:1726, title:'Iron Man', tmdb_type:'movie', release_year:2008 },
    { id:1000085271, title:'WandaVision', tmdb_type:'tv', release_year:2021 },
    { id:1000138501, title:'Agatha All Along', tmdb_type:'tv', release_year:2024 },
    { id:1000213375, title:'VisionQuest', tmdb_type:'tv', release_year:2026 },
  ]
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    if (url.includes('/item?')) return new Response(JSON.stringify({film:{...films[3],cast:''},related:[]}))
    if (url.endsWith('/import-match')) return new Response('[]', {status:404})
    const ids = new URL(url,'https://example.test').searchParams.get('ids')?.split(',').map(Number) ?? []
    return new Response(JSON.stringify(films.filter(item=>ids.includes(item.id))))
  }))
  const result = await loadCatalogDetails(1000213375)
  expect(result.cinematicUniverse?.key).toBe('mcu')
  expect(result.cinematicUniverse?.items.map(item=>item.id)).toEqual(expect.arrayContaining([1726,1000085271,1000138501]))
  expect(result.connectedStories?.items.map(item=>item.id)).toEqual([1000085271,1000138501])
  expect(result.franchiseIds).toBeUndefined()
})


it('recovers all eight original Dexter seasons from a partial catalog without losing episode metadata', async () => {
  const { loadCatalogEpisodes } = await import('./local-catalog')
  const first = { season: 1, episode: 1, name: 'Dexter' }
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify([first, { season: 2, episode: 1 }]))))
  const episodes = await loadCatalogEpisodes(-1000161, 'tt0773262', new AbortController().signal)
  expect(episodes).toHaveLength(96)
  expect(episodes[0]).toEqual(first)
  expect(episodes[95]).toEqual({ season: 8, episode: 12 })
  const sequel = await loadCatalogEpisodes(1000259909, 'tt33043892', new AbortController().signal)
  expect(sequel).toHaveLength(2)
})
it('recognizes Dexter universe catalog IDs when lookup responses omit IMDb IDs', async () => {
  const { cinemaUniverseFor } = await import('./cinema-universes')
  for (const id of [-1000161,-1058846,1000219937,1000259909,-1007001])
    expect(cinemaUniverseFor(id,undefined,'tv')?.key).toBe('dexter')
  expect(cinemaUniverseFor(-1001953,undefined,'tv')).toBeUndefined()
})

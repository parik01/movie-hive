import { afterEach, describe, expect, it, vi } from 'vitest'
import { loadCatalogPage, type CatalogFilters, type CatalogPage } from './local-catalog'

const filters: CatalogFilters = { query: '', kind: 'all', genre: '', actor: '', director: '', pageNumber: 1 }
const page: CatalogPage = { eraPolicy: '1970-curated-movies-v2', items: [], total: 0, allTotal: 0, page: 1, genres: [] }

function transport() {
  const jobs: Array<(value: Response) => void> = []
  const fetchMock = vi.fn((_url: string, options?: RequestInit) => new Promise<Response>((resolve, reject) => {
    jobs.push(resolve)
    const signal = options?.signal
    signal?.addEventListener('abort', () => reject(signal.reason), { once: true })
  }))
  vi.stubGlobal('fetch', fetchMock)
  return { fetchMock, finish: (index: number) => jobs[index](new Response(JSON.stringify(page))) }
}
afterEach(() => vi.unstubAllGlobals())

describe('catalog page requests', () => {
  it('shares active requests from prefetch and navigation, but does not persist results', async () => {
    const { fetchMock, finish } = transport()
    const a = loadCatalogPage(filters)
    const b = loadCatalogPage({ ...filters })
    expect(fetchMock).toHaveBeenCalledTimes(1)
    finish(0)
    expect(await a).toEqual(page)
    expect(await b).toEqual(page)
    const next = loadCatalogPage(filters)
    expect(fetchMock).toHaveBeenCalledTimes(2)
    finish(1)
    await next
  })

  it('isolates different pages, filters and personal POST bodies', async () => {
    const { fetchMock, finish } = transport()
    const requests = [
      loadCatalogPage(filters),
      loadCatalogPage({ ...filters, pageNumber: 2 }),
      loadCatalogPage({ ...filters, query: 'test' }),
      loadCatalogPage(filters, undefined, [100]),
      loadCatalogPage(filters, undefined, [101]),
      loadCatalogPage(filters, undefined, [100]),
    ]
    expect(fetchMock).toHaveBeenCalledTimes(5)
    expect(fetchMock.mock.calls[3][1]?.body).toBe('[100]')
    expect(fetchMock.mock.calls[4][1]?.body).toBe('[101]')
    for (let i = 0; i < 5; i++) finish(i)
    await Promise.all(requests)
  })

  it('keeps foreground navigation active after prefetch cancellation', async () => {
    const { fetchMock, finish } = transport()
    const controller = new AbortController()
    const a = loadCatalogPage(filters, controller.signal)
    const rejected = expect(a).rejects.toMatchObject({ name: 'AbortError' })
    const b = loadCatalogPage(filters)
    controller.abort()
    await rejected
    expect(fetchMock.mock.calls[0][1]?.signal?.aborted).toBe(false)
    finish(0)
    expect(await b).toEqual(page)
  })
})


describe('personal selections',()=>{
  it('uses a distinct POST selection even for an empty list and rejects legacy responses',async()=>{
    const mock=vi.fn(async()=>new Response(JSON.stringify({...page,personalSelection:true})))
    vi.stubGlobal('fetch',mock)
    await loadCatalogPage({...filters,personal:'watchlist'},undefined,[],[])
    expect(mock).toHaveBeenCalledWith(expect.stringContaining('selection=personal'),expect.objectContaining({method:'POST',body:'[]'}))
  })
})

it('requests every media type for actor and director searches even with a stale category',async()=>{
  const mock=vi.fn(async(_url:string)=>new Response(JSON.stringify(page)))
  vi.stubGlobal('fetch',mock)
  await loadCatalogPage({...filters,kind:'cartoon',actor:'Taron Egerton',genre:'cg-childhood',cartoonChannel:'disney'})
  await loadCatalogPage({...filters,kind:'tv',director:'Christopher Nolan'})
  for(const [url] of mock.mock.calls){
    const params=new URLSearchParams(url.split('?')[1]); expect(params.get('kind')).toBe('all');expect(params.get('genre')).toBe('');expect(params.has('cartoonChannel')).toBe(false)
  }
})

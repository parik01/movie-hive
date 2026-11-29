import { Readable } from 'node:stream'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { describe, expect, it, vi } from 'vitest'
import { createCatalogApi } from './catalog-api'
import { createCatalogFilter } from './app/utils/workspace-films'
import type { CatalogFilm, CatalogPage } from './app/cmps/views/film/view/local-catalog'

function fixture(id: number, overrides: Partial<CatalogFilm> = {}): CatalogFilm {
  return {
    id, title: `Фильм ${id}`, original_title: `Film ${id}`, kind: 'movie',
    genres: 'Drama', cast: 'Actor', director: 'Director', release_year: 2020,
    vote_average: 8, popularity: id, ...overrides,
  } as CatalogFilm
}

function requestPage(api: ReturnType<typeof createCatalogApi>, query: string, excluded?: number[]) {
  return new Promise<CatalogPage>((resolve, reject) => {
    const request = Object.assign(Readable.from(excluded === undefined ? [] : [JSON.stringify(excluded)]), {
      method: excluded === undefined ? 'GET' : 'POST',
      url: '/api/catalog?' + query,
    }) as unknown as IncomingMessage
    const response = {
      destroyed: false,
      writeHead(status: number) { expect(status).toBe(200) },
      end(body: string) { resolve(JSON.parse(body) as CatalogPage) },
    } as unknown as ServerResponse
    api(request, response, () => reject(new Error('Catalog route not handled')))
  })
}

describe('catalog performance regression', () => {
  it('preserves matching rules for prepared search fields', () => {
    const films = [
      fixture(1, { title: 'Амели', original_title: 'Amélie', genres: 'Drama, Romance', cast: 'Audrey Tautou', director: 'Jean-Pierre Jeunet' }),
      fixture(2, { title: 'Драма', genres: 'Drama' }),
      fixture(3, { title: 'Амели', kind: 'tv', genres: 'Drama' }),
    ]
    const filter = createCatalogFilter(films)
    expect(filter('amelie', 'all', '').map(f => f.id)).toEqual([1])
    expect(filter('амели', 'movie', '').map(f => f.id)).toEqual([1])
    expect(filter('', 'all', 'Drama', '', '', ['Romance']).map(f => f.id)).toEqual([1])
    expect(filter('', 'all', '', 'AUDREY TAUTOU', 'jean-pierre jeunet').map(f => f.id)).toEqual([1])
    expect(filter('', 'all', '').map(f => f.id)).toEqual([1, 2, 3])
    expect(filter('amelie', 'all', '').map(f => f.id)).toEqual([1])
  })

  it('reuses public selection across pages, keeps sort/filter keys separate and excludes personal POSTs', async () => {
    const catalog = Array.from({ length: 100 }, (_, index) => fixture(index + 1))
    const filterSpy = vi.spyOn(catalog, 'filter')
    try {
      const api = createCatalogApi(catalog, {})
      filterSpy.mockClear()
      const first = await requestPage(api, 'kind=movie&sort=popular&page=1')
      const calls = filterSpy.mock.calls.length
      expect(calls).toBeGreaterThan(0)
      expect(first.items.map(f => f.id)).toEqual(Array.from({ length: 48 }, (_, i) => 100 - i))
      expect(first.total).toBe(100)
      const second = await requestPage(api, 'page=2&sort=popular&kind=movie')
      expect(second.items.map(f => f.id)).toEqual(Array.from({ length: 48 }, (_, i) => 52 - i))
      expect(filterSpy.mock.calls.length).toBe(calls)

      const personal = await requestPage(api, 'kind=movie&sort=popular&page=1', [100])
      expect(personal.total).toBe(99)
      expect(personal.items[0].id).toBe(99)
      expect((await requestPage(api, 'kind=movie&sort=popular&page=1')).items[0].id).toBe(100)
      expect((await requestPage(api, 'kind=movie&sort=popular&genre=Comedy')).total).toBe(0)
      expect((await requestPage(api, 'kind=movie&sort=rating')).items[0].id).toBe(1)
    } finally {
      filterSpy.mockRestore()
    }
  })

  it('expires public selection cache instead of retaining it indefinitely', async () => {
    const clock = vi.spyOn(Date, 'now')
    const now = Date.now()
    const catalog = [fixture(1), fixture(2)]
    const filterSpy = vi.spyOn(catalog, 'filter')
    try {
      clock.mockReturnValue(now)
      const api = createCatalogApi(catalog, {})
      filterSpy.mockClear()
      await requestPage(api, 'sort=popular')
      const calls = filterSpy.mock.calls.length
      await requestPage(api, 'sort=popular&page=2')
      expect(filterSpy.mock.calls.length).toBe(calls)
      clock.mockReturnValue(now + 60_001)
      await requestPage(api, 'sort=popular')
      expect(filterSpy.mock.calls.length).toBeGreaterThan(calls)
    } finally {
      filterSpy.mockRestore()
      clock.mockRestore()
    }
  })
})

it('archives pre-1950 movies before pagination while preserving classics, collection members and all other media', async () => {
  const catalog = [
    fixture(775, { release_year: 1902 }),
    fixture(5698, { release_year: 1903 }),
    fixture(400001, { release_year: 1947 }),
    fixture(400002, { release_year: 1951 }),
    fixture(400003, { release_year: 1950 }),
    fixture(400004, { release_year: 1949, kind: 'cartoon' }),
    fixture(400005, { release_year: 0 }),
  ]
  const api = createCatalogApi(catalog, { '400001': 100, '400002': 100 })
  const page = await requestPage(api, 'kind=all&sort=oldest')
  expect(page.eraPolicy).toBe('1950-classics-v1')
  expect(page.total).toBe(6)
  expect(page.allTotal).toBe(6)
  expect(page.items.map(f => f.id)).toEqual(expect.arrayContaining([775, 400001, 400002, 400003, 400004, 400005]))
  expect(page.items.some(f => f.id === 5698)).toBe(false)
  expect((await requestPage(api, 'kind=movie&beforeYear=1950')).items.map(f => f.id)).toEqual(expect.arrayContaining([775, 400001]))
  const lookup = await new Promise<{ id: number }[]>((resolve, reject) => {
    const request = Object.assign(Readable.from([]), { method: 'GET', url: '/api/catalog/lookup?ids=5698' }) as unknown as IncomingMessage
    const response = { destroyed: false, writeHead(status: number) { expect(status).toBe(200) }, end(body: string) { resolve(JSON.parse(body)) } } as unknown as ServerResponse
    api(request, response, () => reject(new Error('Lookup unavailable')))
  })
  expect(lookup[0]?.id).toBe(5698)
})


it('defaults to recognized releases while preserving explicit chronological sorting', async () => {
  const api = createCatalogApi([
    fixture(1, { release_year: 1994, release_date: '1994-10-01', vote_average: 9.5, vote_count: 30000 }),
    fixture(2, { release_year: 2026, release_date: '2026-09-03' }),
    fixture(3, { release_year: 2026, release_date: '2026-11-01', kind: 'tv' }),
    fixture(4, { release_year: 2025, release_date: '2025-11-01' }),
  ], {})
  for (const sort of ['newest', 'new']) {
    expect((await requestPage(api, 'kind=all&sort='+sort)).items.map(f=>f.id)).toEqual([3,2,4,1])
  }
  expect((await requestPage(api, 'kind=all')).items[0].id).not.toBe(1)
  expect((await requestPage(api, 'kind=all&sort=default')).total).toBe(4)
  expect((await requestPage(api, 'kind=all&sort=rating')).items[0].id).toBe(1)
  expect((await requestPage(api, 'kind=all&sort=oldest')).items[0].id).toBe(1)
})

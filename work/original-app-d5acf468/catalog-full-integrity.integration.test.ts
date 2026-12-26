// @vitest-environment node
import { afterEach, expect, it, vi } from 'vitest'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { loadCatalogData } from './catalog-data'
import { createCatalogApi } from './catalog-api'
import { publicMovieVisible } from './app/cmps/views/film/view/catalog-era'
import { readSeasonCounts } from './app/cmps/views/film/view/episode-provider'
import { readFileSync } from 'node:fs'

afterEach(() => vi.unstubAllGlobals())

// Exhaustive identity/pagination check against the assembled metadata, without
// contacting media providers, enriching records, or writing to a user library.
it('preserves every discoverable card identity across all category pages and basic item routes', async () => {
  vi.stubGlobal('fetch', vi.fn(() => { throw new Error('No external requests in catalog audit') }))
  const root = new URL('../', import.meta.url)
  const { localCatalog, collectionByFilm, hiveOnly } = loadCatalogData(root)
  const active = localCatalog.filter(f => !f.catalog_duplicate_of && publicMovieVisible(f))
  const byId = new Map(localCatalog.map(f => [f.id, f]))
  expect(byId.size).toBe(localCatalog.length)
  const assertUnique = (values: string[]) => expect(new Set(values).size).toBe(values.length)
  assertUnique(active.flatMap(f => /^tt\d+$/.test(String(f.imdb_id)) ? [String(f.imdb_id)] : []))
  assertUnique(active.flatMap(f => Number(f.tmdb_id) > 0 ? [`${f.tmdb_type}:${f.tmdb_id}`] : []))
  assertUnique(active.flatMap(f => Number(f.tvmaze_id) > 0 ? [String(f.tvmaze_id)] : []))
  const reference = JSON.parse(readFileSync(new URL('catalog-data/reference-metadata.json', root), 'utf8')) as { id: number; imdb_id: string }[]
  const referenceById = new Map(reference.map(row => [Number(row.id), row]))
  for (const film of localCatalog) {
    if (film.catalog_duplicate_of) {
      const target = byId.get(Number(film.catalog_duplicate_of))
      expect(target && !target.catalog_duplicate_of && target.id !== film.id, String(film.id)).toBeTruthy()
    }
  }
  for (const film of active) {
    expect(Number(film.release_year) > 0, String(film.id)).toBe(true)
    if (film.tmdb_seasons) expect(readSeasonCounts(film.tmdb_seasons).length, String(film.id)).toBeGreaterThan(0)
    const known = film.tmdb_type === 'movie' && referenceById.get(Number(film.tmdb_id))
    if (known && known.imdb_id && film.imdb_id) expect(film.imdb_id, String(film.id)).toBe(known.imdb_id)
  }
  const api = createCatalogApi(localCatalog, collectionByFilm, hiveOnly)
  function get(url: string): Promise<any> {
    return new Promise((resolve, reject) => {
      const response = { destroyed: false, writeHead(status: number) { if (status !== 200) reject(new Error(`${status} ${url}`)) }, end(body: string) { resolve(JSON.parse(body)) } } as unknown as ServerResponse
      api({ method: 'GET', url } as IncomingMessage, response, () => reject(new Error(`Unknown route ${url}`)))
    })
  }
  const listed = new Set<number>()
  for (const kind of ['movie','tv','cartoon','anime']) {
    const expected = active.filter(f => f.kind === kind).map(f => f.id)
    const seen = new Set<number>()
    const first = await get(`/api/catalog?kind=${kind}&adult=1&sort=oldest&page=1`)
    expect(first.total, kind).toBe(expected.length)
    for (let page = 1; page <= Math.ceil(first.total / 48); page++) {
      const result = page === 1 ? first : await get(`/api/catalog?kind=${kind}&adult=1&sort=oldest&page=${page}`)
      for (const item of result.items) {
        expect(seen.has(item.id), String(item.id)).toBe(false)
        seen.add(item.id); listed.add(item.id)
        const row = byId.get(item.id)!
        expect(item.title, String(item.id)).toBe(row.title)
        expect(item.kind, String(item.id)).toBe(row.kind)
        expect(item.release_year, String(item.id)).toBe(row.release_year)
      }
    }
    expect([...seen].sort((a,b)=>a-b)).toEqual(expected.sort((a,b)=>a-b))
  }
  expect(listed.size).toBe(active.length)
  for (const film of active) {
    const card = await get(`/api/catalog/item?basic=1&id=${film.id}`)
    expect(card.film?.id, String(film.id)).toBe(film.id)
    expect(card.film?.title, String(film.id)).toBe(film.title)
    expect(card.film?.imdb_id, String(film.id)).toBe(film.imdb_id)
    expect(card.film?.tmdb_type, String(film.id)).toBe(film.tmdb_type)
  }
}, 120_000)

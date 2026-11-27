import { afterEach, expect, it, vi } from 'vitest'
import { loadCatalogPage } from './local-catalog'
import { legacyArchivedMovieIds, ERA_POLICY } from './catalog-era'
afterEach(() => vi.unstubAllGlobals())
it('uses complete filtered pages from legacy VPS and restores GET when server policy is available', async () => {
  const filters = { query: '', kind: 'movie', genre: '', actor: '', director: '', pageNumber: 1 }
  const archived = { id: 5698, title: 'Old film', kind: 'movie', release_year: 1903 }
  const kept = { id: 775, title: 'Classic', kind: 'movie', release_year: 1902 }
  let updated = false
  const mock = vi.fn(async (_url: string, options?: RequestInit) => {
    const excluded: number[] = options?.body ? JSON.parse(String(options.body)) : []
    const items = [archived, kept].filter(item => !excluded.includes(item.id) && (!updated || item.id !== archived.id))
    return new Response(JSON.stringify({ items, total: items.length, allTotal: updated ? 1 : 50, page: 1, genres: [], ...(updated && { eraPolicy: ERA_POLICY }) }))
  })
  vi.stubGlobal('fetch', mock)
  expect((await loadCatalogPage(filters)).items).toEqual([kept])
  expect(mock).toHaveBeenCalledTimes(2)
  expect(JSON.parse(String(mock.mock.calls[1][1]?.body))).toEqual(legacyArchivedMovieIds)
  updated = true
  await loadCatalogPage(filters)
  await loadCatalogPage(filters)
  expect(mock.mock.calls.at(-1)?.[1]?.method).toBeUndefined()
})

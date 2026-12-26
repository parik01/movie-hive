// @vitest-environment node
import { expect, it } from 'vitest'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { loadCatalogData } from './catalog-data'
import { createCatalogApi } from './catalog-api'
import { indexedFilmIds, loadFranchiseRegistry, knownFilmSeriesFor } from './app/cmps/views/film/view/franchise-order'
import { publicMovieVisible } from './app/cmps/views/film/view/catalog-era'

const ids = [359246, 532973, 614722, 1035982, 1202306]
const imdbIds = ['tt4267026', 'tt8707374', 'tt10675136', 'tt22796890', 'tt32916228']
const years = [2015, 2018, 2019, 2023, 2025]

function request(api: ReturnType<typeof createCatalogApi>, url: string): Promise<any> {
  return new Promise((resolve, reject) => {
    const response = {
      destroyed: false,
      writeHead(status: number) { expect(status).toBe(200) },
      end(body: string) { resolve(JSON.parse(body)) },
    } as unknown as ServerResponse
    api({ method: 'GET', url } as IncomingMessage, response, () => reject(new Error('Catalog route not handled')))
  })
}

it('links the five released Hell House movies in the assembled catalog without duplicates', async () => {
  const { localCatalog, collectionByFilm } = loadCatalogData(new URL('../', import.meta.url))
  const api = createCatalogApi(localCatalog, collectionByFilm)
  for (const [index, id] of ids.entries()) {
    const matches = localCatalog.filter(row => row.tmdb_type === 'movie' && !row.catalog_duplicate_of &&
      (row.id === id || Number(row.tmdb_id) === id || row.imdb_id === imdbIds[index]))
    expect(matches, String(id)).toHaveLength(1)
    const film = matches[0]
    expect(film).toMatchObject({ id, tmdb_id: id, imdb_id: imdbIds[index], release_year: years[index], kind: 'movie' })
    expect(publicMovieVisible(film), String(id)).toBe(true)
    expect(film.poster_path).toMatch(/^\/[\w.-]+\.jpg$/)
    expect(await indexedFilmIds(id)).toEqual(ids)
    expect(knownFilmSeriesFor(id)?.title).toBe('Дом ада')
    const card = await request(api, '/api/catalog/item?basic=1&id=' + id)
    expect(card.film.id).toBe(id)
    expect(card.collectionName).toBe('Дом ада')
    expect(card.related.map((row: { id: number }) => row.id)).toEqual(ids.filter(other => other !== id))
  }
  const lookup = await request(api, '/api/catalog/lookup?ids=' + ids.join(','))
  expect(lookup.map((row: { id: number }) => row.id)).toEqual(ids)
  const series = await request(api, '/api/catalog/series?ids=' + ids.join(','))
  expect(series).toHaveLength(1)
  expect(series[0].members.map((row: { id: number }) => row.id)).toEqual(ids)
  for (const query of ['Дом ада', 'Hell House LLC', 'Дом ада отель аббадон']) {
    const page = await request(api, '/api/catalog?kind=movie&q=' + encodeURIComponent(query))
    expect(page.items.map((row: { id: number }) => row.id)).toEqual(expect.arrayContaining(ids))
  }
  const registry = await loadFranchiseRegistry()
  expect(registry.filter(group => group.ids.some(id => ids.includes(id)))).toEqual([expect.objectContaining({ ids, title: 'Дом ада' })])
})

// @vitest-environment node
import { expect, it } from 'vitest'
import { catalogThemes } from './app/cmps/views/film/view/catalog-themes'
import { loadCatalogData } from './catalog-data'

it('lists only titles that the catalog has, each once per shelf', () => {
  const data = loadCatalogData(new URL('../', import.meta.url))
  const known = new Map(data.localCatalog.map(film => [film.id, film]))
  for (const theme of Object.values(catalogThemes)) {
    expect(new Set(theme.ids).size).toBe(theme.ids.length)
    for (const id of theme.ids) expect(known.get(id) && !known.get(id)?.catalog_duplicate_of, `${theme.title}: ${id}`).toBe(true)
  }
}, 60_000)

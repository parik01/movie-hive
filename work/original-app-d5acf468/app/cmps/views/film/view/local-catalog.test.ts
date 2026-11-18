import { expect, it } from 'vitest'
import { similarFilm, type CatalogFilm } from './local-catalog'

const catalog = [
  { id: 1, title: 'Current', genres: 'Drama', cast: 'Actor One' },
  { id: 2, title: 'Shared actor', genres: 'Comedy', cast: 'Actor One' },
  { id: 3, title: 'Shared genre', genres: 'Drama', cast: 'Actor Three' },
  { id: 4, title: 'Unrelated', genres: 'Horror', cast: 'Actor Four' },
] as CatalogFilm[]
it('picks a related film, excluding the source and previously shown films', () => {
  const film = { tmdbId: 1, genres: ['Drama'] }
  expect(similarFilm(film, catalog, new Set(), () => 0)?.id).toBe(2)
  expect(similarFilm(film, catalog, new Set([2]), () => 0)?.id).toBe(3)
  expect(similarFilm(film, catalog, new Set([2, 3]), () => 0)).toBeUndefined()
})

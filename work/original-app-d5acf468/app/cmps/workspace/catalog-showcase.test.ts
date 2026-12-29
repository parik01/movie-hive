import { expect, it } from 'vitest'
import type { FilmEntry } from '@/store/library'
import { likedTitle } from './catalog-showcase'

const entry = (id: number, patch: Partial<FilmEntry>, kind = 'movie') => ({ ...patch, details: { id, title: 'Фильм ' + id, kind, genres: 'Drama', cast: '' } }) as unknown as FilmEntry
it('picks a liked title of the open category and changes it daily', () => {
  const films = { 1: entry(1, { rating: 5, watchedAt: 3 }), 2: entry(2, { favorite: true, watchedAt: 2 }), 3: entry(3, { rating: 2, favorite: true }), 4: entry(4, { rating: 5 }, 'tv'), 5: entry(5, { watched: true }) }
  expect([0, 1, 2].map(day => likedTitle(films, 'movie', day)?.tmdbId)).toEqual([1, 2, 1])
  expect(likedTitle(films, 'anime', 0)).toBeUndefined()
})

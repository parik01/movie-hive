import { expect, it } from 'vitest'
import { pickTonight } from './catalog-api'
import type { CatalogFilm } from './app/cmps/views/film/view/local-catalog'

const film = (id: number, patch: object = {}) => ({ id, title: 'Фильм ' + id, kind: 'movie', cast: '', genres: 'Comedy', vote_average: 7.5, vote_count: 900, runtime: 90, release_year: 2015, release_date: '2015-01-01', ...patch }) as CatalogFilm
const catalog = [film(1), film(2), film(3), film(4), film(5, { runtime: 150 }), film(6, { genres: 'Horror' }), film(7, { vote_average: 4 }), film(8, { kind: 'tv' }), film(9, { runtime: undefined }), film(10, { release_date: '2999-01-01' }), film(11, { adult: '1' })]
const choice = { kind: 'movie', minutes: 95, mood: 'funny', seed: 5, excluded: new Set<number>([1]) }

it('respects time, mood, rating, release date and watched titles', () => {
  expect(pickTonight(catalog, choice).map(item => item.id).sort()).toEqual([2, 3, 4])
})
it('repeats a selection for the same seed', () => {
  const options = { ...choice, excluded: new Set<number>() }
  expect(pickTonight(catalog, options, 2)).toEqual(pickTonight(catalog, options, 2))
})
it('uses a personal list without the rating threshold', () => {
  expect(pickTonight(catalog, { ...choice, minutes: 0, mood: '', only: new Set([7, 8]) }).map(item => item.id).sort()).toEqual([7, 8])
})

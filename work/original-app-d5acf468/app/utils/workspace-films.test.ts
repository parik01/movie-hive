import { expect, it } from 'vitest'
import type { CatalogFilm } from '@/cmps/views/film/view/local-catalog'
import { Film } from '@/vf/utils/films'
import { snapshotFilm } from './film-presentation'
import { filterCatalog, savedFilms } from './workspace-films'
import { pageFromHash } from '@/store/workspace'

const catalog = [
  { id: 1, title: 'Начало', original_title: 'Inception', kind: 'movie', genres: 'Science Fiction, Action', cast: 'Leonardo DiCaprio', release_year: 2010 },
  { id: -42, title: 'Во все тяжкие', kind: 'tv', genres: 'Drama, Crime', cast: 'Bryan Cranston' },
  { id: -45, title: 'Атака титанов', kind: 'anime', genres: 'Action', cast: '' },
] as CatalogFilm[]

it('combines title/actor search with media and genre filters', () => {
  expect(filterCatalog(catalog, 'inception', 'movie', 'Action').map(item => item.id)).toEqual([1])
  expect(filterCatalog(catalog, 'LEONARDO', 'all', '').map(item => item.id)).toEqual([1])
  expect(filterCatalog(catalog, '', 'anime', 'Action').map(item => item.id)).toEqual([-45])
  expect(filterCatalog(catalog, 'Начало', 'tv', '')).toEqual([])
})
it('keeps saved titles outside the catalog and collection-only films, but excludes unmarked metadata', () => {
  const outside = new Film({ id: 999, title: 'Другой фильм', release_year: 2024, genres: 'Drama', poster_path: '/poster.jpg', vote_average: 8 })
  const films = savedFilms(catalog, {
    '999': { favorite: true, details: snapshotFilm(outside) },
    '-45': { details: catalog[2] },
  }, [{ id: 'one', name: 'Вечер', films: [-42] }])
  expect(films.map(item => item.id)).toEqual([999, -42])
  expect(films[0].title).toBe('Другой фильм')
  expect(films[0].poster_path).toBe('/poster.jpg')
  expect(films[1].title).toBe('Во все тяжкие')
})
it('accepts only known navigation destinations', () => {
  expect(pageFromHash('#profile')).toBe('profile')
  expect(pageFromHash('#/friends')).toBe('friends')
  expect(pageFromHash('#missing')).toBe('hive')
})

it('matches complete actor names across movie and television records with punctuation and accents normalized',()=>{
 const rows=[{...catalog[0],cast:'Taron Egerton|Someone Else'},{...catalog[1],cast:'Taron Egerton'},{...catalog[2],cast:'Taron Egerton Jr.'}]
 expect(filterCatalog(rows,'','all','','TARON  EGERTON').map(f=>f.id)).toEqual([1,-42])
})

it('unifies translated and original actor names without matching partial names',()=>{
 const rows=[{...catalog[0],cast:'Oscar Isaac'},{...catalog[1],cast:'Оскар Айзек'},{...catalog[2],cast:'Oscar Isaac Jr.'}]
 expect(filterCatalog(rows,'','all','','Оскар Айзек').map(f=>f.id)).toEqual([1,-42])
 expect(filterCatalog(rows,'','all','','Oscar Isaac').map(f=>f.id)).toEqual([1,-42])
})

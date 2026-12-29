import { expect, it } from 'vitest'
import type { CatalogFilm } from './app/cmps/views/film/view/local-catalog'
import { createFuzzySearch, soundOf, soundSimilarity, typoDistance } from './catalog-fuzzy'

const film = (id: number, title: string, original: string, director: string, cast: string) =>
  ({ id, title, original_title: original, director, cast, kind: 'movie', vote_count: 5000 }) as CatalogFilm
const correct = createFuzzySearch([
  film(1, 'Начало', 'Inception', 'Christopher Nolan', 'Leonardo DiCaprio'),
  film(2, 'Матрица', 'The Matrix', 'Lana Wachowski', 'Keanu Reeves|Hugo Weaving'),
  film(3, 'Гарри Поттер и философский камень', 'Harry Potter', 'Chris Columbus', 'Daniel Radcliffe'),
  film(4, 'Железный человек', 'Iron Man', 'Jon Favreau', 'Robert Downey Jr.'),
])

it('finds foreign names written in Russian', () => {
  expect(correct('Кристофер Нолан')).toEqual({ query: 'Christopher Nolan', kind: 'person' })
  expect(correct('Нолан')?.query).toBe('Nolan')
  expect(correct('Киану Ривз')?.query).toBe('Keanu Reeves')
  expect(correct('Роберт Дауни')?.query).toBe('Robert Downey Jr.')
})
it('repairs typing mistakes in titles', () => {
  expect(correct('гарри потер')).toEqual({ query: 'гарри поттер', kind: 'title' })
  expect(correct('матрца')?.query).toBe('матрица')
})
it('stays silent when nothing is close enough', () => {
  expect(correct('ывапролд')).toBeUndefined()
  expect(correct('фильм про космос')).toBeUndefined()
  expect(correct('')).toBeUndefined()
})
it('compares sounds and letters', () => {
  expect(soundSimilarity(soundOf('Филипп'), soundOf('Philip'))).toBe(1)
  expect(typoDistance('матирца', 'матрица', 2)).toBe(1)
  expect(typoDistance('кот', 'собака', 1)).toBe(2)
})

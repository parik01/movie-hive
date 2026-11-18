import { beforeEach, expect, it, vi } from 'vitest'
import { LIBRARY_KEY, readLibrary, useLibrary } from './library'

beforeEach(() => {
  localStorage.removeItem(LIBRARY_KEY)
  useLibrary.setState({ films: {}, collections: [], error: '' })
})

it('persists independent flags, half-star rating and a review across a reload', () => {
  useLibrary.getState().updateFilm(27205, { watchlist: true })
  useLibrary.getState().updateFilm(27205, { favorite: true, rating: 4.5, review: 'Хочется пересмотреть.' })
  const restored = readLibrary(localStorage)
  expect(restored.films['27205']).toEqual({ watchlist: true, favorite: true, rating: 4.5, review: 'Хочется пересмотреть.' })
  expect(restored.films['27205'].watched).toBeUndefined()
  useLibrary.getState().updateFilm(27205, { watched: true })
  useLibrary.getState().updateFilm(27205, { favorite: false })
  expect(readLibrary(localStorage).films['27205']).toMatchObject({ watched: true, favorite: false, watchlist: true, rating: 4.5 })
})

it('creates a collection with the film and avoids duplicates when adding again', () => {
  const id = useLibrary.getState().createCollection(' На вечер ', 27205)!
  expect(readLibrary(localStorage).collections[0]).toEqual({ id, name: 'На вечер', films: [27205] })
  useLibrary.getState().createCollection('на вечер', 27205)
  expect(useLibrary.getState().collections).toHaveLength(1)
  expect(useLibrary.getState().collections[0].films).toEqual([27205])
  useLibrary.getState().toggleCollection(id, 155)
  useLibrary.getState().toggleCollection(id, 27205)
  expect(readLibrary(localStorage).collections[0].films).toEqual([155])
})

it('reports a failed write without pretending the rating was saved', () => {
  const write = vi.spyOn(localStorage, 'setItem').mockImplementationOnce(() => { throw new Error('Quota') })
  useLibrary.getState().updateFilm(155, { rating: 5 })
  expect(useLibrary.getState().films['155']).toBeUndefined()
  expect(useLibrary.getState().error).toContain('Не удалось сохранить')
  write.mockRestore()
})

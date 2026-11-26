import { beforeEach, expect, it, vi } from 'vitest'
import { LIBRARY_KEY, readLibrary, selectShowcaseTicket, useLibrary } from './library'

beforeEach(() => {
  localStorage.removeItem(LIBRARY_KEY)
  useLibrary.setState({ films: {}, collections: [], firstTicketOpened: undefined, earnedTickets: [], featuredTicket: null, error: '' })
})

it('keeps a claimed ticket on the showcase and persists manual selection', () => {
  const { openFirstTicket, setFeaturedTicket, updateFilm } = useLibrary.getState()
  expect(setFeaturedTicket('first-session')).toBe(false)
  expect(selectShowcaseTicket(readLibrary(localStorage))).toBeUndefined()

  updateFilm(27205, { watched: true })
  expect(openFirstTicket()).toBe(true)
  expect(selectShowcaseTicket(readLibrary(localStorage))).toBe('first-session')
  expect(setFeaturedTicket('first-session')).toBe(true)
  updateFilm(27205, { rating: 5 })
  expect(readLibrary(localStorage).featuredTicket).toBe('first-session')

  expect(setFeaturedTicket(null)).toBe(true)
  expect(readLibrary(localStorage).featuredTicket).toBeNull()
  expect(selectShowcaseTicket(readLibrary(localStorage))).toBe('first-session')
})

it('restores the first ticket earned before the showcase existed', () => {
  localStorage.setItem(LIBRARY_KEY, JSON.stringify({ version: 1, films: {}, collections: [], firstTicketOpened: true }))
  expect(selectShowcaseTicket(readLibrary(localStorage))).toBe('first-session')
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


it('persists per-title playback preferences independently of rating and progress', () => {
  useLibrary.getState().updateFilm(155, { playbackPreference: { provider: 'auto', quality: '1080', audio: { label: 'Дубляж', language: 'ru' } } })
  useLibrary.getState().updateFilm(155, { rating: 4 })
  expect(readLibrary(localStorage).films['155']).toMatchObject({ rating: 4, playbackPreference: { provider: 'auto', quality: '1080', audio: { label: 'Дубляж', language: 'ru' } } })
})

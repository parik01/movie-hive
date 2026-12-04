import { beforeEach, expect, it, vi } from 'vitest'
import { LIBRARY_KEY, completeHistoricalMovies, emptyLibrary, movieReachedCredits, episodeReachedCredits, seriesCompletion, readLibrary, resumablePlayback, selectShowcaseTicket, useLibrary } from './library'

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

it('does not turn a manual watched flag into real calendar activity', () => {
  useLibrary.getState().updateFilm(155, { watched: true, rating: 5 })
  expect(readLibrary(localStorage).films['155'].watchDays).toBeUndefined()
  useLibrary.getState().recordWatchDay(155, 'movie', '2026-11-27', { id: 155, title: 'Film' })
  expect(readLibrary(localStorage).films['155'].watchDays).toEqual({ '2026-11-27': { movie: true } })
})
it('unlocks a franchise achievement only when every confirmed part is watched', () => {
  useLibrary.getState().updateFilm(19995, { watched: true })
  useLibrary.getState().updateFilm(83533, { watched: true })
  expect(useLibrary.getState().claimFranchise('franchise:19995', 'Аватар', [19995, 76600, 83533])).toBe(false)
  useLibrary.getState().updateFilm(76600, { watched: true })
  expect(useLibrary.getState().claimFranchise('franchise:19995', 'Аватар', [19995, 76600, 83533])).toBe(true)
  expect(readLibrary(localStorage).films['19995'].franchiseAwards?.['franchise:19995']).toMatchObject({ title: 'Аватар', total: 3 })
  useLibrary.getState().updateFilm(76600, { watched: false })
  expect(readLibrary(localStorage).films['19995'].franchiseAwards?.['franchise:19995']).toBeDefined()
})

it('marks movies at the end credits but not during the main story', () => {
  expect(movieReachedCredits(9750, 10080)).toBe(true)
  expect(movieReachedCredits(9500, 10000)).toBe(false)
  expect(movieReachedCredits(5700, 6000)).toBe(true)
  expect(movieReachedCredits(5400, 6000)).toBe(false)
  expect(movieReachedCredits(5300, 6000, { start: 5300, end: 6000 })).toBe(true)
  expect(movieReachedCredits(5299, 6000, { start: 5300, end: 6000 })).toBe(false)
  expect(movieReachedCredits(0, Infinity)).toBe(false)
})

it('repairs watched-to-credits movie history without touching episodes or manual unwatched flags', () => {
  const progress = { time: 9750, duration: 10080, completed: false, updatedAt: 1234 }
  const film = { playback: { movie: progress }, watchDays: { '2026-12-01': { movie: true as const } }, rating: 4 }
  const data = { ...emptyLibrary(), films: {
    '1': film,
    '2': { ...film, watched: false },
    '3': { playback: { '1:1': progress } },
    '4': { playback: { movie: progress } },
  } }
  const result = completeHistoricalMovies(data)
  expect(result.films['1']).toMatchObject({ watched: true, watchedAt: 1234, rating: 4, playback: { movie: { time: 0, completed: true } } })
  expect(resumablePlayback(result.films['1'])).toBeUndefined()
  expect(result.films['2']).toEqual(data.films['2'])
  expect(result.films['3']).toEqual(data.films['3'])
  expect(result.films['4']).toEqual(data.films['4'])
  expect(completeHistoricalMovies(result)).toBe(result)
})

it('completes episodes at credits without prematurely completing short episodes', () => {
  expect(episodeReachedCredits(1140,1200)).toBe(true)
  expect(episodeReachedCredits(1139,1200)).toBe(false)
  expect(episodeReachedCredits(1050,1200,{start:1050,end:1200})).toBe(true)
  expect(episodeReachedCredits(0,0)).toBe(false)
})
it('marks the entire series only after all regular episodes across seasons, not just the finale', () => {
  const episodes=[{season:0,episode:1},{season:1,episode:1},{season:1,episode:2},{season:2,episode:1}]
  const details={id:42,title:'Series'}
  const store=useLibrary.getState()
  const finish=(target:{season:number;episode:number},list=episodes)=>{
    const completion=seriesCompletion(useLibrary.getState().films[42],target,list,'[[1,2],[2,1]]')
    store.recordPlayback(42,target.season+':'+target.episode,{time:0,duration:1200,completed:true,...completion},details)
  }
  finish(episodes[3])
  expect(useLibrary.getState().films[42].watched).toBeUndefined()
  expect(resumablePlayback(useLibrary.getState().films[42])?.[1].nextEpisode).toEqual(episodes[1])
  finish(episodes[1])
  expect(useLibrary.getState().films[42].watched).toBeUndefined()
  finish(episodes[2])
  expect(readLibrary(localStorage).films[42].watched).toBe(true)
  expect(resumablePlayback(useLibrary.getState().films[42])).toBeUndefined()
  expect(seriesCompletion(undefined,episodes[3],[episodes[3]],'[[1,2],[2,1]]').seriesEnded).toBe(false)
})

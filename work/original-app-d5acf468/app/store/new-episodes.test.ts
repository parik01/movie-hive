import { expect, it } from 'vitest'
import type { FilmEntry } from './library'
import { episodeNews, followedSeries } from './new-episodes'

const now = new Date(2026, 11, 29, 12).getTime()
const details = { id: -1, title: 'Сериал', kind: 'tv', tmdb_type: 'tv' } as unknown as FilmEntry['details']
const episodes = [
  { season: 1, episode: 1, airdate: '2026-12-01' }, { season: 1, episode: 2, airdate: '2026-12-08' },
  { season: 1, episode: 3, airdate: '2026-12-29' }, { season: 1, episode: 4, airdate: '2027-01-05' }, { season: 0, episode: 1, airdate: '2026-12-20' },
]
it('lists aired episodes after the saved mark and the next date', () => {
  const news = episodeNews({ details, progress: { season: 1, episode: 1 } }, episodes, now)
  expect(news.fresh.map(item => item.episode)).toEqual([2, 3])
  expect(news.next?.airdate).toBe('2027-01-05')
})
it('announces only episodes aired after a finished series was marked', () => {
  const watchedAt = new Date(2026, 11, 10).getTime()
  expect(episodeNews({ details, watched: true, watchedAt }, episodes, now).fresh.map(item => item.episode)).toEqual([3])
  expect(episodeNews({ details, watched: true, watchedAt: now }, episodes, now).fresh).toEqual([])
})
it('follows started series but not plans or films', () => {
  const films = {
    '-1': { details, progress: { season: 1, episode: 1 } }, '-2': { details, watchlist: true },
    '3': { details: { id: 3, title: 'Фильм', kind: 'movie', tmdb_type: 'movie' }, watched: true },
  } as unknown as Record<string, FilmEntry>
  expect(followedSeries(films).map(([id]) => id)).toEqual(['-1'])
})

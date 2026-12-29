import { create } from 'zustand'
import { Film } from '@/vf/utils/films'
import type { CatalogEpisode } from '@/cmps/views/film/view/episode-provider'
import { isEpisodeComplete, latestPlayback, type FilmEntry } from './library'

export interface EpisodeNews {
  id: number
  title: string
  details: NonNullable<FilmEntry['details']>
  /** Aired and not watched yet, oldest first. */
  fresh: { season: number; episode: number; airdate: string }[]
  next?: { season: number; episode: number; airdate: string }
}
type DatedEpisode = { season: number; episode: number; airdate: string }
type Cache = Record<string, { at: number; episodes: DatedEpisode[] }>

const CACHE_KEY = 'movie-hive-episode-dates-v1'
const SEEN_KEY = 'movie-hive-episodes-seen-v1'
const CACHE_TTL = 12 * 3_600_000
const SERIES_LIMIT = 16
const RECENT_DAYS = 60
const DAY = 86_400_000
export const localDay = (time: number) => {
  const date = new Date(time)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}
const activity = (entry: FilmEntry) => Math.max(entry.watchedAt ?? 0, entry.progressUpdatedAt ?? 0, entry.resumeEpisode?.updatedAt ?? 0, latestPlayback(entry)?.[1].updatedAt ?? 0)

/** Series the person has started or finished, most recently active first. */
export function followedSeries(films: Record<string, FilmEntry>) {
  return Object.entries(films).filter(([, entry]) => entry.details && new Film(entry.details).mediaType === 'tv' &&
    (entry.watched || entry.progress || entry.resumeEpisode || Object.keys(entry.playback ?? {}).length > 0))
    .sort(([, a], [, b]) => activity(b) - activity(a)).slice(0, SERIES_LIMIT)
}

export function episodeNews(entry: FilmEntry, episodes: readonly DatedEpisode[], now = Date.now()): Pick<EpisodeNews, 'fresh' | 'next'> {
  const today = localDay(now)
  const oldest = localDay(now - RECENT_DAYS * DAY)
  // A finished series counts as finished only up to the day it was marked.
  const finished = entry.watched ? localDay(entry.watchedAt ?? now) : undefined
  const partial = finished ? { ...entry, watched: false } : entry
  const regular = episodes.filter(item => item.season > 0 && item.episode > 0)
    .sort((a, b) => a.season - b.season || a.episode - b.episode)
  return {
    fresh: regular.filter(item => item.airdate >= oldest && item.airdate <= today && (!finished || item.airdate > finished) && !isEpisodeComplete(partial, item)),
    next: regular.find(item => item.airdate > today && item.airdate <= localDay(now + RECENT_DAYS * DAY)),
  }
}

function read<T>(key: string, fallback: T): T {
  try { return JSON.parse(localStorage.getItem(key) ?? '') as T } catch { return fallback }
}
function write(key: string, value: unknown) {
  try { localStorage.setItem(key, JSON.stringify(value)) } catch { /* Only a cache. */ }
}
const newsKey = (item: EpisodeNews) => item.fresh.length ? `${item.id}:${item.fresh.at(-1)!.season}:${item.fresh.at(-1)!.episode}` : ''

interface EpisodeNewsState {
  items: EpisodeNews[]
  unseen: number
  refresh: (films: Record<string, FilmEntry>, signal: AbortSignal) => Promise<void>
  markSeen: () => void
}
export const useEpisodeNews = create<EpisodeNewsState>((set, get) => ({
  items: [], unseen: 0,
  async refresh(films, signal) {
    const { loadCatalogEpisodes } = await import('@/cmps/views/film/view/local-catalog')
    const cache = read<Cache>(CACHE_KEY, {})
    const next: Cache = {}
    const series = followedSeries(films)
    const queue = [...series]
    const since = localDay(Date.now() - RECENT_DAYS * DAY)
    const worker = async () => {
      for (let item = queue.shift(); item && !signal.aborted; item = queue.shift()) {
        const [id, entry] = item
        const cached = cache[id]
        if (cached && Date.now() - cached.at < CACHE_TTL) { next[id] = cached; continue }
        const film = new Film(entry.details!)
        try {
          const episodes = await loadCatalogEpisodes(film.tmdbId, film.imdbId, AbortSignal.any([signal, AbortSignal.timeout(12_000)]),
            { seasonCounts: film.seasonCounts, tvmazeId: film.providerTvmazeId })
          next[id] = { at: Date.now(), episodes: episodes.filter((value): value is CatalogEpisode & DatedEpisode => !!value.airdate && value.airdate >= since)
            .map(({ season, episode, airdate }) => ({ season, episode, airdate })) }
        } catch { if (cached) next[id] = cached }
      }
    }
    await Promise.all([worker(), worker(), worker()])
    if (signal.aborted) return
    write(CACHE_KEY, next)
    const items = series.flatMap(([id, entry]) => {
      const news = episodeNews(entry, next[id]?.episodes ?? [])
      return news.fresh.length || news.next ? [{ id: Number(id), title: String(entry.details!.title), details: entry.details!, ...news }] : []
    }).sort((a, b) => Number(b.fresh.length > 0) - Number(a.fresh.length > 0) || (a.next?.airdate ?? '9').localeCompare(b.next?.airdate ?? '9'))
    const seen = new Set(read<string[]>(SEEN_KEY, []))
    set({ items, unseen: items.filter(item => item.fresh.length && !seen.has(newsKey(item))).length })
  },
  markSeen() {
    if (!get().unseen) return
    write(SEEN_KEY, get().items.map(newsKey).filter(Boolean))
    set({ unseen: 0 })
  },
}))

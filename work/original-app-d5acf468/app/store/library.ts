import { create } from 'zustand'
import { mergeWatchDays, mergeWatchSessions, type WatchDays, type WatchSessions } from './watch-history'
import type { FilmData } from '@/vf/utils/films'
import type { GameResult } from '../../choice-games'
import { achievementProgress, achievementTickets, ticketIds, type AchievementTicketId } from './achievement-tickets'
export type { AchievementTicketId } from './achievement-tickets'

export const LIBRARY_KEY = 'movie-hive-library-v1'
export interface EpisodeProgress { season: number; episode: number }
export interface EpisodeResumeMark extends EpisodeProgress { updatedAt: number }
export interface PlaybackProgress {
  time: number
  duration: number
  completed: boolean
  updatedAt: number
  nextEpisode?: EpisodeProgress
  seriesEnded?: boolean
}
export const episodeKey = (season: number, episode: number) => `${season}:${episode}`

// Credits metadata wins when it is plausible. Without it, use a conservative
// fallback: both 95% of the runtime and no more than eight minutes remaining.
export function movieReachedCredits(time: number, duration: number, credits?: { start: number; end: number }) {
  if (!Number.isFinite(time) || !Number.isFinite(duration) || duration <= 0 || time < 0 || time > duration + 1) return false
  if (credits && Number.isFinite(credits.start) && Number.isFinite(credits.end) &&
      credits.start >= duration * .8 && credits.end > credits.start && credits.end <= duration + 1) return time >= credits.start
  return time >= duration * .95 && duration - time <= 480
}

// Repair historical movie positions only when viewing activity was recorded.
// Do not override explicit unwatched flags, invent viewing dates or touch episodes.
export function completeHistoricalMovies(data: LibraryData): LibraryData {
  let films: LibraryData['films'] | undefined
  for (const [id, entry] of Object.entries(data.films)) {
    const movie = entry.playback?.movie
    if (!movie || movie.time <= 0 || entry.watched === false || !movieReachedCredits(movie.time, movie.duration)) continue
    const actualViewing = Object.values(entry.watchDays ?? {}).some(day => day.movie === true) ||
      Object.values(entry.watchSessions ?? {}).some(day => Object.values(day).some(session => session.key === 'movie' && session.seconds >= 30))
    if (!actualViewing && !movie.completed) continue
    films ??= { ...data.films }
    films[id] = { ...entry, watched: true, watchedAt: entry.watchedAt ?? movie.updatedAt,
      playback: { ...entry.playback, movie: { ...movie, time: 0, completed: true } } }
  }
  return films ? { ...data, films } : data
}
export function latestPlayback(entry: FilmEntry | undefined) {
  return Object.entries(entry?.playback ?? {}).sort((a, b) => b[1].updatedAt - a[1].updatedAt)[0]
}
export function resumablePlayback(entry: FilmEntry | undefined) {
  const latest = latestPlayback(entry)
  // A completion in the same clock tick can sort behind an older episode.
  // Do not resurrect any stale resume pointer once the series was completed.
  if (entry?.watched && Object.values(entry.playback ?? {}).some(position => position.completed && position.seriesEnded && position.time === 0)) return undefined
  if (latest && latest[1].completed && latest[1].seriesEnded && latest[1].time === 0) return undefined
  if (latest && (latest[1].time > 0 || latest[1].nextEpisode)) return latest
  return Object.entries(entry?.playback ?? {}).filter(([, position]) => position.time > 0)
    .sort((a, b) => b[1].updatedAt - a[1].updatedAt)[0]
}
// Complete an episode at credits; never require the credits themselves to finish.
// The shorter fallback avoids treating a large part of a short episode as credits.
export function episodeReachedCredits(time: number, duration: number, credits?: { start: number; end: number }) {
  return movieReachedCredits(time, duration, credits) &&
    ((credits && Number.isFinite(credits.start) && Number.isFinite(credits.end) &&
      credits.start >= duration * .8 && credits.end > credits.start && credits.end <= duration + 1) ||
      duration - time <= 180)
}

export function isEpisodeComplete(entry: FilmEntry | undefined, { season, episode }: EpisodeProgress) {
  const marker = entry?.progress
  return !!(entry?.watched || entry?.playback?.[episodeKey(season, episode)]?.completed ||
    (marker && ((season > 0 && marker.season > season) || (marker.season === season && marker.episode >= episode))))
}
// Regular episodes determine the series-wide status; specials are optional.
// Check against the season-count snapshot if available, so a partial provider list
// cannot accidentally complete an entire series.
export function seriesCompletion(entry: FilmEntry | undefined, target: EpisodeProgress, episodes: readonly EpisodeProgress[] | undefined, seasonCounts?: string) {
  const ordered = [...(episodes ?? [])].sort((a,b) => a.season-b.season || a.episode-b.episode)
  const regular = ordered.filter(e => e.season > 0 && e.episode > 0)
  const same = (e: EpisodeProgress) => e.season === target.season && e.episode === target.episode
  const done = (e: EpisodeProgress) => same(e) || isEpisodeComplete(entry,e)
  const index = ordered.findIndex(same)
  if (index < 0) return { seriesEnded: false, nextEpisode: undefined }
  const remaining = regular.filter(e=>!done(e))
  let completeList = regular.length > 0
  if (seasonCounts) {
    try {
      const counts: unknown = JSON.parse(seasonCounts)
      if (!Array.isArray(counts)) completeList = false
      else for (const pair of counts) {
        if (!Array.isArray(pair) || !Number.isSafeInteger(pair[0]) || !Number.isSafeInteger(pair[1]) || pair[1]<0 || pair[1]>10000) { completeList = false; break }
        if (pair[0] <= 0) continue
        const numbers = new Set(regular.filter(e=>e.season===pair[0]).map(e=>e.episode))
        for (let n=1;n<=pair[1];n++) if(!numbers.has(n)) { completeList = false; break }
      }
    } catch { completeList = false }
  }
  const seriesEnded = target.season > 0 && completeList && remaining.length === 0
  const next = seriesEnded ? undefined : remaining.find(e=>e.season>target.season || e.season===target.season && e.episode>target.episode) ?? remaining[0]
  return { seriesEnded, nextEpisode: next && { season: next.season, episode: next.episode } }
}

export interface FilmPlaybackPreference {
  provider?: string
  quality?: string
  audio?: { label: string; language: string }
}
export interface FranchiseAward { title: string; earnedAt: number; total: number }
// Keep previously earned awards when a verified franchise gains another part.
export function findFranchiseAwardInIndex(index: ReadonlyMap<string,FranchiseAward>, key: string, ids: readonly number[], title?: string) {
  const exact=index.get(key)
  if(exact)return {key,award:exact}
  const name=title?.trim().toLocaleLowerCase('ru')
  if(!name)return
  for(const id of ids){
    const storedKey='franchise:'+id,award=index.get(storedKey)
    if(award&&award.title.trim().toLocaleLowerCase('ru')===name)return {key:storedKey,award}
  }
}
export function findFranchiseAward(films: Record<string, FilmEntry>, key: string, ids: readonly number[], title?: string) {
  return findFranchiseAwardInIndex(new Map(Object.values(films).flatMap(entry=>Object.entries(entry.franchiseAwards??{}))),key,ids,title)
}
export interface FilmEntry {
  watched?: boolean
  watchedAt?: number
  favorite?: boolean
  watchlist?: boolean
  rating?: number
  review?: string
  details?: FilmData
  progress?: EpisodeProgress | null
  progressUpdatedAt?: number
  resumeEpisode?: EpisodeResumeMark
  resumeHidden?: boolean
  playback?: Record<string, PlaybackProgress>
  playbackPreference?: FilmPlaybackPreference
  watchDays?: WatchDays
  watchSessions?: WatchSessions
  franchiseAwards?: Record<string, FranchiseAward>
}
export const collectionColors = ['amber', 'plum', 'teal', 'ink'] as const
export interface Collection {
  id: string
  name: string
  films: number[]
  description?: string
  coverId?: number
  color?: typeof collectionColors[number]
}
export interface LibraryData {
  version: 1
  films: Record<string, FilmEntry>
  collections: Collection[]
  firstTicketOpened?: boolean
  earnedTickets: AchievementTicketId[]
  ticketDates?: Partial<Record<AchievementTicketId, number>>
  featuredTicket: AchievementTicketId | null
  togetherResults?: Record<string, GameResult>
  deletedCollections?: string[]
}
interface LibraryState extends LibraryData {
  error: string
  ownerId: string | null
  selectOwner: (id: string | null) => void
  replaceSyncedLibrary: (id: string, content: LibraryData) => boolean
  openFirstTicket: () => boolean
  claimTicket: (ticket: AchievementTicketId) => boolean
  setFeaturedTicket: (ticket: AchievementTicketId | null) => boolean
  recordGame: (result: GameResult, ownerId: string | null) => void
  updateFilm: (id: number, patch: FilmEntry) => void
  claimFranchise: (key: string, title: string, ids: readonly number[]) => boolean
  recordWatchTime: (id: number, day: string, session: string, key: string, seconds: number, nightSeconds: number, details: FilmData) => void
  recordWatchDay: (id: number, key: string, day: string, details: FilmData) => void
  recordPlayback: (id: number, key: string, progress: Omit<PlaybackProgress, 'updatedAt'>, details: FilmData) => void
  createCollection: (name: string, filmId?: number) => string | undefined
  toggleCollection: (collectionId: string, filmId: number) => void
  editCollection: (id: string, fields: Pick<Collection, 'name' | 'description' | 'coverId' | 'color'>) => boolean
  deleteCollection: (id: string) => boolean
  setCollectionFilm: (id: string, filmId: number, included: boolean, details?: FilmData) => boolean
  importBackup: (backup: LibraryData) => boolean
}
export const emptyLibrary = (): LibraryData => ({ version: 1, films: {}, collections: [], earnedTickets: [], featuredTicket: null })
export function readLibrary(storage: Pick<Storage, 'getItem'>, key = LIBRARY_KEY): LibraryData {
  const raw = storage.getItem(key)
  return raw ? completeHistoricalMovies(parseLibrary(JSON.parse(raw))) : emptyLibrary()
}

export function parseLibrary(value: unknown): LibraryData {
  if (!value || typeof value !== 'object') throw new Error('Invalid library')
  const data = value as LibraryData
  if (data.version !== 1 || !data.films || typeof data.films !== 'object' || Array.isArray(data.films) ||
    !Array.isArray(data.collections)) throw new Error('Invalid library')
  const earnedTickets: AchievementTicketId[] = Array.isArray(data.earnedTickets)
    ? [...new Set(data.earnedTickets.filter(ticket => ticketIds.includes(ticket)))]
    : []
  if (data.firstTicketOpened && !earnedTickets.includes('first-session')) earnedTickets.unshift('first-session')
  const featuredTicket = data.featuredTicket && earnedTickets.includes(data.featuredTicket) ? data.featuredTicket : null
  const ticketDates: LibraryData['ticketDates'] = {}
  for (const ticket of earnedTickets) {
    const date = data.ticketDates?.[ticket]
    if (typeof date === 'number' && Number.isFinite(date) && date > 0 && date <= 8.64e15) ticketDates[ticket] = date
  }
  const togetherResults = Object.fromEntries(Object.entries(data.togetherResults ?? {}).flatMap(([id, entry]) =>
    entry && id === entry.id && /^[A-F0-9]{8}:\d{13}:\d+$/.test(id) && Number.isFinite(entry.date) && entry.date > 0 && entry.date <= 8.64e15
      ? [[id, { id, date: entry.date, firstTry: entry.firstTry === true, usedVeto: entry.usedVeto === true, dice: entry.dice === true }]] : []))
  return { version: 1, films: data.films, collections: data.collections, firstTicketOpened: data.firstTicketOpened === true || undefined,
    earnedTickets, featuredTicket, ticketDates, togetherResults,
    deletedCollections: Array.isArray(data.deletedCollections) ? [...new Set(data.deletedCollections.filter(id => typeof id === 'string'))] : [] }
}

export function snapshotLibrary({ films, collections, firstTicketOpened, earnedTickets, featuredTicket, ticketDates, togetherResults, deletedCollections }: LibraryData): LibraryData {
  return { version: 1, films, collections, firstTicketOpened, earnedTickets, featuredTicket, ticketDates, togetherResults, deletedCollections }
}

export function selectShowcaseTicket({ earnedTickets, featuredTicket }: LibraryData) {
  return featuredTicket ?? earnedTickets[earnedTickets.length - 1]
}

export const useLibrary = create<LibraryState>((set, get) => {
  const storageKey = (ownerId: string | null) => ownerId ? `${LIBRARY_KEY}:${ownerId}` : LIBRARY_KEY
  let initial = emptyLibrary(), error = ''
  try { initial = readLibrary(localStorage) } catch { error = 'Не удалось прочитать сохранённые данные.' }
  const save = (data: LibraryData) => {
    try {
      localStorage.setItem(storageKey(get().ownerId), JSON.stringify(data))
      set({ ticketDates: undefined, togetherResults: undefined, deletedCollections: undefined, ...data, error: '' })
      return true
    } catch {
      set({ error: 'Не удалось сохранить изменения в браузере. Попробуйте ещё раз.' })
      return false
    }
  }
  const data = () => snapshotLibrary(get())
  return {
    ...initial, error, ownerId: null,
    selectOwner(ownerId) {
      if (ownerId === get().ownerId) return
      try {
        set({ ...emptyLibrary(), firstTicketOpened: undefined, ticketDates: undefined, togetherResults: undefined, deletedCollections: undefined, ...readLibrary(localStorage, storageKey(ownerId)), ownerId, error: '' })
      } catch {
        set({ ...emptyLibrary(), firstTicketOpened: undefined, ticketDates: undefined, togetherResults: undefined, deletedCollections: undefined, ownerId, error: 'Не удалось прочитать сохранённые данные.' })
      }
    },
    replaceSyncedLibrary(id, content) {
      return get().ownerId === id && save(content)
    },
    openFirstTicket() {
      return get().claimTicket('first-session')
    },
    claimTicket(ticket) {
      const current = data()
      if (current.earnedTickets.includes(ticket)) return true
      if (achievementProgress(current.films, current.collections, current.togetherResults)[ticket] < achievementTickets[ticket].target) return false
      return save({ ...current, firstTicketOpened: ticket === 'first-session' || current.firstTicketOpened,
        earnedTickets: [...current.earnedTickets, ticket], ticketDates: { ...current.ticketDates, [ticket]: Date.now() } })
    },
    recordGame(result, ownerId) {
      const state = get()
      if (state.ownerId !== ownerId || state.togetherResults?.[result.id]) return
      save({ ...data(), togetherResults: { ...state.togetherResults, [result.id]: result } })
    },
    setFeaturedTicket(ticket) {
      if (ticket && !get().earnedTickets.includes(ticket)) return false
      return save({ ...data(), featuredTicket: ticket })
    },
    updateFilm(id, patch) {
      const next = { ...patch }
      if (next.watched === true && !get().films[id]?.watched) next.watchedAt = Date.now()
      if (next.watched === false) next.watchedAt = undefined
      if (next.progress !== undefined) next.progressUpdatedAt = next.progress ? Date.now() : undefined
      if (next.rating !== undefined) next.rating = Math.max(0, Math.min(5, Math.round(next.rating * 2) / 2))
      save({ ...data(), films: { ...get().films, [id]: { ...get().films[id], ...next } } })
    },
    claimFranchise(key, title, ids) {
      const parts = [...new Set(ids)].filter(id => Number.isSafeInteger(id) && id > 0)
      const films = get().films
      if (parts.length < 2 || !parts.every(id => films[id]?.watched || films[id]?.playback?.movie?.completed)) return false
      if (findFranchiseAward(films,key,parts,title)) return true
      const anchor = Math.min(...parts)
      const entry = films[anchor]
      return save({ ...data(), films: { ...films, [anchor]: { ...entry, franchiseAwards: { ...entry.franchiseAwards, [key]: { title, earnedAt: Date.now(), total: parts.length } } } } })
    },
    recordWatchTime(id, day, session, key, seconds, nightSeconds, details) {
      if (seconds < 1) return
      const existing = get().films[id]
      const old = existing?.watchSessions?.[day]?.[session]
      if (old && old.seconds >= seconds && old.nightSeconds >= nightSeconds) return
      const watchSessions = mergeWatchSessions(existing?.watchSessions, { [day]: { [session]: { key, seconds, nightSeconds } } })
      if (watchSessions[day]?.[session]) get().updateFilm(id, { details, watchSessions })
    },
    recordWatchDay(id, key, day, details) {
      const existing = get().films[id]
      if (existing?.watchDays?.[day]?.[key]) return
      const watchDays = mergeWatchDays(existing?.watchDays, { [day]: { [key]: true } })
      if (watchDays[day]?.[key]) get().updateFilm(id, { details, watchDays })
    },
    recordPlayback(id, key, progress, details) {
      const entry = get().films[id]
      const previous = entry?.playback?.[key]
      const next = { ...previous, ...progress, completed: progress.completed || !!previous?.completed, updatedAt: Date.now() }
      const markWatched = progress.completed && (key === 'movie' || progress.seriesEnded === true)
      if (previous?.time === next.time && previous.duration === next.duration && previous.completed === next.completed &&
          previous.seriesEnded === next.seriesEnded && previous.nextEpisode?.season === next.nextEpisode?.season &&
          previous.nextEpisode?.episode === next.nextEpisode?.episode && (!markWatched || entry?.watched)) return
      get().updateFilm(id, { details, playback: { ...entry?.playback, [key]: next },
        ...(markWatched ? { watched: true } : {}) })
    },
    createCollection(name, filmId) {
      const clean = name.trim().slice(0, 60)
      if (!clean) return
      const existing = get().collections.find(item => item.name.toLocaleLowerCase() === clean.toLocaleLowerCase())
      const id = existing?.id ?? crypto.randomUUID()
      const collections = existing
        ? get().collections.map(item => item.id === id && filmId !== undefined ? { ...item, films: [...new Set([...item.films, filmId])] } : item)
        : [...get().collections, { id, name: clean, films: filmId === undefined ? [] : [filmId] }]
      return save({ ...data(), collections }) ? id : undefined
    },
    toggleCollection(collectionId, filmId) {
      const collection = get().collections.find(item => item.id === collectionId)
      if (collection) get().setCollectionFilm(collectionId, filmId, !collection.films.includes(filmId))
    },
    setCollectionFilm(id, filmId, included, details) {
      const current = data()
      const target = current.collections.find(item => item.id === id)
      if (!target || !Number.isSafeInteger(filmId)) return false
      if (target.films.includes(filmId) === included) return true
      const films = details ? { ...current.films, [filmId]: { ...current.films[filmId], details: { ...details, ...current.films[filmId]?.details } } } : current.films
      return save({ ...current, films, collections: current.collections.map(item => item.id !== id ? item : {
        ...item, films: included ? [...item.films, filmId] : item.films.filter(value => value !== filmId),
        coverId: !included && item.coverId === filmId ? undefined : item.coverId,
      }) })
    },
    editCollection(id, fields) {
      const current = data()
      const target = current.collections.find(item => item.id === id)
      const name = fields.name.trim().slice(0, 60)
      if (!target || !name || current.collections.some(item => item.id !== id && item.name.toLocaleLowerCase() === name.toLocaleLowerCase())) return false
      return save({ ...current, collections: current.collections.map(item => item.id !== id ? item : {
        ...item, name, description: fields.description?.trim().slice(0, 280) || undefined,
        color: fields.color && collectionColors.includes(fields.color) ? fields.color : undefined,
        coverId: fields.coverId !== undefined && target.films.includes(fields.coverId) ? fields.coverId : undefined,
      }) })
    },
    deleteCollection(id) {
      const current = data()
      if (!current.collections.some(item => item.id === id)) return false
      return save({ ...current, collections: current.collections.filter(item => item.id !== id),
        deletedCollections: [...new Set([...(current.deletedCollections ?? []), id])] })
    },
    importBackup(backup) {
      const current = data()
      const films = { ...current.films }
      for (const [id, entry] of Object.entries(backup.films)) films[id] = { ...entry, ...films[id], watchDays: mergeWatchDays(entry.watchDays, films[id]?.watchDays), watchSessions: mergeWatchSessions(entry.watchSessions, films[id]?.watchSessions), franchiseAwards: { ...entry.franchiseAwards, ...films[id]?.franchiseAwards } }
      const collections = new Map(current.collections.map(item => [item.id, item]))
      for (const item of backup.collections) {
        if (current.deletedCollections?.includes(item.id)) continue
        const stored = collections.get(item.id)
        collections.set(item.id, stored ? { ...stored, films: [...new Set([...stored.films, ...item.films])] } : item)
      }
      return save({ ...current, films, collections: [...collections.values()],
        earnedTickets: [...new Set([...current.earnedTickets, ...backup.earnedTickets])],
        ticketDates: { ...backup.ticketDates, ...current.ticketDates }, featuredTicket: current.featuredTicket ?? backup.featuredTicket,
        togetherResults: { ...backup.togetherResults, ...current.togetherResults } })
    },
  }
})

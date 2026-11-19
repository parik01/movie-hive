import { create } from 'zustand'
import type { FilmData } from '@/vf/utils/films'

export const LIBRARY_KEY = 'movie-hive-library-v1'
export interface EpisodeProgress { season: number; episode: number }
export interface FilmEntry {
  watched?: boolean
  watchedAt?: number
  favorite?: boolean
  watchlist?: boolean
  rating?: number
  review?: string
  details?: FilmData
  progress?: EpisodeProgress | null
}
export interface Collection { id: string; name: string; films: number[] }
export type AchievementTicketId = 'first-session'
interface LibraryData {
  version: 1
  films: Record<string, FilmEntry>
  collections: Collection[]
  firstTicketOpened?: boolean
  earnedTickets: AchievementTicketId[]
  featuredTicket: AchievementTicketId | null
}
interface LibraryState extends LibraryData {
  error: string
  openFirstTicket: () => boolean
  setFeaturedTicket: (ticket: AchievementTicketId | null) => boolean
  updateFilm: (id: number, patch: FilmEntry) => void
  createCollection: (name: string, filmId?: number) => string | undefined
  toggleCollection: (collectionId: string, filmId: number) => void
}
const empty = (): LibraryData => ({ version: 1, films: {}, collections: [], earnedTickets: [], featuredTicket: null })
export function readLibrary(storage: Pick<Storage, 'getItem'>): LibraryData {
  const raw = storage.getItem(LIBRARY_KEY)
  if (!raw) return empty()
  const data = JSON.parse(raw)
  if (data.version !== 1 || !data.films || !Array.isArray(data.collections)) throw new Error('Invalid library')
  const earnedTickets: AchievementTicketId[] = Array.isArray(data.earnedTickets)
    ? data.earnedTickets.filter((ticket: unknown) => ticket === 'first-session')
    : []
  if (data.firstTicketOpened && !earnedTickets.includes('first-session')) earnedTickets.unshift('first-session')
  return { ...data, earnedTickets, featuredTicket: earnedTickets.includes(data.featuredTicket) ? data.featuredTicket : null }
}

export function selectShowcaseTicket({ earnedTickets, featuredTicket }: LibraryData) {
  return featuredTicket ?? earnedTickets[earnedTickets.length - 1]
}

export const useLibrary = create<LibraryState>((set, get) => {
  let initial = empty(), error = ''
  try { initial = readLibrary(localStorage) } catch { error = 'Не удалось прочитать сохранённые данные.' }
  const save = (data: LibraryData) => {
    try {
      localStorage.setItem(LIBRARY_KEY, JSON.stringify(data))
      set({ ...data, error: '' })
      return true
    } catch {
      set({ error: 'Не удалось сохранить изменения в браузере. Попробуйте ещё раз.' })
      return false
    }
  }
  const data = (): LibraryData => ({
    version: 1, films: get().films, collections: get().collections, firstTicketOpened: get().firstTicketOpened,
    earnedTickets: get().earnedTickets, featuredTicket: get().featuredTicket,
  })
  return {
    ...initial, error,
    openFirstTicket() {
      if (get().earnedTickets.includes('first-session')) return true
      if (!Object.values(get().films).some(film => film.watched)) return false
      return save({ ...data(), firstTicketOpened: true, earnedTickets: [...get().earnedTickets, 'first-session'] })
    },
    setFeaturedTicket(ticket) {
      if (ticket && !get().earnedTickets.includes(ticket)) return false
      return save({ ...data(), featuredTicket: ticket })
    },
    updateFilm(id, patch) {
      const next = { ...patch }
      if (next.watched === true && !get().films[id]?.watched) next.watchedAt = Date.now()
      if (next.watched === false) next.watchedAt = undefined
      if (next.rating !== undefined) next.rating = Math.max(0, Math.min(5, Math.round(next.rating * 2) / 2))
      save({ ...data(), films: { ...get().films, [id]: { ...get().films[id], ...next } } })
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
      save({ ...data(), collections: get().collections.map(item => item.id !== collectionId ? item : {
        ...item, films: item.films.includes(filmId) ? item.films.filter(id => id !== filmId) : [...item.films, filmId],
      }) })
    },
  }
})

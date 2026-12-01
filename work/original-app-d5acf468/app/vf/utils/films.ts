import type { VoroforceCell } from '../types'

export type FilmData = Record<string, string | number>
export type FilmBatch = FilmData[]
export type FilmBatches = Map<number, FilmBatch>

export class Film {
  tmdbId: number
  imdbId?: string
  title: string
  tagline?: string
  overview?: string
  genres?: string[]
  year: number
  rating: number
  popularity: number
  poster: string
  backdrop: string
  kind: 'movie' | 'tv' | 'cartoon' | 'anime'
  mediaType: 'movie' | 'tv'
  providerTmdbId?: number
  providerTvmazeId?: number
  seasonCounts?: string
  posterUrl?: string
  cast?: string[]
  director?: string
  peoplePhotos: Record<string, string>
  wikipediaSource?: string
  originalTitle?: string

  constructor(data: FilmData) {
    this.tmdbId = Number(data.id)
    this.imdbId = data.imdb_id ? String(data.imdb_id) : undefined
    this.title = String(data.title)
    this.originalTitle = data.original_title ? String(data.original_title) : undefined
    this.kind = data.kind === 'tv' || data.kind === 'anime' || data.kind === 'cartoon' ? data.kind : 'movie'
    this.mediaType = data.tmdb_type === 'tv' || (data.tmdb_type !== 'movie' && (this.kind === 'tv' || this.kind === 'anime')) ? 'tv' : 'movie'
    this.providerTmdbId = data.tmdb_id ? Number(data.tmdb_id) : undefined
    this.providerTvmazeId = Number(data.tvmaze_id) > 0 ? Number(data.tvmaze_id) : undefined
    this.seasonCounts = typeof data.tmdb_seasons === 'string' ? data.tmdb_seasons : undefined
    this.posterUrl = data.poster_url ? String(data.poster_url) : undefined
    this.cast = data.cast ? String(data.cast).split('|').filter(Boolean) : undefined
    this.director = data.director ? String(data.director) : undefined
    this.wikipediaSource = data.source_wikipedia ? String(data.source_wikipedia) : undefined
    try {
      const photos = JSON.parse(String(data.people_photos || '{}'))
      this.peoplePhotos = photos && typeof photos === 'object' && !Array.isArray(photos) ? photos : {}
    } catch {
      this.peoplePhotos = {}
    }
    this.tagline = data.tagline ? String(data.tagline) : undefined
    this.overview = data.overview ? String(data.overview) : undefined
    this.genres = data.genres ? String(data.genres).split(', ') : undefined
    this.year = Number(data.release_year)
    this.rating = data.vote_average ? Number(data.vote_average) * 10 : Number.NaN
    this.popularity = Number(data.popularity)
    this.poster = String(data.poster_path || '')
    this.backdrop = String(data.backdrop_path || '')
  }
}

const MAX_CACHED_FILM_BATCHES = 32
const pendingBatches = new WeakMap<FilmBatches, Map<number, Promise<FilmBatch | undefined>>>()
const staticBase=String(import.meta.env.VITE_HIVE_STATIC_BASE||'')
const staticBatches=new Set<number>(Array.isArray(import.meta.env.VITE_HIVE_STATIC_METADATA)?import.meta.env.VITE_HIVE_STATIC_METADATA:[])

const loadCellFilmBatch = async (batchIndex: number, selected = false): Promise<FilmBatch | undefined> => {
  const remote = `${import.meta.env.VITE_FILM_INFO_BASE_URL}/${batchIndex}.json`
  const urls = staticBase && staticBatches.has(batchIndex) ? [staticBase+'/json/'+batchIndex+'.json',remote] : [remote]
  for(const url of urls){
    try {
      const response = await fetch(url, {signal:AbortSignal.timeout(url===remote?6500:3000),priority:selected?'high':'auto'})
      if(!response.ok)throw Error('HTTP '+response.status)
      const data=await response.json()
      if(!Array.isArray(data)||!data.length)throw Error('Invalid film batch')
      return data as FilmBatch
    }catch(error){if(url===remote)console.warn('Film metadata unavailable',batchIndex,error)}
  }
  return undefined
}

async function getFilmBatch(batchIndex: number, filmBatches: FilmBatches, selected = false): Promise<FilmBatch | undefined> {
  const cached = filmBatches.get(batchIndex)
  if (cached !== undefined) {
    filmBatches.delete(batchIndex)
    filmBatches.set(batchIndex, cached)
    return cached
  }

  let pending = pendingBatches.get(filmBatches)
  if (!pending) {
    pending = new Map()
    pendingBatches.set(filmBatches, pending)
  }
  const existing = pending.get(batchIndex)
  if (existing) return existing

  const requests = pending
  const request = loadCellFilmBatch(batchIndex, selected).then(batch => {
    // A failed network request must remain retryable.
    if (batch !== undefined) {
      filmBatches.delete(batchIndex)
      filmBatches.set(batchIndex, batch)
      while (filmBatches.size > MAX_CACHED_FILM_BATCHES) {
        const oldest = filmBatches.keys().next().value
        if (oldest === undefined) break
        filmBatches.delete(oldest)
      }
    }
    return batch
  }).finally(() => { requests.delete(batchIndex) })
  requests.set(batchIndex, request)
  return request
}

export const getCellFilm = async (
  cell: VoroforceCell,
  filmBatches: FilmBatches,
  selected = false,
) => {
  if (!cell) return
  const filmBatch = await getFilmBatch(cell.subgrid, filmBatches, selected)
  return filmBatch?.[cell.subgridIndex]
    ? new Film(filmBatch[cell.subgridIndex])
    : undefined
}

export function warmHiveMetadata(filmBatches:FilmBatches){
  // The center subgrid is populated first; start its metadata request before
  // the user can click a poster. Avoid fetching all 241 batches into memory.
  if(staticBase&&staticBatches.has(0))void getFilmBatch(0,filmBatches)
}

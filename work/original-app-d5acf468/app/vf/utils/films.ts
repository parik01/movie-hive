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

const loadCellFilmBatch = async (batchIndex: number) => {
  const url = `${import.meta.env.VITE_FILM_INFO_BASE_URL}/${batchIndex}.json`
  try {
    const response = await fetch(url)
    if (!response.ok) {
      throw new Error(`HTTP error! Status: ${response.status}`)
    }
    return await response.json()
  } catch (error) {
    console.log('batchIndex', batchIndex)
    console.error('Error loading JSON:', error)
  }
}

export const getCellFilm = async (
  cell: VoroforceCell,
  filmBatches: FilmBatches,
) => {
  if (!cell) return
  let filmBatch = filmBatches.get(cell.subgrid)
  if (!filmBatch) {
    filmBatch = await loadCellFilmBatch(cell.subgrid)
    filmBatches.set(cell.subgrid, filmBatch ?? [])
  }

  return filmBatch?.[cell.subgridIndex]
    ? new Film(filmBatch[cell.subgridIndex])
    : undefined
}

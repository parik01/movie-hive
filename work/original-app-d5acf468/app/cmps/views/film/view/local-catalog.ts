import type { FilmData, Film } from '../../../../vf/utils/films'
import type { EpisodeProgress } from '../../../../store/library'
import { fetchProviderEpisodes } from './episode-provider'

export interface CatalogSummary extends FilmData { id: number; title: string }
export interface CatalogFilm extends CatalogSummary { cast: string }
export const CATALOG_PAGE_SIZE = 48
export interface CatalogFilters { query: string; kind: string; genre: string; actor: string; director: string; pageNumber: number }
export interface CatalogPage {
  items: CatalogSummary[]
  total: number
  allTotal: number
  page: number
  genres: string[]
}
export interface CatalogDetails { film: CatalogFilm | null; related: CatalogSummary[]; universe?: string }
export interface CatalogSeries { key: string; title: string; members: CatalogSummary[] }

async function catalogRequest<T>(path: string, params: Record<string, string>, signal?: AbortSignal): Promise<T> {
  const response = await fetch(`/api/catalog${path}?${new URLSearchParams(params)}`, { signal })
  if (!response.ok) throw new Error('Catalog unavailable')
  return await response.json() as T
}
export function loadCatalogPage(filters: CatalogFilters, signal: AbortSignal) {
  return catalogRequest<CatalogPage>('', {
    q: filters.query, kind: filters.kind, genre: filters.genre, actor: filters.actor, director: filters.director, page: String(filters.pageNumber),
  }, signal)
}
export function loadCatalogDetails(id: number, signal: AbortSignal) {
  return catalogRequest<CatalogDetails>('/item', { id: String(id) }, signal)
}
export function lookupCatalog(ids: string, signal: AbortSignal) {
  return catalogRequest<CatalogSummary[]>('/lookup', { ids }, signal)
}
export function loadCatalogSeries(ids: number[], signal: AbortSignal) {
  return catalogRequest<CatalogSeries[]>('/series', { ids: ids.join(',') }, signal)
}
export async function loadCatalogEpisodes(id: number, imdbId: string | undefined, signal: AbortSignal): Promise<EpisodeProgress[]> {
  const response = await fetch(`/api/catalog/episodes?id=${encodeURIComponent(id)}`, { signal })
  if (response.status === 404) return fetchProviderEpisodes(id, imdbId, AbortSignal.any([signal, AbortSignal.timeout(8000)]))
  if (!response.ok) throw new Error('Episode data unavailable')
  return await response.json() as EpisodeProgress[]
}
export function drawCatalogFilm(genre: string, references: number[], excluded: number[], signal: AbortSignal) {
  return catalogRequest<CatalogSummary | null>('/random', {
    genre, references: references.join(','), excluded: excluded.slice(-64).join(','),
  }, signal)
}
export function loadRandomFilmGenres(signal: AbortSignal) {
  return catalogRequest<string[]>('/random/genres', {}, signal)
}
export function loadSimilarFilm(film: Film, excluded: Set<number>, signal: AbortSignal) {
  return catalogRequest<CatalogFilm | null>('/similar', {
    id: String(film.tmdbId), kind: film.kind, genres: film.genres?.join(', ') ?? '',
    excluded: [...excluded].slice(-64).join(','),
  }, signal)
}
export function similarFilm(film: Pick<Film, 'tmdbId' | 'genres'> & Partial<Pick<Film, 'kind'>>, catalog: CatalogFilm[], excluded = new Set<number>(), random = Math.random) {
  const source = catalog.find(item => item.id === film.tmdbId)
  const actors = new Set(source?.cast.split('|').filter(Boolean) ?? [])
  const genres = new Set(film.genres ?? [])
  const kind = film.kind || source?.kind || 'movie'
  const ranked = catalog.filter(item => item.id !== film.tmdbId && !excluded.has(item.id) && (item.kind || 'movie') === kind).map(item => {
    const sharedGenres = String(item.genres).split(', ').filter(genre => genres.has(genre)).length
    const sharedActors = item.cast.split('|').filter(actor => actors.has(actor)).length
    return { item, score: sharedGenres * 2 + sharedActors * 3 }
  }).filter(item => item.score > 0).sort((a, b) => b.score - a.score).slice(0, 16)
  if (!ranked.length) return
  return ranked[Math.min(ranked.length - 1, Math.floor(random() * ranked.length))].item
}

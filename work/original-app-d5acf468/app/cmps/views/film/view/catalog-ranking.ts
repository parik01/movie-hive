import type { CatalogSummary } from './local-catalog'

// Scores affect ordering only. The displayed score remains the source's actual rating.
export const isSeries = (film: CatalogSummary) => film.tmdb_type === 'tv' || (film.tmdb_type !== 'movie' && (film.kind === 'tv' || film.kind === 'anime'))
const positive = (value: unknown) => { const n = Number(value); return Number.isFinite(n) ? Math.max(0,n) : 0 }
const prior = 6.8
export function ratingOrderScore(film: CatalogSummary) {
  const rating = Math.min(10,positive(film.vote_average))
  if (!rating) return 0
  const count = positive(film.vote_count)
  // Legacy TVmaze entries have no count. Treat their rating as a lower-confidence
  // observation rather than inventing a count. TMDB and TVmaze have different vote scales.
  const tvmaze = film.rating_source === 'tvmaze' || (film.id <= -1000000 && film.id > -2000000)
  const weight = Math.min(100,positive(film.tvmaze_weight))
  const confidence = count ? count / (count + (tvmaze ? 75 : 500)) : (tvmaze ? .35 + .5 * weight / 100 : .35)
  return prior + (rating - prior) * confidence
}
export function popularityOrderScore(film: CatalogSummary) {
  const votes = positive(film.vote_count)
  const tvmaze = film.rating_source === 'tvmaze' || (film.id <= -1000000 && film.id > -2000000)
  // Mix long-term audience participation and current popularity; do not penalize
  // an entire era or treat recent releases as automatically more popular.
  return 1.65 * Math.log1p(votes / (tvmaze ? 5 : 40)) + Math.log1p(positive(film.popularity)) + 8 * Math.min(100,positive(film.tvmaze_weight)) / 100
}
export function compareByRating(a: CatalogSummary,b: CatalogSummary) {
  return ratingOrderScore(b)-ratingOrderScore(a) || positive(b.vote_count)-positive(a.vote_count) || popularityOrderScore(b)-popularityOrderScore(a) || a.id-b.id
}
export function compareByPopularity(a: CatalogSummary,b: CatalogSummary) {
  return popularityOrderScore(b)-popularityOrderScore(a) || ratingOrderScore(b)-ratingOrderScore(a) || a.id-b.id
}

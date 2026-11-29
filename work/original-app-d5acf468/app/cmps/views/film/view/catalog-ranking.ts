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
  return 2.4 * Math.log1p(votes / (tvmaze ? 5 : 40)) + .65 * Math.log1p(positive(film.popularity)) + 10 * Math.min(100,positive(film.tvmaze_weight)) / 100
}
export function compareByRating(a: CatalogSummary,b: CatalogSummary) {
  return ratingOrderScore(b)-ratingOrderScore(a) || positive(b.vote_count)-positive(a.vote_count) || a.id-b.id
}
export function compareByPopularity(a: CatalogSummary,b: CatalogSummary) {
  return popularityOrderScore(b)-popularityOrderScore(a) || ratingOrderScore(b)-ratingOrderScore(a) || a.id-b.id
}

// Current popularity is separate from lifetime recognition. Use source popularity,
 // audience evidence and a bounded recency boost, not release date alone.
export function currentPopularityScore(film: CatalogSummary, now = new Date()) {
  const year = Number(film.release_year) || 0
  const date = String(film.release_date ?? '')
  const timestamp = /^\d{4}-\d{2}-\d{2}$/.test(date) ? Date.parse(date) : year ? Date.UTC(year, 0, 1) : NaN
  const distance = Number.isFinite(timestamp) ? (now.getTime()-timestamp)/86400000 : 36500
  const age = Math.max(0,distance)
  const tvmaze = film.rating_source === 'tvmaze' || (film.id <= -1000000 && film.id > -2000000)
  const votes = positive(film.vote_count)
  const popularity = positive(film.popularity)
  const weight = Math.min(100,positive(film.tvmaze_weight))
  const audience = Math.log1p(votes / (tvmaze ? 5 : 40))
  const activity = Math.log1p(popularity) + (tvmaze ? weight / 35 : 0)
  const evidence = Math.min(1, (audience + activity) / 5)
  // Recent releases and near-term anticipated releases, not lifetime fame.
  // Unknown dates and old hits cannot outrank current titles by votes alone.
  if (distance < -120) return -1
  const recency = distance < 0 ? .75 * Math.exp(distance / 90) : Math.exp(-age / 180)
  const freshness = Math.exp(-age / 730)
  return (1.15 * audience + 2.8 * activity) * freshness + 28 * recency * evidence
}
export function compareCurrentPopularity(a: CatalogSummary,b: CatalogSummary,now = new Date()) {
  return currentPopularityScore(b,now)-currentPopularityScore(a,now) || compareByPopularity(a,b)
}

// Discovery is deliberately not chronological. Known hits and genuine new
// releases get priority. All other entries stay searchable and pageable.
export function discoveryAudience(film: CatalogSummary) {
  const votes = positive(film.vote_count)
  const tvmaze = film.rating_source === 'tvmaze' || (film.id <= -1000000 && film.id > -2000000)
  // Movie discovery requires a substantial audience; a popularity spike alone
  // must not elevate obscure new titles above widely recognized releases.
  if (!isSeries(film)) return votes >= 150
  return votes >= (tvmaze ? 35 : 150) || (votes >= (tvmaze ? 8 : 40) && positive(film.popularity) >= 20) ||
    (tvmaze && positive(film.tvmaze_weight) >= 65)
}
export function isUpcoming(film: CatalogSummary, now = new Date()) {
  const date = String(film.release_date ?? '')
  return /^\d{4}-\d{2}-\d{2}$/.test(date) ? date > now.toISOString().slice(0,10) : Number(film.release_year) > now.getUTCFullYear()
}
export function rankDiscoveryGroup<T extends CatalogSummary>(items: T[], now = new Date()): T[] {
  const cutoff = new Date(now); cutoff.setUTCFullYear(cutoff.getUTCFullYear()-2)
  const upcomingLimit = new Date(now.getTime()+120*86400000).toISOString().slice(0,10)
  const recent = (film:T) => {
    const date = String(film.release_date ?? '')
    return /^\d{4}-\d{2}-\d{2}$/.test(date)
      ? date >= cutoff.toISOString().slice(0,10) && date <= upcomingLimit
      : Number(film.release_year)>=cutoff.getUTCFullYear() && Number(film.release_year)<=now.getUTCFullYear()
  }
  const tier = (film:T) => recent(film) && discoveryAudience(film) ? 0 : recent(film) ? 1 : isUpcoming(film,now) ? 3 : 2
  const scores = new Map(items.map(f => [f.id,{tier:tier(f),score:currentPopularityScore(f,now)}]))
  // No forced classic-film slots; keep all titles accessible on later pages,
  // explicit rating/oldest sorts and search.
  return [...items].sort((a,b)=>scores.get(a.id)!.tier-scores.get(b.id)!.tier || scores.get(b.id)!.score-scores.get(a.id)!.score || compareByPopularity(a,b))
}

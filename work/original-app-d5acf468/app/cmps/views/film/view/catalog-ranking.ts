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
  const age = Number.isFinite(timestamp) ? Math.max(0, (now.getTime()-timestamp)/86400000) : 36500
  const tvmaze = film.rating_source === 'tvmaze' || (film.id <= -1000000 && film.id > -2000000)
  const votes = positive(film.vote_count)
  const popularity = positive(film.popularity)
  const weight = Math.min(100,positive(film.tvmaze_weight))
  const audience = Math.log1p(votes / (tvmaze ? 5 : 40))
  const activity = Math.log1p(popularity) + (tvmaze ? weight / 35 : 0)
  const evidence = Math.min(1, (audience + activity) / 5)
  const recent = 15 * Math.exp(-age / 540) * evidence
  return 1.15 * audience + 2.8 * activity + recent
}
export function compareCurrentPopularity(a: CatalogSummary,b: CatalogSummary,now = new Date()) {
  return currentPopularityScore(b,now)-currentPopularityScore(a,now) || compareByPopularity(a,b)
}

// The default shelf explicitly mixes current hits and established favorites.

export function rankDiscoveryGroup<T extends CatalogSummary>(items: T[], now = new Date()): T[] {
  const ranked=[...items].sort(compareByPopularity)
  const current=[...items].sort((a,b)=>compareCurrentPopularity(a,b,now))
  const today=now.toISOString().slice(0,10)
  const cutoff=new Date(now);cutoff.setUTCFullYear(cutoff.getUTCFullYear()-2)
  const recent=current.filter(f=>{
    const date=String(f.release_date??'')
    return /^\d{4}-\d{2}-\d{2}$/.test(date)&&date>=cutoff.toISOString().slice(0,10)&&date<=today&&
      (positive(f.vote_count)>=20||positive(f.popularity)>=10||positive(f.tvmaze_weight)>=50)
  })
  const shown=new Set<number>(), result:T[]=[]
  let r=0,p=0
  while(result.length<ranked.length){
    let next:T|undefined
    if(result.length%4!==3){while(r<recent.length&&shown.has(recent[r].id))r++;next=recent[r++]}
    if(!next){while(p<ranked.length&&shown.has(ranked[p].id))p++;next=ranked[p++]}
    if(!next)break
    if(!shown.has(next.id)){shown.add(next.id);result.push(next)}
  }
  return result
}

import { cartoonTags } from './cartoon-filters'
import type { CatalogSummary } from './local-catalog'
import { curatedFranchiseIds } from './curated-franchises'
import {isLegacyCatalogEntry} from './legacy-film-groups'
// Public discovery policy. Never delete archived entries or personal library data.
export const EARLIEST_MOVIE_YEAR = 1970
export const ERA_POLICY = '1970-curated-movies-v2'
// Small explicit cultural exceptions, not a return to the pre-1970 mass catalog.
export const preservedClassicIds = new Set([539,389,426,12493,311,62,935,567,213,37247,433,872,239,1092,118,654,947,1955,422,5156])
// Editorial exceptions, verified against the current catalog.
export const classicMovieIds = new Set([775,234,10098,653,962,643,961,19,780,26317,143,832,901,3035,138,136,244,10787,229,3082,630,770,914,223,15,963,289,996,1585,5156,1092])
// Existing live catalog records excluded by this policy (legacy VPS compatibility).
// Do not use these as a permanent substitute for the server-side year policy.
export const legacyArchivedMovieIds = [5698,618,992,631,28978,626,779,3063,3078,260,37719,777,900,940,10907,3083,995,776,596,981,3085,20334,11462,16305,198,31997,21734,212,1939,22584,13321,4174,851,28580,303,910,887,648,3767,11881,678,3766,16391,1580,3090,19542,11016,11898,15794] as const
type MovieRecord = { id: number; kind?: string | number; tmdb_type?: string | number; release_year?: string | number; title?: string | number; vote_count?: string | number; genres?: string | number; editorial_classic?: string | number; original_language?: string | number; russian_audio_status?: string | number; playback_quarantined?: string | number; runtime?: string | number; original_title?: string | number; imdb_id?: string | number; overview?: string | number; keywords?: string | number; vote_average?: string | number }
// Translation of a title is not evidence of an audio track. Unknown is distinct
// from explicitly unavailable; retain unknowns until a verified audit exists.
export function publicRussianAudioVisible(film: MovieRecord) {
  if (film.tmdb_type === 'tv' || (film.tmdb_type !== 'movie' && (film.kind === 'tv' || film.kind === 'anime'))) return true
  if (/^(?:ru|rus|russian)(?:[-_]|$)/i.test(String(film.original_language || '').trim())) return true
  return film.russian_audio_status !== 'unavailable' && Number(film.playback_quarantined || 0) !== 1
}
// Reported mismatches and experimental works are retained by ID, but never
// returned in public discovery, including a franchise-search fallback.
const archivedAnimationIds = new Set([72478,13535,19035])
const archivedAnimationImdb = new Set(['tt1808454','tt0441787','tt0084362'])
const preservedShorts = new Set([14518,399106,53565,45665,88018,34463,58159])
// Identified franchise/holiday specials in the existing catalog, independent of votes.
const preservedAnimationSpecials = new Set([1716604,1780407,1802674,1788735,1750432,1488195,1147411,1550797,1203329,438747,15567,21316])
export function publicAnimationVisible(film: MovieRecord) {
  if (archivedAnimationIds.has(film.id) || archivedAnimationImdb.has(String(film.imdb_id))) return false
  if (film.kind !== 'cartoon') return true
  // Short episodes are not standalone shorts. Keep all existing TV coverage.
  if (film.tmdb_type === 'tv') return true
  const genres = String(film.genres || '').split(/,\s*/)
  const keywords = String(film.keywords || '').toLowerCase()
  const description = String(film.overview || '').slice(0,1600)
  if (genres.includes('Adult') || /(?:^|[,|;]\s*)(?:music video|experimental film|experimental animation|abstract animation|pornography)(?:\s*[,|;]|$)/i.test(keywords)) return false
  if (curatedFranchiseIds.has(film.id) || film.editorial_classic === 1 || preservedShorts.has(film.id)) return true
  const tags = cartoonTags(film as CatalogSummary)
  const curated = [...tags].some(tag=>tag.startsWith('studio:') || tag.startsWith('channel:') || tag==='classic:childhood')
  if (/\b(?:experimental (?:short|film|animation)|music video|abstract animation)\b|(?:экспериментальн\p{L}*|абстрактн\p{L}*)\s+(?:короткометраж\p{L}*|анимац\p{L}*|фильм\p{L}*)|музыкальн\p{L}*\s+(?:клип|видеоклип)/iu.test(description)) return false
  if (curated || preservedAnimationSpecials.has(film.id)) return true
  // A real TV/holiday special is not experimental animation. Keep explicitly
  // labelled specials without imposing the feature-film audience threshold.
  const special = /(?:^|[,|;]\s*)(?:tv special|television special|holiday special|christmas special|halloween special|animated special)(?:\s*[,|;]|$)/i.test(keywords)
  const specialTitle = /\b(?:christmas special|halloween special|holiday special|tv special)\b|(?:рождественск\p{L}*|новогодн\p{L}*|праздничн\p{L}*)\s+спецвыпуск|спецвыпуск/iu.test(String(film.title||'')+' '+String(film.original_title||''))
  if ((special || specialTitle) && genres.includes('Animation')) return true
  const runtime = Number(film.runtime)
  const votes = Number(film.vote_count)
  const localized = /[А-Яа-яЁё]/.test(String(film.title||''))
  const family = genres.some(g=>['Family','Kids','Children'].includes(g))
  // Preserve well-known family shorts; archive obscure shorts and incomplete
  // old metadata. Recent legitimate features can have fewer votes.
  if (runtime>0 && runtime<45) return family && localized && votes>=300
  const year=Number(film.release_year)
  const recent=year>=new Date().getUTCFullYear()-1
  if (!Number.isFinite(votes) || votes<=0) return false
  return votes >= (localized ? (recent ? 75 : 150) : 500)
}
// Public movie and animation discovery policies; preserve archived library data.
// Archived records remain accessible by ID, import, franchise and personal shelves.
export function publicMovieVisible(film: MovieRecord) {
  if(isLegacyCatalogEntry(film.id))return false
  if (!publicRussianAudioVisible(film) || !publicAnimationVisible(film)) return false
  if (film.tmdb_type === 'tv' || (film.kind !== 'movie' && (film.kind || film.tmdb_type !== 'movie'))) return true
  if (curatedFranchiseIds.has(film.id) || film.editorial_classic === 1) return true
  const year = Number(film.release_year)
  if (Number.isFinite(year) && year > 0 && year < EARLIEST_MOVIE_YEAR) return preservedClassicIds.has(film.id)
  const votes = Number(film.vote_count)
  const hasVotes = film.vote_count !== undefined && film.vote_count !== '' && Number.isFinite(votes) && votes >= 0
  // Unknown counts are not evidence of popularity. Keep such records in the
  // archive, rather than treating missing data as a positive popularity signal.
  if (!hasVotes) return false
  const russianTitle = /[А-Яа-яЁё]/.test(String(film.title || ''))
  const documentary = String(film.genres || '').split(/,\s*/).some(g => g.trim().toLowerCase() === 'documentary' || g.trim().toLowerCase() === 'документальный')
  const minimum = Math.max(150, documentary ? 300 : 0, russianTitle ? 0 : 500,
    year >= 1970 && year < 1980 ? 2000 : 0)
  return votes >= minimum
}
export function collectionPartIds(collectionByFilm: Record<string, number>) {
  const groups = new Map<number, number[]>()
  for (const [id, group] of Object.entries(collectionByFilm)) {
    if (!Number.isSafeInteger(group) || group <= 0 || !Number.isSafeInteger(Number(id))) continue
    const ids = groups.get(group) ?? []
    ids.push(Number(id)); groups.set(group, ids)
  }
  return new Set([...groups.values()].filter(ids => ids.length > 1).flat())
}

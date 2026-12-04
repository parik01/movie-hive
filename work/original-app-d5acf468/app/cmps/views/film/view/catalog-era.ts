import { curatedFranchiseIds } from './curated-franchises'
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
type MovieRecord = { id: number; kind?: string | number; tmdb_type?: string | number; release_year?: string | number; title?: string | number; vote_count?: string | number; genres?: string | number; editorial_classic?: string | number; original_language?: string | number; russian_audio_status?: string | number; playback_quarantined?: string | number }
// Translation of a title is not evidence of an audio track. Unknown is distinct
// from explicitly unavailable; retain unknowns until a verified audit exists.
export function publicRussianAudioVisible(film: MovieRecord) {
  if (film.tmdb_type === 'tv' || (film.tmdb_type !== 'movie' && (film.kind === 'tv' || film.kind === 'anime'))) return true
  if (/^(?:ru|rus|russian)(?:[-_]|$)/i.test(String(film.original_language || '').trim())) return true
  return film.russian_audio_status !== 'unavailable' && Number(film.playback_quarantined || 0) !== 1
}
// Only the film category is curated. Preserve TV/anime/cartoon coverage.
// Archived records remain accessible by ID, import, franchise and personal shelves.
export function publicMovieVisible(film: MovieRecord) {
  if (!publicRussianAudioVisible(film)) return false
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

// Metadata only. A same-name match is not proof of a particular release.
export type MovieIdentity = { id: number; tmdbId?: number; imdbId?: string; year: number; titles: string[] }
export type ProviderMovieIdentity = { year?: number | string; imdb_id?: string; tmdb_id?: number | string; original_title?: string; movie_title?: string }
export type VerifiedMovie = { id: number; year: number }
export const normalizeMovieTitle = (title: string) => title.normalize('NFKC').toLowerCase().replace(/\s*\(\d{4}\)\s*$/, '').replace(/[’‘]/g, "'").trim().replace(/\s+/g, ' ')
export function needsMovieIdentity(movie: MovieIdentity, ambiguous = false) {
  return ambiguous || [1304313, 1423191, 1108427].some(id => id === movie.id || id === movie.tmdbId)
    || movie.imdbId === 'tt35538033'
    || (movie.year === 2026 && movie.titles.some(title => /^(resident evil|обитель зла)$/i.test(normalizeMovieTitle(title))))
    || (!movie.imdbId && movie.year >= 2025)
}
export function checkMovieIdentity(movie: MovieIdentity, ...records: ProviderMovieIdentity[]): 'mismatch' | 'verified' | 'unknown' {
  const titles = new Set(movie.titles.map(normalizeMovieTitle).filter(Boolean))
  let exactId = false, exactYear = false, exactTitle = false
  for (const record of records) {
    if (record.year != null && String(record.year).trim()) {
      if (Number(record.year) !== movie.year) return 'mismatch'
      exactYear = true
    }
    if (record.imdb_id && movie.imdbId) {
      if (record.imdb_id !== movie.imdbId) return 'mismatch'
      exactId = true
    }
    if (record.tmdb_id != null && movie.tmdbId && Number(record.tmdb_id) > 0) {
      if (Number(record.tmdb_id) !== movie.tmdbId) return 'mismatch'
      exactId = true
    }
    for (const title of [record.original_title, record.movie_title]) {
      if (!title?.trim()) continue
      if (!titles.has(normalizeMovieTitle(title))) return 'mismatch'
      exactTitle = true
    }
  }
  return exactYear && (exactId || exactTitle) ? 'verified' : 'unknown'
}
export function matchesVerifiedMovie(movie: MovieIdentity, proof?: VerifiedMovie) {
  return !!proof && proof.id === movie.id && proof.year === movie.year
}

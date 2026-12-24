import { describe, expect, it } from 'vitest'
import { checkMovieIdentity, matchesVerifiedMovie, needsMovieIdentity } from './movie-identity'
const mummy = { id: 1304313, tmdbId: 1304313, year: 2026, titles: ['Мумия', "Lee Cronin's The Mummy"] }
describe('movie identity', () => {
  it('guards Mummy even when older backend has no proof', () => {
    expect(needsMovieIdentity(mummy)).toBe(true)
    expect(matchesVerifiedMovie(mummy)).toBe(false)
    expect(matchesVerifiedMovie(mummy, { id: 1304313, year: 1999 })).toBe(false)
    expect(matchesVerifiedMovie(mummy, { id: 1304313, year: 2026 })).toBe(true)
  })
  it('requires release year plus title or ID, and rejects contradictions', () => {
    expect(checkMovieIdentity(mummy, { year: 2026 })).toBe('unknown')
    expect(checkMovieIdentity(mummy, { tmdb_id: 1304313 })).toBe('unknown')
    expect(checkMovieIdentity(mummy, { tmdb_id: 1304313, year: 2026 })).toBe('verified')
    expect(checkMovieIdentity(mummy, { year: 2026, original_title: 'Lee Cronin’s The Mummy' })).toBe('verified')
    expect(checkMovieIdentity(mummy, { tmdb_id: 1304313 }, { year: 1999 })).toBe('mismatch')
    expect(checkMovieIdentity(mummy, { tmdb_id: 999 })).toBe('mismatch')
    expect(checkMovieIdentity(mummy, { year: 2026, movie_title: 'Unrelated title' })).toBe('mismatch')
  })
})

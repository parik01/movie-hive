import type { CatalogSummary } from './app/cmps/views/film/view/local-catalog'
import type { Taste, VoteDraw } from './vote-room'

function genreProfile(taste: Taste, genresByFilm: ReadonlyMap<number, string[]>) {
  const weights = new Map<string, number>()
  for (const [id, strength] of taste) {
    for (const genre of genresByFilm.get(id) ?? []) {
      weights.set(genre, (weights.get(genre) ?? 0) + strength)
    }
  }
  const peak = Math.max(1, ...weights.values())
  for (const [genre, weight] of weights) weights.set(genre, weight / peak)
  return weights
}

export function createVoteDraw(
  candidates: readonly CatalogSummary[],
  random = Math.random,
  tasteCatalog: readonly CatalogSummary[] = candidates,
): VoteDraw {
  const genresByFilm = new Map(tasteCatalog.map(film => [
    film.id, String(film.genres ?? '').split(',').map(genre => genre.trim()).filter(Boolean),
  ]))
  return (tastes, seen) => {
    const profiles = tastes.map(taste => genreProfile(taste, genresByFilm)).filter(profile => profile.size)
    let total = 0
    const pool = candidates.flatMap(film => {
      if (seen.has(film.id)) return []
      const genres = genresByFilm.get(film.id) ?? []
      const affinities = profiles.map(profile => genres.reduce((sum, genre) => sum + (profile.get(genre) ?? 0), 0)
        / Math.max(1, genres.length))
      const average = affinities.reduce((sum, value) => sum + value, 0) / Math.max(1, affinities.length)
      const overlap = affinities.length > 1 ? Math.min(...affinities) : 0
      total += 1 + 8 * average + 12 * overlap
      return [{ film, upper: total }]
    })
    const ticket = random() * total
    return pool.find(entry => ticket < entry.upper)?.film
  }
}

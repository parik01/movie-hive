import type { FilmEntry } from '@/store/library'
import type { CatalogSummary } from '../views/film/view/local-catalog'

const genresOf = (value: unknown) => [...new Set(String(value ?? '').split(',').map(s => s.trim()).filter(Boolean))]
export function buildTaste(films: Record<string, FilmEntry>) {
  const genres = new Map<string, number>()
  const kinds = new Map<string, number>()
  for (const entry of Object.values(films)) {
    if (!entry.details) continue
    const weight = entry.favorite ? 5 : (entry.rating ?? 0) >= 4 ? 3 : entry.watched && (entry.rating ?? 0) >= 3 ? 1 : 0
    if (!weight) continue
    for (const genre of genresOf(entry.details.genres)) if (genre !== 'Adult') genres.set(genre, (genres.get(genre) ?? 0) + weight)
    const kind = String(entry.details.kind ?? 'movie')
    if (['movie', 'tv', 'cartoon', 'anime'].includes(kind)) kinds.set(kind, (kinds.get(kind) ?? 0) + weight)
  }
  const rank = (weights: Map<string, number>) => [...weights].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
  return { genres: rank(genres).slice(0, 3), kind: rank(kinds)[0]?.[0] ?? 'movie' }
}

export function rankTasteCandidates(items: CatalogSummary[], films: Record<string, FilmEntry>, taste: ReturnType<typeof buildTaste>) {
  const weights = new Map(taste.genres)
  const unique = new Map<number, CatalogSummary>()
  for (const item of items) {
    const entry = films[item.id]
    if (entry?.watched || entry?.favorite || entry?.rating || entry?.watchlist || genresOf(item.genres).includes('Adult')) continue
    unique.set(item.id, item)
  }
  return [...unique.values()].map(item => ({ item, score: genresOf(item.genres).reduce((sum, g) => sum + (weights.get(g) ?? 0), 0) }))
    .filter(candidate => candidate.score > 0)
    .sort((a, b) => b.score - a.score || Number(b.item.vote_average || 0) - Number(a.item.vote_average || 0) || a.item.id - b.item.id)
    .slice(0, 12).map(({ item }) => item)
}

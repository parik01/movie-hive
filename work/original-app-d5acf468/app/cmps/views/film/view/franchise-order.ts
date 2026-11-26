import type { CatalogSummary } from './local-catalog'

// Explicit story continuities for entries missing a collection ID in the catalog.
// These are catalog/TMDB movie IDs, not title-based guesses. Do not merge reboots.
const knownFilmSeries = [
  { key: 'spider-man-holland', title: 'Человек-паук · Том Холланд', ids: [315635, 429617, 634649, 969681] },
  { key: 'spider-man-raimi', title: 'Человек-паук · Тоби Магуайр', ids: [557, 558, 559] },
  { key: 'spider-man-webb', title: 'Новый Человек-паук · Эндрю Гарфилд', ids: [1930, 102382] },
] as const
export function knownFilmSeriesFor(id: number) {
  return knownFilmSeries.find(group => (group.ids as readonly number[]).includes(id))
}
export function orderedFilmParts<T extends CatalogSummary>(items: T[], ids?: readonly number[]): T[] {
  const unique = [...new Map(items.map(item => [item.id, item])).values()]
  if (ids) {
    const byId = new Map(unique.map(item => [item.id, item]))
    return ids.flatMap(id => { const item = byId.get(id); return item ? [item] : [] })
  }
  return unique.sort((a, b) => {
    const year = (item: T) => Number(item.release_year) || 9999
    return year(a) - year(b) || String(a.release_date || '9999').localeCompare(String(b.release_date || '9999')) || a.id - b.id
  })
}

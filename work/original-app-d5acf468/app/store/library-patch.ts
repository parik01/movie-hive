import type { FilmEntry, LibraryData } from './library'

const equal = (a: unknown, b: unknown) => a === b || JSON.stringify(a, (_, value) =>
  value && typeof value === 'object' && !Array.isArray(value)
    ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b))) : value) ===
  JSON.stringify(b, (_, value) => value && typeof value === 'object' && !Array.isArray(value)
    ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b))) : value)

export function buildLibraryPatch(previous: LibraryData, next: LibraryData) {
  const films: Record<string, FilmEntry> = Object.fromEntries(Object.entries(next.films)
    .filter(([id, value]) => !equal(value, previous.films[id])))
  const removedFilms = Object.keys(previous.films).filter(id => !Object.hasOwn(next.films, id))
  const fields: Record<string, unknown> = {}
  const removedFields: string[] = []
  const keys = ['collections', 'firstTicketOpened', 'earnedTickets', 'ticketDates', 'featuredTicket', 'togetherResults', 'deletedCollections'] as const
  for (const key of keys) {
    if (equal(previous[key], next[key])) continue
    if (next[key] === undefined) removedFields.push(key)
    else fields[key] = next[key]
  }
  return { film_patch: films, removed_films: removedFilms, field_patch: fields, removed_fields: removedFields }
}

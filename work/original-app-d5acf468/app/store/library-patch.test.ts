import { describe, expect, it } from 'vitest'
import { buildLibraryPatch } from './library-patch'
import type { LibraryData } from './library'

const initial: LibraryData = { version: 1, films: { '1': { watched: true }, '2': { rating: 4 } }, collections: [], earnedTickets: [], featuredTicket: null }
describe('library patch', () => {
  it('sends only changed film entries', () => {
    const next = { ...initial, films: { ...initial.films, '2': { rating: 5 }, '3': { favorite: true } } }
    expect(buildLibraryPatch(initial, next)).toEqual({ film_patch: { '2': { rating: 5 }, '3': { favorite: true } }, removed_films: [], field_patch: {}, removed_fields: [] })
  })
  it('keeps field removal distinct from a null value', () => {
    const old = { ...initial, firstTicketOpened: true }
    const next = { ...initial, films: { '2': { rating: 4 } }, collections: [{ id: 'c', name: 'test', films: [2] }] }
    expect(buildLibraryPatch(old, next)).toEqual({ film_patch: {}, removed_films: ['1'], field_patch: { collections: next.collections }, removed_fields: ['firstTicketOpened'] })
  })
  it('ignores ordering of fields in a film entry', () => {
    expect(buildLibraryPatch({ ...initial, films: { '1': { rating: 4, watched: true } } },
      { ...initial, films: { '1': { watched: true, rating: 4 } } }).film_patch).toEqual({})
  })
})

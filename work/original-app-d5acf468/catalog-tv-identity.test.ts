import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { CatalogFilm } from './app/cmps/views/film/view/local-catalog'
import { createCatalogTvIdentityLookup } from './catalog-tv-identity'
import { playbackErrorMessage } from './app/cmps/views/film/view/series-playback'

const film = { id: -42, title: 'Fixture', kind: 'cartoon', tmdb_type: 'tv', imdb_id: 'tt1234567', release_year: 2000, cast: '' } as CatalogFilm
afterEach(() => vi.unstubAllGlobals())

describe('catalog identity enrichment', () => {
  it('accepts a unique TV match confirmed by exact IMDb, caches and preserves local ID', async () => {
    const request = vi.fn().mockResolvedValueOnce(new Response(JSON.stringify({ tv_results: [{ id: 21, first_air_date: '2000-01-01' }] })))
      .mockResolvedValueOnce(new Response(JSON.stringify({ imdb_id: film.imdb_id })))
    vi.stubGlobal('fetch', request)
    const lookup = createCatalogTvIdentityLookup('fixture')
    expect(await lookup(film)).toEqual({ tmdb_id: 21 })
    expect(await lookup(film)).toEqual({ tmdb_id: 21 })
    expect(request).toHaveBeenCalledTimes(2)
    expect(film.id).toBe(-42)
  })
  it('rejects mismatched IMDb, ambiguous TV matches and missing credentials', async () => {
    const request = vi.fn().mockResolvedValueOnce(new Response(JSON.stringify({ tv_results: [{ id: 21 }, { id: 22 }] })))
      .mockResolvedValueOnce(new Response(JSON.stringify({ tv_results: [{ id: 21, first_air_date: '2000-01-01' }] })))
      .mockResolvedValueOnce(new Response(JSON.stringify({ imdb_id: 'tt9999999' })))
    vi.stubGlobal('fetch', request)
    expect(await createCatalogTvIdentityLookup('fixture')(film)).toEqual({})
    expect(await createCatalogTvIdentityLookup('fixture')(film)).toEqual({})
    expect(await createCatalogTvIdentityLookup(undefined)(film)).toEqual({})
    expect(request).toHaveBeenCalledTimes(3)
  })
  it('does not replace known IDs or use movie matches', async () => {
    const request = vi.fn().mockResolvedValueOnce(new Response(JSON.stringify({ movie_results: [{ id: 21 }], tv_results: [] })))
    vi.stubGlobal('fetch', request)
    const lookup = createCatalogTvIdentityLookup('fixture')
    expect(await lookup({ ...film, tmdb_id: 15 })).toEqual({})
    expect(await lookup(film)).toEqual({})
    expect(request).toHaveBeenCalledTimes(1)
  })
})
it('distinguishes missing episodes from backend outages and preserves error details', () => {
  expect(playbackErrorMessage(404, undefined, { season: 2, episode: 3 })).toContain('Сезон 2, серия 3')
  expect(playbackErrorMessage(503, undefined)).toContain('временно недоступен')
  expect(playbackErrorMessage(410, undefined)).toContain('отключён')
  expect(playbackErrorMessage(404, { error: 'Нет связи' })).toBe('Нет связи')
})

// Prevent missing or ambiguous identities from returning to the curated snapshot.
it('provides unique TMDB TV identities for every childhood channel title', () => {
  const rows = JSON.parse(readFileSync(resolve(process.cwd(), '../catalog-data/childhood-channel-titles.json'), 'utf8')) as Array<{ id: number; imdb_id: string; tmdb_id: number; tmdb_type: string; source_tmdb_identity?: string }>
  expect(rows.length).toBeGreaterThan(0)
  for (const row of rows) {
    expect(row.tmdb_type, row.imdb_id).toBe('tv')
    expect(Number.isSafeInteger(row.tmdb_id) && row.tmdb_id > 0, row.imdb_id).toBe(true)
    expect(row.source_tmdb_identity, row.imdb_id).toMatch(/^https:\/\//)
  }
  expect(new Set(rows.map(row => row.tmdb_id)).size).toBe(rows.length)
  expect(new Set(rows.map(row => row.imdb_id)).size).toBe(rows.length)
  expect(new Set(rows.map(row => row.id)).size).toBe(rows.length)
})

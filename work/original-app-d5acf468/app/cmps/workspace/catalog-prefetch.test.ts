import { describe, expect, it } from 'vitest'
import type { CatalogFilters } from '../views/film/view/local-catalog'
import { canWarmCategories, canWarmConnection, categoryWarmTargets, catalogPosterAttributes, CATALOG_CACHE_LIMIT, CATALOG_CACHE_TTL } from './catalog-prefetch'

const filters: CatalogFilters = { kind: 'movie', pageNumber: 3, query: '', genre: '', actor: '', director: '' }

describe('category prefetch', () => {
  it('preloads only the first pages of the other three categories', () => {
    expect(categoryWarmTargets(filters)).toEqual(['tv', 'cartoon', 'anime'].map(kind => ({ ...filters, kind, pageNumber: 1 })))
  })
  it('does not prefetch search, private filters or non-default sorting', () => {
    for (const patch of [{ query: 'film' }, { hideWatched: true }, { personal: 'watchlist' as const }, { personal: 'favorite' as const }, { includeAdult: true }, { genre: 'Drama' },
      { genres: ['Drama'] }, { actor: 'Actor' }, { director: 'Director' }, { sort: 'shuffle' }, { sort: 'rating' },
      { decade: '1990' }, { minRating: '8' }, { beforeYear: '1990' }, { maxRuntime: '100' }]) {
      expect(canWarmCategories({ ...filters, ...patch })).toBe(false)
      expect(categoryWarmTargets({ ...filters, ...patch })).toEqual([])
    }
  })
  it('respects data saver and slow connections', () => {
    expect(canWarmConnection({ saveData: true })).toBe(false)
    expect(canWarmConnection({ effectiveType: '3g' })).toBe(false)
    expect(canWarmConnection({ downlink: 1 })).toBe(false)
    expect(canWarmConnection({ effectiveType: '4g', downlink: 5 })).toBe(true)
    expect(canWarmConnection()).toBe(true)
  })
  it('uses identical responsive image attributes for eager visible and warmed posters', () => {
    const url = 'https://image.tmdb.org/t/p/w300_and_h450_bestv2/test.jpg'
    const eager = catalogPosterAttributes(url, true)
    expect(eager.srcSet).toBe('https://image.tmdb.org/t/p/w185/test.jpg 185w, https://image.tmdb.org/t/p/w342/test.jpg 342w')
    expect(eager.sizes?.startsWith('auto,')).toBe(false)
    expect(catalogPosterAttributes(url, false).sizes).toBe('auto, ' + eager.sizes)
    expect(catalogPosterAttributes(url, true, false).srcSet).toBeUndefined()
    expect(catalogPosterAttributes('https://example.com/test.jpg', true).srcSet).toBeUndefined()
  })
  it('bounds the page cache', () => {
    expect(CATALOG_CACHE_TTL).toBe(300_000)
    expect(CATALOG_CACHE_LIMIT).toBe(20)
  })
})

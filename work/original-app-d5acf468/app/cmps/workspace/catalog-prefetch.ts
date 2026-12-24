import type { CatalogFilters } from '../views/film/view/local-catalog'

export const CATALOG_CACHE_TTL = 300_000
export const CATALOG_CACHE_LIMIT = 20
export const CATALOG_KINDS = ['movie', 'tv', 'cartoon', 'anime'] as const

// Prefetch only ordinary public category pages. No private filters, search,
// custom sorting or shuffle: their cache keys and results must stay distinct.
export function canWarmCategories(filters: CatalogFilters) {
  return CATALOG_KINDS.some(kind => kind === filters.kind) && !filters.query && !filters.genre &&
    !filters.actor && !filters.director && !filters.genres?.length &&
    (!filters.sort || filters.sort === 'default') && !filters.decade && !filters.minRating &&
    !filters.hideWatched && !filters.personal && !filters.cartoonChannel && !filters.cartoonStudio && !filters.cartoonChildhood && !filters.includeAdult && !filters.beforeYear && !filters.maxRuntime && !filters.seed
}

export function categoryWarmTargets(filters: CatalogFilters): CatalogFilters[] {
  if (!canWarmCategories(filters)) return []
  return CATALOG_KINDS.filter(kind => kind !== filters.kind)
    .map(kind => ({ ...filters, kind, pageNumber: 1 }))
}

type Connection = { saveData?: boolean; effectiveType?: string; downlink?: number }
export function canWarmConnection(connection?: Connection) {
  return !connection?.saveData && !['slow-2g', '2g', '3g'].includes(connection?.effectiveType ?? '') &&
    !(typeof connection?.downlink === 'number' && connection.downlink < 1.5)
}

export function catalogPosterAttributes(poster: string, eager: boolean, responsive = true) {
  const match = responsive ? poster.match(/^(https:\/\/(?:image|media)\.tmdb\.org\/t\/p\/|\/poster-image\/)w300_and_h450_bestv2(\/[^/?#]+)$/) : null
  return {
    srcSet: match ? `${match[1]}w185${match[2]} 185w, ${match[1]}w342${match[2]} 342w` : undefined,
    sizes: match ? `${eager ? '' : 'auto, '}(max-width: 363px) calc(100vw - 56px), (max-width: 526px) calc((100vw - 74px) / 2), 185px` : undefined,
  }
}

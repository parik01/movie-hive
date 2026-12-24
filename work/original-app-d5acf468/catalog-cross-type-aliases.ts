import type { CatalogFilm } from './app/cmps/views/film/view/local-catalog'
// Reviewed exact IMDb identities: the negative TVmaze rows represent films,
// not separate television adaptations. Keep legacy IDs for old library links.
export const crossTypeMovieAliases = [
  [-1055261, 497582, 'tt7846844'], // Enola Holmes
  [-1057287, 547016, 'tt7556122'], // The Old Guard
  [-1066539, 545609, 'tt8936646'], // Extraction
  [-1067312, 55931, 'tt0328832'], // The Animatrix
  [-1025485, 36161, 'tt0211729'], // Winnie-the-Pooh
] as const
export function applyCrossTypeMovieAliases(rows: CatalogFilm[]) {
  const byId = new Map(rows.map(row => [row.id,row]))
  for (const [oldId, targetId, imdb] of crossTypeMovieAliases) {
    const old = byId.get(oldId), target = byId.get(targetId)
    if (!old || !target || old.imdb_id !== imdb || target.imdb_id !== imdb || old.tmdb_type !== 'tv' || target.tmdb_type !== 'movie' || Number(old.release_year) !== Number(target.release_year) || target.catalog_duplicate_of) continue
    old.catalog_duplicate_of = targetId
    old.catalog_cross_type_alias = 1
    target.search_aliases = [...new Set([target.search_aliases,old.title,old.original_title,old.search_aliases].filter(Boolean))].join('|')
  }
}

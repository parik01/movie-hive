import type { IncomingMessage, ServerResponse } from 'node:http'
import { CATALOG_PAGE_SIZE, similarFilm, type CatalogFilm, type CatalogSeries, type CatalogSummary } from './app/cmps/views/film/view/local-catalog'
import { filterCatalog } from './app/utils/workspace-films'

const universes = [
  { name: 'Волшебный мир Гарри Поттера', ids: [671, 672, 673, 674, 675, 767, 12444, 12445, 259316, 338952, 338953] },
  { name: 'Во все тяжкие', ids: [-100042, 559969] },
]

function summarize(film: CatalogFilm): CatalogSummary {
  const { id, title, kind, release_year, poster_path, poster_url, vote_average } = film
  return { id, title, kind, release_year, poster_path, poster_url, vote_average }
}

export function createCatalogApi(catalog: CatalogFilm[], collectionByFilm: Record<string, number>) {
  const byId = new Map(catalog.map(film => [film.id, film]))
  const summaries = new Map(catalog.map(film => [film.id, summarize(film)]))
  const genres = [...new Set(catalog.flatMap(film => String(film.genres || '').split(', ').filter(Boolean)))]
  const movies = filterCatalog(catalog, '', 'movie', '', '')
  const movieGenres = [...new Set(movies.flatMap(film => String(film.genres || '').split(', ').filter(Boolean)))]
  const collectionMembers = new Map<number, CatalogFilm[]>()
  for (const film of catalog) {
    const group = collectionByFilm[film.id]
    if (!group) continue
    const members = collectionMembers.get(group) ?? []
    members.push(film)
    collectionMembers.set(group, members)
  }
  const universeByFilm = new Map(universes.flatMap(universe => universe.ids.map(id => [id, universe] as const)))
  function seriesFor(id: number) {
    const universe = universeByFilm.get(id)
    const collection = collectionByFilm[id]
    const members = (universe ? universe.ids.flatMap(key => byId.get(key) ?? []) : collectionMembers.get(collection) ?? [])
      .slice().sort((a, b) => Number(a.release_year) - Number(b.release_year) || a.id - b.id)
    return { universe, collection, members }
  }

  return (request: IncomingMessage, response: ServerResponse, next: () => void) => {
    const url = new URL(request.url ?? '/', 'http://localhost')
    const route = url.pathname
    if (route !== '/api/catalog' && !route.startsWith('/api/catalog/')) return next()

    const send = (value: unknown, status = 200) => {
      response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-cache' })
      response.end(JSON.stringify(value))
    }
    if (request.method !== 'GET') return send({ error: 'Method not allowed' }, 405)
    const param = (key: string, limit = 120) => (url.searchParams.get(key) ?? '').slice(0, limit)
    const id = Number(param('id'))

    switch (route) {
      case '/api/catalog': {
        const results = filterCatalog(catalog, param('q'), param('kind') || 'all', param('genre'), param('actor'))
        const lastPage = Math.max(1, Math.ceil(results.length / CATALOG_PAGE_SIZE))
        const page = Math.min(lastPage, Math.max(1, Math.floor(Number(param('page')) || 1)))
        const start = (page - 1) * CATALOG_PAGE_SIZE
        return send({
          items: results.slice(start, start + CATALOG_PAGE_SIZE).map(film => summaries.get(film.id)),
          total: results.length, allTotal: catalog.length, page, genres,
        })
      }
      case '/api/catalog/item': {
        const { universe, members } = seriesFor(id)
        const related = members.filter(item => item.id !== id).map(summarize)
        return send({ film: byId.get(id) ?? null, related, ...(universe && { universe: universe.name }) })
      }
      case '/api/catalog/series': {
        const ids = param('ids', 800).split(',').slice(0, CATALOG_PAGE_SIZE).map(Number)
        const groups = new Map<string, CatalogSeries>()
        for (const filmId of ids) {
          const { universe, collection, members } = seriesFor(filmId)
          if (members.length < 2) continue
          const key = universe ? `universe:${universe.ids[0]}` : `collection:${collection}`
          groups.set(key, { key, title: universe?.name ?? members[0].title, members: members.map(summarize) })
        }
        return send([...groups.values()])
      }
      case '/api/catalog/lookup': {
        const ids = new Set(param('ids', 800).split(',').slice(0, CATALOG_PAGE_SIZE).map(Number))
        return send([...ids].flatMap(key => {
          const item = summaries.get(key)
          return item ? [item] : []
        }))
      }
      case '/api/catalog/random/genres':
        return send(movieGenres)
      case '/api/catalog/random': {
        const references = [...new Set(param('references').split(',').map(Number))]
          .slice(0, 2).flatMap(key => byId.get(key) ?? [])
        const excluded = new Set(param('excluded', 1024).split(',').map(Number))
        const genre = param('genre')
        const candidates = filterCatalog(movies, '', 'movie', genre, '').filter(film =>
          !excluded.has(film.id) && !references.some(reference => reference.id === film.id))
        const tags = (film: CatalogFilm) => [
          ...String(film.genres).split(', ').filter(Boolean).map(value => ['genre:' + value, 2] as const),
          ...film.cast.split('|').filter(Boolean).map(value => ['actor:' + value, 3] as const),
        ]
        const profiles = references.map(reference => new Map(tags(reference)))
        const pool = profiles.length ? candidates.map(film => {
          const scores = profiles.map(profile => tags(film).reduce((sum, [tag]) => sum + (profile.get(tag) ?? 0), 0))
          return { film, score: scores.reduce((sum, score) => sum + score, 0) + Math.min(...scores) }
        }).filter(item => item.score > 0).sort((a, b) => b.score - a.score).slice(0, 24).map(item => item.film) : candidates
        const selected = pool[Math.floor(Math.random() * pool.length)]
        return send(selected ? { ...summarize(selected), genres: selected.genres } : null)
      }
      case '/api/catalog/similar': {
        const requestedKind = param('kind')
        const kind = requestedKind === 'tv' || requestedKind === 'anime' ? requestedKind : 'movie'
        const source = byId.get(id)
        const sourceGenres = String(source?.genres || param('genres', 320)).split(', ').filter(Boolean)
        const excluded = new Set(param('excluded', 1200).split(',').slice(0, 64).map(Number))
        return send(similarFilm({ tmdbId: id, kind, genres: sourceGenres }, catalog, excluded) ?? null)
      }
      default:
        return send({ error: 'Unknown route' }, 404)
    }
  }
}

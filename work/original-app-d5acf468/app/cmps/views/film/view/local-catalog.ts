import { ERA_POLICY, legacyArchivedMovieIds } from './catalog-era'
import { catalogAdditions } from './catalog-additions'
import { cinemaUniverseFor, cinemaWorldRelation } from './cinema-universes'
import { resolveStoryGroup } from './connected-stories'
import { indexedFilmIds, knownFilmSeriesFor, orderedFilmParts } from './franchise-order'
import type { FilmData, Film } from '../../../../vf/utils/films'
import { episodesFromSeasonCounts, fetchProviderEpisodes, knownSeasonCounts, mergeEpisodeLists, mergeSeasonCounts, requestedRangerSeason, isCombinedRangers, selectedRangerCounts, requestedSeriesEpisodes, type CatalogEpisode } from './episode-provider'
import { createSharedCatalogRequest } from './shared-catalog-request'

export interface CatalogSummary extends FilmData { id: number; title: string }
export interface CatalogFilm extends CatalogSummary { cast: string }
export const CATALOG_PAGE_SIZE = 48
export interface CatalogFilters {
  query: string; kind: string; genre: string; actor: string; director: string; pageNumber: number
  sort?: string; decade?: string; minRating?: string; hideWatched?: boolean; personal?: 'watchlist' | 'favorite'; theme?: string
  cartoonChannel?: string; cartoonStudio?: string; cartoonChildhood?: boolean
  genres?: string[]; includeAdult?: boolean; beforeYear?: string; maxRuntime?: string; seed?: string
}
export interface CatalogPage {
  items: CatalogSummary[]
  total: number
  allTotal: number
  page: number
  genres: string[]
  decades?: number[]
  eraPolicy?: string
  correctedQuery?: string
  personalSelection?: boolean
  cartoonOptions?: { channels: Record<string,number>; studios: Record<string,number>; childhood: number }
}
export interface CatalogDetails { film: CatalogFilm | null; related: CatalogSummary[]; universe?: string; collectionName?: string; franchiseIds?: number[]; cinematicUniverse?: { key?: string; title: string; items: (CatalogSummary & { relation?: string })[] }; connectedStories?: { key?: string; title: string; items: (CatalogSummary & { relation: string })[] } }
export interface CatalogSeries { key: string; title: string; members: CatalogSummary[]; expectedIds?: number[] }

async function catalogRequest<T>(path: string, params: Record<string, string>, signal?: AbortSignal): Promise<T> {
  const response = await fetch(`/api/catalog${path}?${new URLSearchParams(params)}`, { signal })
  if (!response.ok) throw new Error('Catalog unavailable')
  return await response.json() as T
}
const sharedPages = createSharedCatalogRequest<string, CatalogPage>()
let serverEraPolicy: boolean | undefined
export async function loadCatalogPage(filters: CatalogFilters, signal?: AbortSignal, excluded: number[] = [], included: number[] = []) {
  // A shelf of chosen titles is sent as a list, whatever their category.
  const chosen = !!(filters.personal || filters.theme)
  const globalSearch = !!(filters.actor.trim() || filters.director.trim()) || !!filters.theme || (!!filters.query.trim() && !filters.personal)
  const params = new URLSearchParams({
    q: filters.query, kind: globalSearch ? 'all' : filters.kind, genre: globalSearch ? '' : filters.genre, actor: filters.actor, director: filters.director, page: String(filters.pageNumber),
    sort: filters.sort ?? '', decade: filters.decade ?? '', minRating: filters.minRating ?? '',
  })
  for (const genre of globalSearch ? [] : filters.genres ?? []) params.append('genres', genre)
  if (filters.includeAdult) params.set('adult', '1')
  if (filters.beforeYear) params.set('beforeYear', filters.beforeYear)
  if (filters.maxRuntime) params.set('maxRuntime', filters.maxRuntime)
  if (filters.seed) params.set('seed', filters.seed)
  if(!globalSearch&&filters.kind==='cartoon'){
    if(filters.cartoonChannel)params.set('cartoonChannel',filters.cartoonChannel)
    if(filters.cartoonStudio)params.set('cartoonStudio',filters.cartoonStudio)
    if(filters.cartoonChildhood)params.set('cartoonChildhood','1')
  }
  if (chosen) params.set('selection', 'personal')
  const url = `/api/catalog?${params}`
  const body = chosen ? JSON.stringify(included) : excluded.length ? JSON.stringify(excluded) : undefined
  // Include the full POST body so distinct personal filters never share a response.
  return sharedPages(JSON.stringify([url, body]), async transportSignal => {
    if (chosen) {
      const response = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(included), signal: transportSignal })
      if (!response.ok) throw new Error('Personal catalog unavailable')
      const result = await response.json() as CatalogPage
      if (!result.personalSelection) throw new Error('Personal catalog unsupported')
      return result
    }
    const request = async (ids: number[]) => {
      const response = await fetch(url, ids.length ? {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(ids), signal: transportSignal,
      } : { signal: transportSignal })
      if (!response.ok) throw new Error('Catalog unavailable')
      return await response.json() as CatalogPage
    }
    const needsLegacyExclusion = globalSearch || filters.kind === 'all' || filters.kind === 'movie' || !filters.kind
    const legacyIds = [...new Set([...excluded, ...legacyArchivedMovieIds])]
    const usedLegacy = needsLegacyExclusion && serverEraPolicy === false
    let result = await request(usedLegacy ? legacyIds : excluded)
    serverEraPolicy = result.eraPolicy === ERA_POLICY
    if (!serverEraPolicy && needsLegacyExclusion && !usedLegacy) result = await request(legacyIds)
    // Legacy server applies POST exclusions before pagination, preserving page sizes and filtered counts.
    if (result.eraPolicy !== ERA_POLICY) return { ...result, allTotal: Math.max(0, result.allTotal - legacyArchivedMovieIds.length) }
    return result
  }, signal)
}
const detailsCache = new Map<number, { value: CatalogDetails; expires: number }>()
const sharedDetails = createSharedCatalogRequest<number, CatalogDetails>((id, value) => {
  if (!value.film) return
  detailsCache.delete(id)
  detailsCache.set(id, { value, expires: Date.now() + 120_000 })
  if (detailsCache.size > 48) detailsCache.delete(detailsCache.keys().next().value!)
})

export function getCachedCatalogDetails(id: number) {
  const cached = detailsCache.get(id)
  if (!cached) return undefined
  detailsCache.delete(id)
  if (cached.expires <= Date.now()) return undefined
  detailsCache.set(id, cached)
  return cached.value
}

export async function loadCatalogBasic(id:number,signal?:AbortSignal) {
  return catalogRequest<CatalogDetails>('/item',{id:String(id),basic:'1'},signal)
}

const coreDetailsCache = new Map<number, {value:CatalogDetails;expires:number}>()
const sharedCore = createSharedCatalogRequest<number,CatalogDetails>((id,value)=>{
  if(!value.film)return
  if(coreDetailsCache.size>=64)coreDetailsCache.delete(coreDetailsCache.keys().next().value!)
  coreDetailsCache.set(id,{value,expires:Date.now()+120_000})
})
let coreFetch=globalThis.fetch
export async function loadCatalogCore(id:number,signal?:AbortSignal):Promise<CatalogDetails>{
  signal?.throwIfAborted()
  if(coreFetch!==globalThis.fetch){coreDetailsCache.clear();coreFetch=globalThis.fetch}
  const cached=coreDetailsCache.get(id)
  if(cached&&cached.expires>Date.now())return cached.value
  return sharedCore(id,transport=>catalogRequest<CatalogDetails>('/item',{id:String(id)},transport),signal)
}

export async function loadCatalogDetails(id: number, signal?: AbortSignal): Promise<CatalogDetails> {
  signal?.throwIfAborted()
  const cached = getCachedCatalogDetails(id)
  if (cached) return cached
  return sharedDetails(id, async transportSignal => {
    const details = {...await loadCatalogCore(id,transportSignal)}
    if (!details.film) details.film = catalogAdditions.find(item => item.id === id) ?? null
    if (!details.film) return details
    const canonicalId = details.film.id
    const isTv = details.film.tmdb_type === 'tv' || (details.film.tmdb_type !== 'movie' && (details.film.kind === 'tv' || details.film.kind === 'anime'))
    const group = isTv ? undefined : knownFilmSeriesFor(canonicalId)
    const world = cinemaUniverseFor(canonicalId, details.film.imdb_id, isTv ? 'tv' : 'movie', details.film.tmdb_id, details.film.tvmaze_id)
    const ids: readonly number[] | undefined = isTv ? undefined : group?.ids ?? await indexedFilmIds(canonicalId).catch(() => undefined)
    transportSignal.throwIfAborted()
    const candidates = new Map([...details.related, ...(details.cinematicUniverse?.items??[])].map(item => [item.id, item]))
    const wanted = [...new Set([...(ids ?? []), ...(!details.cinematicUniverse ? [...(world?.ids ?? []), ...(world?.seriesIds ?? [])] : [])])].filter(part => part !== canonicalId && !candidates.has(part))
    try {
      const pages = await Promise.all(Array.from({ length: Math.ceil(wanted.length / CATALOG_PAGE_SIZE) }, (_, index) =>
        lookupCatalog(wanted.slice(index * CATALOG_PAGE_SIZE, (index + 1) * CATALOG_PAGE_SIZE).join(','), AbortSignal.any([transportSignal, AbortSignal.timeout(5000)]), false)))
      for (const item of pages.flat()) if (wanted.includes(item.id)) candidates.set(item.id, item)
    } catch { transportSignal.throwIfAborted() }
    const imdbIds = (details.cinematicUniverse ? [] : world?.imdbIds ?? []).filter(imdb => imdb !== details.film?.imdb_id && ![...candidates.values()].some(item => item.imdb_id === imdb))
    if (imdbIds.length) {
      try {
        const response = await fetch('/api/catalog/import-match', { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(imdbIds.map(imdb => ({ imdb }))), signal:AbortSignal.any([transportSignal, AbortSignal.timeout(5000)]) })
        if (response.ok) {
          const matches = await response.json() as CatalogSummary[][]
          for (const item of matches.flat()) if (item && Number.isSafeInteger(item.id) && typeof item.imdb_id === 'string' && imdbIds.includes(item.imdb_id)) candidates.set(item.id, item)
        }
      } catch { transportSignal.throwIfAborted() }
    }
    // Prefer records returned by the catalog over client-side gap fillers.
    for (const item of catalogAdditions) {
      if (!wanted.includes(item.id) || sameCatalogIdentity(item, details.film) || [...candidates.values()].some(found => sameCatalogIdentity(found, item))) continue
      candidates.set(item.id, item)
    }
    const legacyUniverse = details.universe
    const related = isTv ? [] : orderedFilmParts([...candidates.values()].filter(item => item.id !== canonicalId && item.tmdb_type !== 'tv' && item.kind !== 'tv' && (group || legacyUniverse
      ? !!ids?.includes(item.id)
      : details.related.some(old => old.id === item.id) || !!ids?.includes(item.id))), group?.ids)
    const universeItems = details.cinematicUniverse?.items ?? orderedFilmParts([...candidates.values()].filter(item => !sameCatalogIdentity(item, details.film!) && (
      !!world && cinemaUniverseFor(item.id, item.imdb_id, item.tmdb_type === 'tv' || item.kind === 'tv' ? 'tv' : item.tmdb_type, item.tmdb_id, item.tvmaze_id)?.key === world.key || !!legacyUniverse && details.related.some(old => old.id === item.id))))
    const connected = await resolveStoryGroup(details.film, async (ids, signal) => {
      const real = await lookupCatalog(ids, signal, false)
      const wanted = new Set(ids.split(',').map(Number))
      const resolved = [...real, ...[...candidates.values()].filter(item => wanted.has(item.id) && !real.some(found => sameCatalogIdentity(found, item)))]
      return resolved
    }, AbortSignal.any([transportSignal, AbortSignal.timeout(6000)]), [...candidates.values()]).catch(() => undefined)
    transportSignal.throwIfAborted()
    const sameWorld = !!connected && connected.key === world?.key
    const relationById = new Map(sameWorld ? connected!.items.map(item => [item.id, item.relation] as const) : [])
    const combinedWorldItems = orderedFilmParts([...universeItems, ...(sameWorld ? connected!.items : [])]).filter((item,index,all) => !sameCatalogIdentity(item, details.film!) && all.findIndex(other => sameCatalogIdentity(item,other)) === index).map(item => ({ ...item, ...((relationById.get(item.id)||cinemaWorldRelation(item.imdb_id)) && { relation: relationById.get(item.id)||cinemaWorldRelation(item.imdb_id) }) }))
    const separateStory = !sameWorld && connected?.items.length ? connected : undefined
    // Preserve server-provided TV links without counting them as film installments.
    const fallbackStory = !world && !legacyUniverse && isTv && details.related.length ? { title: details.collectionName || 'Связанные произведения', items: details.related.filter(item => item.id !== canonicalId).map(item => ({ ...item, relation: 'Связанное произведение' })) } : undefined
    return { ...details, related, universe: undefined, ...((separateStory || fallbackStory) && { connectedStories: separateStory || fallbackStory }), ...((ids || related.length) && { franchiseIds: [...new Set([canonicalId, ...(ids ?? []), ...related.map(item => item.id)])] }), ...(group && { collectionName: group.title }),
      ...((details.cinematicUniverse || world || legacyUniverse) && { cinematicUniverse: { ...(details.cinematicUniverse?.key || world?.key ? {key:details.cinematicUniverse?.key ?? world?.key} : {}), title: details.cinematicUniverse?.title ?? world?.title ?? legacyUniverse!, items: combinedWorldItems } }) }

  }, signal)
}
function sameCatalogIdentity(a: CatalogSummary, b: CatalogSummary) {
  return a.id === b.id || (!!a.imdb_id && a.imdb_id === b.imdb_id) || (!!a.tmdb_id && a.tmdb_id === b.tmdb_id && !!a.tmdb_type && a.tmdb_type === b.tmdb_type)
}
export async function lookupCatalog(ids: string, signal: AbortSignal, includeFallback = true) {
  const items = await catalogRequest<CatalogSummary[]>('/lookup', { ids }, signal)
  if (!includeFallback) return items
  const wanted = new Set(ids.split(',').map(Number))
  return [...items, ...catalogAdditions.filter(item => wanted.has(item.id) && !items.some(found => sameCatalogIdentity(found, item)))]
}
export async function loadCatalogSeries(ids: number[], signal: AbortSignal) {
  const existing = await catalogRequest<CatalogSeries[]>('/series', { ids: ids.join(',') }, signal)
  const groups = new Map<string, { ids: readonly number[]; title?: string; explicit: boolean }>()
  await Promise.all(ids.map(async id => {
    const known = knownFilmSeriesFor(id)
    const parts = known?.ids ?? await indexedFilmIds(id).catch(() => undefined)
    if (!parts || parts.length < 2) return
    const key = known ? 'series:' + known.key : 'index:' + Math.min(...parts)
    groups.set(key, { ids: parts, title: known?.title, explicit: !!known })
  }))
  signal.throwIfAborted()
  if (!groups.size) return existing
  const knownItems = new Map(existing.flatMap(group => group.members.map(item => [item.id, item] as const)))
  const missing = [...new Set([...groups.values()].flatMap(group => group.ids))].filter(id => !knownItems.has(id))
  try {
    // Bounded batches rather than a request per movie.
    for (let i = 0; i < missing.length; i += CATALOG_PAGE_SIZE) {
      const items = await lookupCatalog(missing.slice(i, i + CATALOG_PAGE_SIZE).join(','), AbortSignal.any([signal, AbortSignal.timeout(5000)]))
      for (const item of items) knownItems.set(item.id, item)
    }
  } catch { signal.throwIfAborted() }
  const result = [...existing]
  for (const [key, group] of groups) {
    const members = orderedFilmParts(group.ids.flatMap(id => knownItems.get(id) ?? []), group.explicit ? group.ids : undefined)
    if (!members.length) continue
    const overlaps = result.filter(series => !series.key.startsWith('universe:') && series.members.some(item => group.ids.includes(item.id)))
    const matching = overlaps.find(series => series.key === key || series.members.every(item => group.ids.includes(item.id)))
    // Preserve additional confirmed server members (e.g. newly indexed sequels).
    const combined = group.explicit ? members : orderedFilmParts([...members, ...overlaps.flatMap(series => series.members)])
    for (const overlap of overlaps) {
      if (overlap.key.startsWith('universe:') && !group.explicit) continue
      const position = result.indexOf(overlap)
      if (position >= 0) result.splice(position, 1)
    }
    result.push({ key: matching?.key ?? key, title: group.title ?? matching?.title ?? combined[0].title, members: combined, expectedIds: [...new Set([...group.ids, ...combined.map(item => item.id)])] })
  }
  return result
}
type EpisodeMetadata = { seasonCounts?: string; tvmazeId?: number }
export function catalogEpisodeSnapshot(id:number,imdbId?:string,metadata?:EpisodeMetadata){
  const ranger=requestedRangerSeason(imdbId)
  const combined=isCombinedRangers(id,imdbId,metadata?.tvmazeId)
  const rows=episodesFromSeasonCounts(combined?selectedRangerCounts:ranger?knownSeasonCounts(id,imdbId):mergeSeasonCounts(metadata?.seasonCounts,knownSeasonCounts(id,imdbId)))
  return requestedSeriesEpisodes(id,imdbId,rows.filter(e=>!ranger||(e.season===1&&e.episode<=ranger[1])),metadata?.tvmazeId)
}
type EpisodeReply={payload:CatalogEpisode[];legacy:boolean}
const episodeResponseCache=new Map<number,{value:EpisodeReply;expires:number}>()
const sharedEpisodeResponse=createSharedCatalogRequest<number,EpisodeReply>((id,value)=>{
  if(value.legacy||!value.payload.length)return
  if(episodeResponseCache.size>=64)episodeResponseCache.delete(episodeResponseCache.keys().next().value!)
  episodeResponseCache.set(id,{value,expires:Date.now()+90_000})
})
let episodeFetch=globalThis.fetch
export function invalidateCatalogEpisodes(id:number){episodeResponseCache.delete(id)}
async function readEpisodeResponse(id:number,signal:AbortSignal){
  signal.throwIfAborted()
  if(episodeFetch!==globalThis.fetch){episodeResponseCache.clear();episodeFetch=globalThis.fetch}
  const cached=episodeResponseCache.get(id)
  if(cached&&cached.expires>Date.now())return cached.value
  return sharedEpisodeResponse(id,async transport=>{
    const response=await fetch(`/api/catalog/episodes?id=${encodeURIComponent(id)}`,{signal:AbortSignal.any([transport,AbortSignal.timeout(10_000)])})
    if(!response.ok)throw new Error('Episode data unavailable')
    const payload=await response.json()
    if(!Array.isArray(payload))throw new Error('Invalid episode data')
    return {payload,legacy:response.headers.get('X-Movie-Hive-Catalog')==='legacy-vps'}
  },signal)
}
export async function loadCatalogEpisodes(id: number, imdbId: string | undefined, signal: AbortSignal, metadata?: EpisodeMetadata): Promise<CatalogEpisode[]> {
  const ranger=requestedRangerSeason(imdbId)
  const snapshot=catalogEpisodeSnapshot(id,imdbId,metadata)
  let catalog: CatalogEpisode[] = []
  let failed: unknown
  let legacy = false
  try {
    const received=await readEpisodeResponse(id,signal)
    legacy=received.legacy
    const payload=received.payload
    // Legacy combined records must not leak unrelated Ranger seasons.
    catalog = ranger
      ? mergeEpisodeLists(payload.filter(e=>e?.season===(legacy?ranger[0]:1)&&e.episode<=ranger[1]).map(e=>({...e,season:1})))
      : mergeEpisodeLists(payload)
  } catch (error) { signal.throwIfAborted(); failed = error }
  // The server normally reconciles providers; on old/unavailable APIs or a
  // partial response against known counts, independently recover missing data.
  const catalogKeys = new Set(catalog.map(item=>item.season+':'+item.episode))
  const incomplete = snapshot.some(item=>!catalogKeys.has(item.season+':'+item.episode))
  if ((!catalog.length || incomplete || legacy) && !(id <= -2000000 && !metadata?.tvmazeId && snapshot.length)) {
    try {
      const provider = await fetchProviderEpisodes(id, imdbId, AbortSignal.any([signal, AbortSignal.timeout(8000)]), metadata?.tvmazeId)
      catalog = mergeEpisodeLists(catalog, provider)
    } catch (error) { signal.throwIfAborted(); failed ??= error }
  }
  signal.throwIfAborted()
  const result = requestedSeriesEpisodes(id,imdbId,mergeEpisodeLists(snapshot, catalog).filter(e=>!ranger||(e.season===1&&e.episode<=ranger[1])),metadata?.tvmazeId)
  if (!result.length && failed) throw failed
  return result
}
export function drawCatalogFilm(genre: string, references: number[], excluded: number[], signal: AbortSignal) {
  return catalogRequest<CatalogSummary | null>('/random', {
    genre, references: references.join(','), excluded: [...new Set([...legacyArchivedMovieIds, ...excluded.slice(-64)])].join(','),
  }, signal)
}
export function loadRandomFilmGenres(signal: AbortSignal) {
  return catalogRequest<string[]>('/random/genres', {}, signal)
}
export function loadSimilarFilm(film: Film, excluded: Set<number>, signal: AbortSignal) {
  return catalogRequest<CatalogFilm | null>('/similar', {
    id: String(film.tmdbId), kind: film.kind, genres: film.genres?.join(', ') ?? '',
    excluded: [...new Set([...legacyArchivedMovieIds, ...[...excluded].slice(-15)])].join(','),
  }, signal)
}

export async function loadSimilarShelf(film: Film, excluded: Set<number>, signal: AbortSignal) {
  const genres = film.genres ?? []
  if (!genres.length) return []
  try {
    const shelf = await catalogRequest<unknown>('/similar',{id:String(film.tmdbId),mode:'shelf',kind:film.kind,excluded:[...excluded].slice(0,64).join(',')},AbortSignal.any([signal,AbortSignal.timeout(5000)]))
    if(Array.isArray(shelf))return shelf.filter((item):item is CatalogSummary=>item&&Number.isSafeInteger(item.id)&&item.id!==film.tmdbId&&!excluded.has(item.id)).slice(0,6)
  }catch{signal.throwIfAborted()}
  // Old backend compatibility until its metadata endpoint is updated.
  const pages = await Promise.all(genres.slice(0, 2).map(genre => loadCatalogPage({
    query: '', kind: film.kind, genre, actor: '', director: '', pageNumber: 1, sort: 'popular',
  }, signal)))
  const candidates = new Map<number, { item: CatalogSummary; matched: Set<string> }>()
  for (const [index, page] of pages.entries()) for (const item of page.items) {
    if (item.id === film.tmdbId || excluded.has(item.id)) continue
    const candidate = candidates.get(item.id) ?? { item, matched: new Set<string>() }
    candidate.matched.add(genres[index])
    for (const genre of String(item.genres ?? '').split(', ')) if (genres.includes(genre)) candidate.matched.add(genre)
    candidates.set(item.id, candidate)
  }
  return [...candidates.values()].sort((a, b) => b.matched.size - a.matched.size).slice(0, 6).map(({ item }) => item)
}
export function similarFilm(film: Pick<Film, 'tmdbId' | 'genres'> & Partial<Pick<Film, 'kind'>>, catalog: CatalogFilm[], excluded = new Set<number>(), random = Math.random) {
  const source = catalog.find(item => item.id === film.tmdbId)
  const actors = new Set(source?.cast.split('|').filter(Boolean) ?? [])
  const genres = new Set(film.genres ?? [])
  const kind = film.kind || source?.kind || 'movie'
  const ranked = catalog.filter(item => item.id !== film.tmdbId && !excluded.has(item.id) && (item.kind || 'movie') === kind).map(item => {
    const sharedGenres = String(item.genres).split(', ').filter(genre => genres.has(genre)).length
    const sharedActors = item.cast.split('|').filter(actor => actors.has(actor)).length
    return { item, score: sharedGenres * 2 + sharedActors * 3 }
  }).filter(item => item.score > 0).sort((a, b) => b.score - a.score).slice(0, 16)
  if (!ranked.length) return
  return ranked[Math.min(ranked.length - 1, Math.floor(random() * ranked.length))].item
}

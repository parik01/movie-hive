import { createCatalogCreditsLookup } from './catalog-credits'
import { createCatalogTvIdentityLookup } from './catalog-tv-identity'
import { choosePlot, cleanPlot, isRussianPlot } from './catalog-plot'
import { rankRelatedTitles } from './app/cmps/views/film/view/catalog-similarity'
import { moodGenres } from './choice-games'
import { createFuzzySearch, searchWords } from './catalog-fuzzy'
import { createPersonCreditsLookup, personCreditKeys } from './catalog-person-credits'
import { cartoonTags, cartoonGenreLabels, cartoonChannelLabels, cartoonStudioLabels } from './app/cmps/views/film/view/cartoon-filters'
import { cinemaUniverses, cinemaUniverseFor, cinemaWorldRelation, matchesCinemaUniverse } from './app/cmps/views/film/view/cinema-universes'
import { narutoMovieMalIds } from './app/cmps/views/film/view/naruto-movies'
import { compareByRating, currentPopularityScore, compareByPopularity, rankDiscoveryGroup } from './app/cmps/views/film/view/catalog-ranking'
import { ERA_POLICY, publicMovieVisible, publicRussianAudioVisible, publicAnimationVisible } from './app/cmps/views/film/view/catalog-era'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { CATALOG_PAGE_SIZE, similarFilm, type CatalogFilm, type CatalogSeries, type CatalogSummary } from './app/cmps/views/film/view/local-catalog'
import { alternateCatalogQuery, createCatalogFilter, filterCatalog, normalizePersonName } from './app/utils/workspace-films'
import { episodesFromSeasonCounts, fetchProviderEpisodes, knownSeasonCounts, mergeEpisodeLists, mergeSeasonCounts, requestedRangerSeason, isCombinedRangers, selectedRangerCounts, requestedSeriesEpisodes, type CatalogEpisode } from './app/cmps/views/film/view/episode-provider'

import { knownFilmSeriesFor, orderedFilmParts } from './app/cmps/views/film/view/franchise-order'
import { isLegacyCatalogEntry, legacyFilmGroupFor, relatedAnthologyIds } from './app/cmps/views/film/view/legacy-film-groups'

const universes = [
  { name: 'Паучьи вселенные', ids: [324857, 569094] },
  { name: 'Волшебный мир Гарри Поттера', ids: [671, 672, 673, 674, 675, 767, 12444, 12445, 259316, 338952, 338953] },
  { name: 'Во все тяжкие', ids: [-100042, 559969] },
]

function summarize(film: CatalogFilm): CatalogSummary {
  const { id, title, kind, release_year, release_date, poster_path, poster_url, vote_average, vote_count, tmdb_type, tmdb_id, genres } = film
  return { id, title, kind, release_year, release_date, poster_path, poster_url, vote_average, vote_count, tmdb_type, tmdb_id, genres, ...(film.cast && {cast:film.cast.split('|').slice(0,8).join('|')}), ...(film.director && {director:film.director}), ...(film.imdb_id && { imdb_id: film.imdb_id }), ...(film.tvmaze_id && { tvmaze_id: film.tvmaze_id }) }
}

const matchTitle = (title: string) => title.normalize('NFKC').toLocaleLowerCase('ru').replace(/ё/g, 'е').replace(/[^\p{L}\p{N}]+/gu, ' ').trim()

async function readImportQueries(request: IncomingMessage): Promise<Record<string, unknown>[]> {
  let body = ''
  request.setEncoding('utf8')
  for await (const chunk of request) {
    body += chunk
    if (body.length > 64_000) throw new Error('Import query too large')
  }
  const value: unknown = JSON.parse(body)
  if (!Array.isArray(value) || value.length > 96 || value.some(item => !item || typeof item !== 'object' || Array.isArray(item))) throw new Error('Invalid import query')
  return value as Record<string, unknown>[]
}

function adultTitle(film: CatalogFilm) {
  return /^(true|1)$/i.test(String(film.adult ?? '')) || String(film.genres ?? '').split(', ').includes('Adult')
}

function catalogYear(film: CatalogFilm) {
  const year = Number(film.release_year)
  return Number.isInteger(year) && year >= 1880 && year < 2100 ? year : 0
}

function catalogPopularity(film: CatalogFilm) {
  const popularity = Number(film.popularity)
  return Number.isFinite(popularity) ? Math.max(0, popularity) : 0
}

function compareNewest(first: CatalogFilm, second: CatalogFilm) {
  return catalogYear(second) - catalogYear(first) ||
    (second.release_date ?? '').localeCompare(first.release_date ?? '') ||
    catalogPopularity(second) - catalogPopularity(first) || first.id - second.id
}

function shuffleKey(id: number, seed: number) {
  let key = Math.imul((id ^ seed) >>> 0, 0x45d9f3b)
  key = Math.imul(key ^ (key >>> 16), 0x45d9f3b)
  return (key ^ (key >>> 16)) >>> 0
}

function escapeMeta(value: string) {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
}

function filmPreview(film: CatalogFilm | undefined) {
  const base = 'https://movie-hive-gamma.vercel.app'
  const href = film ? `${base}/film/${film.id}` : base
  const title = film ? [film.title, film.release_year ? `(${film.release_year})` : ''].filter(Boolean).join(' ') : 'Что смотреть будем?'
  const description = String(film?.overview || film?.tagline || 'Каталог фильмов, сериалов и аниме Movie Hive').replace(/\s+/g, ' ').slice(0, 300)
  const poster = String(film?.poster_url || film?.poster_path || '')
  const image = /^https:\/\//i.test(poster) ? poster : /^\/(?!\/)[a-z0-9_./-]+$/i.test(poster) ? `https://image.tmdb.org/t/p/w500${poster}` : `${base}/og.jpg`
  const tags = { 'og:type': 'website', 'og:title': title, 'og:description': description, 'og:url': href, 'og:image': image, 'og:locale': 'ru_RU' }
  return `<!doctype html><html lang="ru"><head><meta charset="utf-8"><title>${escapeMeta(title)}</title><link rel="canonical" href="${href}">${Object.entries(tags).map(([key, value]) => `<meta property="${key}" content="${escapeMeta(value)}">`).join('')}<meta name="twitter:card" content="summary_large_image"></head><body><a href="${href}">${escapeMeta(title)}</a></body></html>`
}

interface TonightChoice { kind: string; minutes: number; mood: string; seed: number; only?: Set<number>; excluded: Set<number> }
async function readTonight(request: IncomingMessage): Promise<TonightChoice> {
  let body = ''
  request.setEncoding('utf8')
  for await (const chunk of request) {
    body += chunk
    if (body.length > 256_000) throw new Error('Request too large')
  }
  const data = JSON.parse(body) as Record<string, unknown> | null
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('Invalid request')
  const ids = (value: unknown) => new Set(Array.isArray(value) ? value.filter((id): id is number => Number.isSafeInteger(id)).slice(0, 20_000) : [])
  return {
    kind: ['movie', 'tv', 'cartoon', 'anime'].includes(String(data.kind)) ? String(data.kind) : 'movie',
    minutes: [45, 95, 130].includes(Number(data.minutes)) ? Number(data.minutes) : 0,
    mood: Object.hasOwn(moodGenres, String(data.mood)) ? String(data.mood) : '',
    seed: Number(data.seed) >>> 0, excluded: ids(data.excluded), ...(Array.isArray(data.only) && { only: ids(data.only) }),
  }
}
/** Three well-rated titles for one evening. A personal list is used as it is, without the rating threshold. */
export function pickTonight(catalog: CatalogFilm[], { kind, minutes, mood, seed, only, excluded }: TonightChoice, count = 3) {
  const wanted = moodGenres[mood]
  const today = new Date().toISOString().slice(0, 10)
  const suitable = catalog.filter(film => {
    if (excluded.has(film.id) || adultTitle(film) || only && !only.has(film.id) || !only && film.kind !== kind) return false
    if (!only && (Number(film.vote_average) < 6.6 || Number(film.vote_count) < 150)) return false
    if (String(film.release_date || '') > today) return false
    const runtime = Number(film.runtime)
    if (minutes && !(runtime > 0 && runtime <= minutes)) return false
    return !wanted || wanted.some(genre => String(film.genres || '').split(', ').includes(genre))
  })
  const pool = only ? suitable : suitable.sort(compareByPopularity).slice(0, 400)
  return pool.sort((a, b) => shuffleKey(a.id, seed) - shuffleKey(b.id, seed) || a.id - b.id).slice(0, count)
}

async function excludedCatalogIds(request: IncomingMessage) {
  let body = ''
  for await (const chunk of request) {
    body += chunk.toString()
    if (body.length > 256_000) throw new Error('Catalog query too large')
  }
  const ids: unknown = JSON.parse(body)
  if (!Array.isArray(ids) || !ids.every(Number.isSafeInteger)) throw new Error('Invalid catalog query')
  return new Set<number>(ids)
}

export function createCatalogApi(catalog: CatalogFilm[], collectionByFilm: Record<string, number>, hiveOnly: CatalogFilm[] = []) {
  const visible = (film: CatalogFilm) => !film.catalog_duplicate_of && publicMovieVisible(film)
  const publicCatalog = catalog.every(visible) ? catalog : catalog.filter(visible)
  const decades = [...new Set(publicCatalog.map(film => Math.floor(Number(film.release_year) / 10) * 10)
    .filter(year => Number.isInteger(year) && year >= 1880))].sort((a, b) => b - a)
  const episodeCache = new Map<number, { expires: number; request: Promise<CatalogEpisode[]> }>()
  function loadEpisodes(film: CatalogFilm): Promise<CatalogEpisode[]> {
    const imdb = String(film.imdb_id ?? '')
    const tvmazeId = Number(film.tvmaze_id)
    const ranger = requestedRangerSeason(imdb)
    const combined = isCombinedRangers(film.id,imdb,tvmazeId)
    const snapshot = episodesFromSeasonCounts(combined?selectedRangerCounts:ranger?knownSeasonCounts(film.id,imdb):mergeSeasonCounts(film.tmdb_seasons, knownSeasonCounts(film.id,imdb)))
    // Shikimori counts episodes per anime entry, not per TMDB season.
    // Do not combine their incompatible numbering if we already have a snapshot.
    if (film.id <= -2000000 && !tvmazeId && snapshot.length && (film.id!==-2061469 || process.env.MOVIE_HIVE_BUILD_AUDIT==='1')) return Promise.resolve(snapshot)
    const cached = episodeCache.get(film.id)
    if (cached && cached.expires > Date.now()) return cached.request
    const record = { expires: Date.now() + 3_600_000, request: Promise.resolve(snapshot) }
    record.request = fetchProviderEpisodes(film.id, imdb, AbortSignal.timeout(8000), tvmazeId)
      .then(provider => {
        if (!provider.length) record.expires = Date.now() + 60_000
        return requestedSeriesEpisodes(film.id,imdb,mergeEpisodeLists(snapshot, provider).filter(e=>!ranger||(e.season===1&&e.episode<=ranger[1])),tvmazeId)
      }).catch(error => {
        // Retry unavailable providers later; never discard a valid local snapshot.
        if (episodeCache.get(film.id) === record) episodeCache.delete(film.id)
        if (snapshot.length) return snapshot
        throw error
      })
    if (episodeCache.size >= 500) episodeCache.delete(episodeCache.keys().next().value!)
    episodeCache.set(film.id, record)
    return record.request
  }
  const loadCredits=createCatalogCreditsLookup(process.env.MOVIE_HIVE_TMDB_TOKEN)
  const loadTvIdentity=createCatalogTvIdentityLookup(process.env.MOVIE_HIVE_TMDB_TOKEN)
  const extraDetails = new Map<number,{expires:number;task:Promise<Partial<CatalogFilm>>}>()
  function loadExtra(film: CatalogFilm): Promise<Partial<CatalogFilm>> {
    const existing = extraDetails.get(film.id)
    if (existing&&existing.expires>Date.now()) return existing.task
    const task = (async (): Promise<Partial<CatalogFilm>> => {
      if (film.tmdb_type === 'tv' && (Number(film.tvmaze_id)>0 || film.id <= -1000000 && film.id > -2000000)) {
        const showId = Number(film.tvmaze_id) || -1000000 - film.id
        const response = await fetch(`https://api.tvmaze.com/shows/${showId}?embed[]=cast&embed[]=akas`, { signal: AbortSignal.timeout(8000) })
        if (!response.ok) throw new Error('TVmaze unavailable')
        const show = await response.json() as { id?:number; externals?:{imdb?:string}; summary?:string; runtime?: number; averageRuntime?: number; _embedded?: { cast?: { person?: { name?: string; image?: { medium?: string } } }[]; akas?: { name: string; country?: { code?: string } }[] } }
        if(show.id!==showId || (film.imdb_id&&show.externals?.imdb&&film.imdb_id!==show.externals.imdb)) return {}
        const cast = (show._embedded?.cast ?? []).flatMap(item => item.person?.name ? [item.person] : []).slice(0, 8)
        const photos = Object.fromEntries(cast.flatMap(person => person.name && person.image?.medium ? [[person.name, person.image.medium]] : []))
        const title = show._embedded?.akas?.find(aka => aka.country?.code === 'RU')?.name
        const runtime = show.averageRuntime || show.runtime
        return { ...(title && ![526,1292].includes(showId) && { title }), ...(runtime && { runtime }), ...(!cleanPlot(film.overview)&&cleanPlot(show.summary)&&{overview:cleanPlot(show.summary),source_tvmaze:'https://www.tvmaze.com/shows/'+showId,source_metadata_license:'CC BY-SA 4.0'}), ...(cast.length && { cast: cast.map(person => person.name).join('|'), people_photos: JSON.stringify(photos) }) }
      }
      if (film.kind === 'anime' && film.id <= -2000000) {
        const animeId = -2000000 - film.id
        const response = await fetch(`https://shikimori.one/api/animes/${animeId}`, {
          headers: { 'User-Agent': 'MovieHive local catalog' }, signal: AbortSignal.timeout(8000),
        })
        if (!response.ok) throw new Error('Shikimori unavailable')
        const anime = await response.json() as { russian?: string; description?: string; duration?: number; videos?: { kind?: string; url?: string }[] }
        const overview = anime.description?.replace(/\[(?:\/)?(?:character|person|anime|manga|url|spoiler|b|i|s|u|quote|color|size)[^\]]*\]/gi, '').replace(/\[[^\]]*[\u3040-\u30ff\u4e00-\u9fff][^\]]*\]/g, '').trim()
        const trailer = anime.videos?.find(video => video.url && ['trailer', 'pv', 'teaser'].includes(video.kind ?? ''))?.url
        return { ...(anime.russian && { title: anime.russian }), ...(anime.duration && { runtime: anime.duration }), ...(trailer && { trailer_url: trailer }), ...(cleanPlot(overview) && { overview: choosePlot(overview, film.overview), source_wikipedia: '' }) }
      }
      const token = process.env.MOVIE_HIVE_TMDB_TOKEN
      let tmdbId = Number(film.tmdb_id)
      const imdb=String(film.imdb_id||'')
      const kind=film.tmdb_type==='tv'?'tv':'movie'
      if(token&&!(tmdbId>0)&&/^tt\d+$/.test(imdb)){
        const result=await fetch('https://api.themoviedb.org/3/find/'+imdb+'?external_source=imdb_id&language=ru-RU',{headers:{Authorization:'Bearer '+token},signal:AbortSignal.timeout(4000)})
        if(result.ok){const found=await result.json() as {movie_results?:{id:number;release_date?:string}[];tv_results?:{id:number;first_air_date?:string}[]};const rows=kind==='movie'?found.movie_results:found.tv_results;const exact=rows?.filter(row=>Number((('release_date' in row?row.release_date:row.first_air_date)??'').slice(0,4))===Number(film.release_year));if(exact?.length===1)tmdbId=exact[0].id}
      }
      if (token && Number.isSafeInteger(tmdbId) && tmdbId > 0) {
        const response = await fetch(`https://api.themoviedb.org/3/${kind}/${tmdbId}?append_to_response=videos,external_ids&language=ru-RU`, {
          headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(4000),
        })
        if (!response.ok) throw new Error('TMDB unavailable')
        const details = await response.json() as { overview?: string; poster_path?:string; original_language?:string; release_date?:string; first_air_date?:string; external_ids?: { imdb_id?: string }; runtime?: number; episode_run_time?: number[]; belongs_to_collection?: { id: number }; videos?: { results?: { site?: string; key?: string; type?: string; official?: boolean }[] } }
        const videos = details.videos?.results?.filter(video => video.site === 'YouTube' && video.type === 'Trailer' && /^[\w-]{11}$/.test(video.key ?? '')) ?? []
        const trailer = videos.find(video => video.official) ?? videos[0]
        const runtime = details.runtime || details.episode_run_time?.find(value => value > 0)
        if(film.imdb_id&&details.external_ids?.imdb_id&&film.imdb_id!==details.external_ids.imdb_id)return {}
        if(!film.tmdb_id&&details.external_ids?.imdb_id!==imdb)return {}
        const actualYear=Number((details.release_date??details.first_air_date??'').slice(0,4))
        if(actualYear&&Number(film.release_year)&&actualYear!==Number(film.release_year))return {}
        return { ...(!film.tmdb_id&&{tmdb_id:tmdbId}), ...(!film.poster_path&&(!film.poster_url||String(film.poster_url).startsWith('/api/catalog/poster?'))&&/^\/[\w.-]+\.(?:jpg|png|webp)$/i.test(details.poster_path??'')&&{poster_path:details.poster_path}), ...(details.original_language&&{original_language:details.original_language}), ...(!film.imdb_id&&/^tt\d+$/.test(details.external_ids?.imdb_id??'')&&{imdb_id:details.external_ids!.imdb_id}), ...(isRussianPlot(details.overview) && (!film.imdb_id || details.external_ids?.imdb_id===film.imdb_id) && { overview: cleanPlot(details.overview), source_wikipedia: '' }), ...(runtime && { runtime }), ...(trailer && { trailer_url: `https://www.youtube.com/watch?v=${trailer.key}` }), ...(kind === 'movie' && Number.isSafeInteger(details.belongs_to_collection?.id) && { tmdb_collection_id: details.belongs_to_collection!.id }) }
      }
      return {}
    })().catch(() => { extraDetails.delete(film.id); return {} })
    if (extraDetails.size >= 500) extraDetails.delete(extraDetails.keys().next().value!)
    extraDetails.set(film.id, {expires:Date.now()+30*60000,task})
    return task
  }
  // Only fetch a missing/invalid Russian plot; avoid an extra network request
  // for every card. TVmaze's numeric ID is not a TMDB ID.
  const plotCache=new Map<number,{expires:number;task:Promise<string>}>()
  function loadRussianPlot(film:CatalogFilm):Promise<string>{
    if(isRussianPlot(film.overview))return Promise.resolve('')
    const token=process.env.MOVIE_HIVE_TMDB_TOKEN
    if(!token||(film.kind==='anime'&&film.id<=-2000000))return Promise.resolve('')
    const old=plotCache.get(film.id)
    if(old&&old.expires>Date.now())return old.task
    const task=(async()=>{
      const type=film.tmdb_type==='tv'||(film.tmdb_type!=='movie'&&film.kind==='tv')?'tv':'movie'
      const imdb=String(film.imdb_id||'')
      if(!/^tt\d+$/.test(imdb))return ''
      const signal=AbortSignal.timeout(4000)
      const request=async<T>(path:string):Promise<T>=>{
        const response=await fetch('https://api.themoviedb.org/3/'+path,{headers:{Authorization:'Bearer '+token},signal})
        if(!response.ok)throw Error('Plot unavailable')
        return response.json() as Promise<T>
      }
      // Resolve using IMDb rather than guessing from titles or numeric IDs.
      const match=await request<{movie_results?:{overview?:string}[];tv_results?:{overview?:string}[]}>('find/'+imdb+'?external_source=imdb_id&language=ru-RU')
      const rows=type==='tv'?match.tv_results:match.movie_results
      return rows?.length===1&&isRussianPlot(rows[0].overview)?cleanPlot(rows[0].overview):''
    })().catch(()=>{plotCache.delete(film.id);return ''})
    if(plotCache.size>=500)plotCache.delete(plotCache.keys().next().value!)
    plotCache.set(film.id,{expires:Date.now()+300000,task})
    return task
  }
  const byId = new Map([...hiveOnly, ...catalog].map(film => [film.id, film]))
  // Expose only catalog identity aliases, never account or viewing data.
  // Explicit duplicates or unique movie provider IDs can be safely remapped.
  const aliases: Record<string,{id:number;sourceImdb?:string;targetImdb?:string;type:string;providerId?:number;sourceType?:string;kind?:string}> = {}
  const aliasFor = (oldId:number,source:CatalogFilm|undefined,target:CatalogFilm) => {
    if(oldId===target.id||target.catalog_duplicate_of)return
    const type=String(target.tmdb_type||'')
    if(type!=='movie'&&type!=='tv')return
    const crossType=source?.tmdb_type && source.tmdb_type!==type
    if(crossType&&!(source?.catalog_cross_type_alias===1&&source.imdb_id&&source.imdb_id===target.imdb_id&&Number(source.release_year)===Number(target.release_year)))return
    if(source?.imdb_id&&target.imdb_id&&source.imdb_id!==target.imdb_id)return
    aliases[String(oldId)]={id:target.id,type,...(crossType&&{sourceType:String(source!.tmdb_type),kind:String(target.kind)}),...(source?.imdb_id&&{sourceImdb:String(source.imdb_id)}),...(target.imdb_id&&{targetImdb:String(target.imdb_id)}),...(Number(target.tmdb_id)>0&&{providerId:Number(target.tmdb_id)})}
  }
  const activeMoviesByProvider = new Map<number,CatalogFilm[]>()
  for(const film of catalog){
    if(film.catalog_duplicate_of){
      const target=byId.get(Number(film.catalog_duplicate_of))
      if(target)aliasFor(film.id,film,target)
    }
    if(film.tmdb_type==='movie'&&!film.catalog_duplicate_of&&Number(film.tmdb_id)>0&&/^tt\d+$/.test(String(film.imdb_id||''))){
      const key=Number(film.tmdb_id);const matches=activeMoviesByProvider.get(key)??[];matches.push(film);activeMoviesByProvider.set(key,matches)
    }
  }
  for(const [providerId,matches] of activeMoviesByProvider)if(matches.length===1&&!byId.has(providerId))aliasFor(providerId,undefined,matches[0])
  const canonicalById = (id:number) => {
    const source=byId.get(id)
    return source?.catalog_cross_type_alias===1 && aliases[String(id)] ? byId.get(aliases[String(id)].id) ?? source : source
  }
  const animePosters = new Map<number,{expires:number;task:Promise<string|undefined>}>()
  function resolveAnimePoster(id:number,mal:number){
    const cached=animePosters.get(id);if(cached&&cached.expires>Date.now())return cached.task
    const entry={expires:Date.now()+86400000,task:Promise.resolve(undefined as string|undefined)}
    entry.task=(async()=>{
      function safePoster(raw:unknown,base:string){
        if(typeof raw!=='string'||!raw)return
        const u=new URL(raw,base)
        if(u.protocol==='https:'&&['shikimori.one','shikimori.org','cdn.myanimelist.net','nyaa.shikimori.one'].includes(u.hostname)&&!u.username&&!u.password)return u.href
      }
      try{
        const res=await fetch('https://shikimori.one/api/animes/'+mal,{headers:{'User-Agent':'MovieHive local catalog'},signal:AbortSignal.timeout(3500)})
        if(res.ok){
          const data=await res.json() as {id?:number;image?:{original?:string;preview?:string}}
          if(Number(data.id)===mal){const url=safePoster(data.image?.original||data.image?.preview,'https://shikimori.one');if(url)return url}
        }
      }catch{}
      try{
        const res=await fetch('https://api.jikan.moe/v4/anime/'+mal,{signal:AbortSignal.timeout(3500)})
        if(res.ok){
          const {data}=await res.json() as {data?:{mal_id?:number;images?:{jpg?:{large_image_url?:string;image_url?:string}}}}
          if(Number(data?.mal_id)===mal){const url=safePoster(data?.images?.jpg?.large_image_url||data?.images?.jpg?.image_url,'https://cdn.myanimelist.net');if(url)return url}
        }
      }catch{}
      entry.expires=Date.now()+60000;return undefined
    })()
    if(animePosters.size>=512)animePosters.delete(animePosters.keys().next().value!)
    animePosters.set(id,entry);return entry.task
  }
  const tvPosters = new Map<number,{expires:number;task:Promise<string|undefined>}>()
  function resolveTvPoster(film:CatalogFilm,tvmazeId:number){
    const cached=tvPosters.get(film.id);if(cached&&cached.expires>Date.now())return cached.task
    const entry={expires:Date.now()+86400000,task:Promise.resolve(undefined as string|undefined)}
    entry.task=(async()=>{try{
      const res=await fetch('https://api.tvmaze.com/shows/'+tvmazeId,{signal:AbortSignal.timeout(4500)})
      if(!res.ok)throw Error('TVmaze unavailable')
      const data=await res.json() as {id?:number;externals?:{imdb?:string};image?:{original?:string;medium?:string}}
      if(Number(data.id)!==tvmazeId||(film.imdb_id&&data.externals?.imdb!==film.imdb_id))throw Error('Poster identity mismatch')
      const raw=data.image?.original||data.image?.medium
      if(!raw)throw Error('No poster')
      const u=new URL(raw)
      if(u.protocol!=='https:'||u.hostname!=='static.tvmaze.com'||u.username||u.password)throw Error('Unexpected poster origin')
      return u.href
    }catch{entry.expires=Date.now()+60000;return undefined}})()
    if(tvPosters.size>=512)tvPosters.delete(tvPosters.keys().next().value!)
    tvPosters.set(film.id,entry);return entry.task
  }
  const moviePosters=new Map<number,{expires:number;task:Promise<string|undefined>}>()
  function resolveMoviePoster(film:CatalogFilm,tmdb:number){
    const token=process.env.MOVIE_HIVE_TMDB_TOKEN
    if(!token)return Promise.resolve(undefined)
    const cached=moviePosters.get(tmdb);if(cached&&cached.expires>Date.now())return cached.task
    const entry={expires:Date.now()+86400000,task:Promise.resolve(undefined as string|undefined)}
    entry.task=(async()=>{try{
      const response=await fetch('https://api.themoviedb.org/3/movie/'+tmdb,{headers:{Authorization:'Bearer '+token},signal:AbortSignal.timeout(4500)})
      if(!response.ok)throw Error('TMDB unavailable')
      const data=await response.json() as {id:number;poster_path?:string;imdb_id?:string}
      if(data.id!==tmdb||film.imdb_id&&data.imdb_id!==film.imdb_id||!data.poster_path||!/^\/[A-Za-z0-9._-]+$/.test(data.poster_path))throw Error('Poster identity mismatch')
      return 'https://image.tmdb.org/t/p/w500'+data.poster_path
    }catch{entry.expires=Date.now()+60000;return undefined}})()
    if(moviePosters.size>=512)moviePosters.delete(moviePosters.keys().next().value!)
    moviePosters.set(tmdb,entry);return entry.task
  }
  const importFilms = new Map<string, CatalogFilm[]>()
  for (const film of catalog) {
    if(film.catalog_cross_type_alias===1)continue
    const aliases = [film.title, film.original_title, ...String(film.search_aliases ?? '').split('|')]
      .map(value => matchTitle(String(value ?? ''))).filter(Boolean).map(value => 'title:' + value)
    const imdb = String(film.imdb_id ?? '').toLowerCase()
    const keys = new Set([...(imdb ? ['imdb:' + imdb] : []), ...(film.tmdb_id ? ['tmdb:' + film.tmdb_id] : []),
      ...(film.kinopoisk_id ? ['kinopoisk:' + film.kinopoisk_id] : []), ...aliases])
    for (const key of keys) {
      const matches = importFilms.get(key) ?? []
      matches.push(film)
      importFilms.set(key, matches)
    }
  }
  const summaries = new Map(catalog.map(film => [film.id, summarize(film)]))
  const searchCatalog = createCatalogFilter(publicCatalog)
  const correctQuery = createFuzzySearch(publicCatalog)
  const personCredits = createPersonCreditsLookup(process.env.MOVIE_HIVE_TMDB_TOKEN)
  const knownActors = new Set(catalog.flatMap(f=>String(f.cast||'').split('|').map(normalizePersonName)).filter(Boolean))
  const personMatches = (film:CatalogFilm, keys:Set<string>) => personCreditKeys(film).some(key=>keys.has(key))
  const franchiseSearchCatalog = createCatalogFilter(catalog.filter(f=>!f.catalog_duplicate_of&&!isLegacyCatalogEntry(f.id)&&publicRussianAudioVisible(f)&&publicAnimationVisible(f)&&(visible(f)||!!cinemaUniverseFor(f.id,f.imdb_id,f.tmdb_type,f.tmdb_id,f.tvmaze_id))))
  // Cache full public result order, not individual pages. Personal POSTs never
  // enter this cache. Bound both memory and the lifetime of ranked selections.
  const cartoonIndex=new Map(publicCatalog.filter(f=>f.kind==='cartoon').map(f=>[f.id,cartoonTags(f)]))
  const cartoonCounts=new Map<string,number>()
  for(const tags of cartoonIndex.values())for(const tag of tags)cartoonCounts.set(tag,(cartoonCounts.get(tag)??0)+1)
  const cartoonGenres=Object.keys(cartoonGenreLabels).filter(key=>cartoonCounts.has('genre:'+key))
  const cartoonOptions={channels:Object.fromEntries(Object.keys(cartoonChannelLabels).map(key=>[key,cartoonCounts.get('channel:'+key)??0])),studios:Object.fromEntries(Object.keys(cartoonStudioLabels).map(key=>[key,cartoonCounts.get('studio:'+key)??0])),childhood:cartoonCounts.get('classic:childhood')??0}
  const selectionCache = new Map<string, { results: CatalogFilm[]; correctedQuery: string; expires: number }>()
  const selectionCacheLimit = 24
  const selectionCacheTtl = 60_000
  const genres = [...new Set(publicCatalog.flatMap(film => String(film.genres || '').split(', ').filter(Boolean)))]
  const movies = publicCatalog.filter(film => film.tmdb_type === 'movie' || film.kind === 'movie')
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
  const movieByTmdb = new Map(catalog.filter(film => film.tmdb_type === 'movie' || film.kind === 'movie').map(film => [Number(film.tmdb_id || film.id), film]))
  const remoteCollections = new Map<number, { expires: number; request: Promise<CatalogFilm[]> }>()
  async function fetchCollection(id: number): Promise<CatalogFilm[]> {
    const cached = remoteCollections.get(id)
    if (cached && cached.expires > Date.now()) return cached.request
    const token = process.env.MOVIE_HIVE_TMDB_TOKEN
    if (!token || !Number.isSafeInteger(id) || id <= 0) return []
    const request = (async () => {
      const response = await fetch(`https://api.themoviedb.org/3/collection/${id}`, {
        headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(4000),
      })
      if (!response.ok) throw new Error('Collection unavailable')
      const data = await response.json() as { parts?: { id: number }[] }
      return orderedFilmParts((data.parts ?? []).flatMap(part => movieByTmdb.get(part.id) ?? []))
    })().catch(() => { remoteCollections.delete(id); return [] })
    if (remoteCollections.size >= 128) remoteCollections.delete(remoteCollections.keys().next().value!)
    remoteCollections.set(id, { expires: Date.now() + 3_600_000, request })
    return request
  }
  // Build cross-media shelves once on the server from exact identities.
  const worldMembers=new Map<string,CatalogFilm[]>()
  const worldByKey=new Map(cinemaUniverses.map(group=>[group.key,group]))
  const worldCandidates=new Map<string,Set<typeof cinemaUniverses[number]>>()
  const indexWorld=(key:string,world:typeof cinemaUniverses[number])=>{
    const groups=worldCandidates.get(key)??new Set()
    groups.add(world);worldCandidates.set(key,groups)
  }
  for(const world of cinemaUniverses){
    for(const id of world.ids)indexWorld('m:'+id,world)
    for(const id of world.seriesIds??[])indexWorld('s:'+id,world)
    for(const imdb of world.imdbIds??[])indexWorld('i:'+imdb,world)
  }
  for(const film of catalog){
    if(film.catalog_duplicate_of||!publicAnimationVisible(film)||!publicRussianAudioVisible(film))continue
    const keys=['s:'+film.id,...(film.imdb_id?['i:'+film.imdb_id]:[]),
      ...(film.tmdb_type==='tv'?['s:'+(-1000000-Number(film.tvmaze_id))]:['m:'+film.id,'m:'+film.tmdb_id])]
    const candidates=new Set(keys.flatMap(key=>[...(worldCandidates.get(key)??[])]))
    for(const world of candidates){
      if(!matchesCinemaUniverse(world,film.id,film.imdb_id,film.tmdb_type,film.tmdb_id,film.tvmaze_id))continue
      const list=worldMembers.get(world.key)??[]
      if(!list.some(other=>other.id===film.id||(film.imdb_id&&other.imdb_id===film.imdb_id)||(film.tmdb_id&&film.tmdb_type===other.tmdb_type&&film.tmdb_id===other.tmdb_id)))list.push(film)
      worldMembers.set(world.key,list)
    }
  }
  function cinematicShelf(film:CatalogFilm){
    const key=cinemaUniverseFor(film.id,film.imdb_id,film.tmdb_type,film.tmdb_id,film.tvmaze_id)?.key
    const world=key?worldByKey.get(key):undefined
    if(!world)return {}
    const items=(worldMembers.get(world.key)??[]).filter(other=>other.id!==film.id&&!(film.imdb_id&&other.imdb_id===film.imdb_id)&&!(film.tmdb_id&&film.tmdb_type===other.tmdb_type&&film.tmdb_id===other.tmdb_id)).sort((a,b)=>Number(a.release_year)-Number(b.release_year)||a.id-b.id).map(item=>({...summarize(item),relation:cinemaWorldRelation(item.imdb_id)}))
    return {cinematicUniverse:{key:world.key,title:world.title,items}}
  }
  function seriesFor(id: number) {
    const known = knownFilmSeriesFor(id) ?? legacyFilmGroupFor(id)
    if (known) return { universe: undefined, collection: undefined, known, members: known.ids.flatMap(key => byId.get(key) ?? []) }
    const anthology = relatedAnthologyIds(id)
    if(anthology.length)return {universe:undefined,collection:undefined,known:undefined,members:anthology.flatMap(key=>byId.get(key)??[])}
    const universe = universeByFilm.get(id)
    const collection = collectionByFilm[id]
    const members = (universe ? universe.ids.flatMap(key => byId.get(key) ?? []) : (collectionMembers.get(collection) ?? []).filter(item => !knownFilmSeriesFor(item.id)))
      .slice().sort((a, b) => Number(a.release_year) - Number(b.release_year) || String(a.release_date || '').localeCompare(String(b.release_date || '')) || a.id - b.id)
    return { universe, collection, members, known: undefined }
  }

  return (request: IncomingMessage, response: ServerResponse, next: () => void) => {
    const url = new URL(request.url ?? '/', 'http://localhost')
    const route = url.pathname
    if (route !== '/api/catalog' && !route.startsWith('/api/catalog/')) return next()

    const send = (value: unknown, status = 200) => {
      const cache = request.method === 'GET' && status === 200 && (route === '/api/catalog' || route === '/api/catalog/item')
      response.writeHead(status, {
        'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': cache ? 'public, max-age=60, s-maxage=3600, stale-while-revalidate=86400' : 'private, no-store',
        ...(cache && { 'Vercel-CDN-Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400', 'Vercel-Cache-Tag': 'movie-hive-catalog' }),
      })
      response.end(JSON.stringify(value))
    }
    if (request.method !== 'GET' && !(request.method === 'POST' && (route === '/api/catalog' || route === '/api/catalog/import-match' || route === '/api/catalog/tonight'))) return send({ error: 'Method not allowed' }, 405)
    const param = (key: string, limit = 120) => (url.searchParams.get(key) ?? '').slice(0, limit)
    const id = Number(param('id'))

    switch (route) {
      case '/api/catalog/tonight': {
        if (request.method !== 'POST') return send({ error: 'Method not allowed' }, 405)
        return void readTonight(request).then(choice => { if (!response.destroyed) send(pickTonight(publicCatalog, choice).map(film => ({ ...summarize(film), runtime: film.runtime, backdrop_path: film.backdrop_path, overview: isRussianPlot(film.overview) ? cleanPlot(film.overview).slice(0, 260) : '' }))) })
          .catch(() => { if (!response.destroyed) send({ error: 'Invalid request' }, 400) })
      }
      case '/api/catalog/library-aliases': return send({version:1,aliases})
      case '/api/catalog/import-match': {
        if (request.method !== 'POST') return send({ error: 'Method not allowed' }, 405)
        return void readImportQueries(request).then(queries => {
          if (response.destroyed) return
          send(queries.map(query => {
            const year = typeof query.year === 'number' && Number.isSafeInteger(query.year) ? query.year : undefined
            const title = typeof query.title === 'string' ? matchTitle(query.title.slice(0, 240)) : ''
            const imdb = typeof query.imdb === 'string' && /^tt\d{5,12}$/.test(query.imdb) ? query.imdb : ''
            const hive = typeof query.id === 'number' && Number.isSafeInteger(query.id) ? canonicalById(query.id) : undefined
            const exact = imdb ? importFilms.get('imdb:' + imdb) : undefined
            const provider = typeof query.providerId === 'number' && Number.isSafeInteger(query.providerId) &&
              (query.provider === 'tmdb' || query.provider === 'kinopoisk') ? importFilms.get(query.provider + ':' + query.providerId) : undefined
            const named = title ? importFilms.get('title:' + title) : undefined
            const matches = hive ? [hive] : (exact?.length ? exact : provider?.length ? provider : named ?? [])
              .filter(film => !year || Number(film.release_year) === year)
            return matches.slice(0, 8).map(film => ({ ...summarize(film), original_title: film.original_title, imdb_id: film.imdb_id }))
          }))
        }).catch(() => { if (!response.destroyed) send({ error: 'Invalid import request' }, 400) })
      }
      case '/api/catalog/episodes': {
        const film = canonicalById(id)
        if (!film) return send([], 404)
        if(isLegacyCatalogEntry(film.id))return send([])
        if (film.tmdb_type === 'movie' || (film.tmdb_type !== 'tv' && film.kind !== 'tv' && film.kind !== 'anime')) return send([])
        return void loadEpisodes(film).then(episodes => { if (!response.destroyed) send(episodes) })
          .catch(() => { if (!response.destroyed) send({ error: 'Episode provider unavailable' }, 502) })
      }
      case '/api/catalog': {
        const personalSelection = param('selection') === 'personal'
        if (personalSelection && request.method !== 'POST') return send({error:'Personal selection requires POST'},405)
        const respond = async (excluded: Set<number>, included?: Set<number>) => {
          const decade = Number(param('decade'))
          const minRating = Number(param('minRating'))
          const beforeYear = Number(param('beforeYear'))
          const maxRuntime = Number(param('maxRuntime'))
          const includeAdult = param('adult') === '1'
          const query = param('q')
          const globalSearch = !!(param('actor').trim() || param('director').trim()) || (!!query.trim() && !personalSelection)
          const moreGenres = globalSearch ? [] : url.searchParams.getAll('genres').slice(0, 3).map(value => value.slice(0, 120))
          const kind = globalSearch ? 'all' : param('kind') || 'all'
          const genre = globalSearch ? '' : param('genre')
          const cartoonGenreKeys=kind==='cartoon'?[genre,...moreGenres].filter(g=>Object.hasOwn(cartoonGenreLabels,g)):[]
          const sourceGenre=cartoonGenreKeys.includes(genre)?'':genre
          const sourceMoreGenres=moreGenres.filter(g=>!cartoonGenreKeys.includes(g))
          const channel=kind==='cartoon'&&Object.hasOwn(cartoonChannelLabels,param('cartoonChannel'))?param('cartoonChannel'):''
          const studio=kind==='cartoon'&&Object.hasOwn(cartoonStudioLabels,param('cartoonStudio'))?param('cartoonStudio'):''
          const childhood=kind==='cartoon'&&param('cartoonChildhood')==='1'
          const actor = param('actor')
          const director = param('director')
          const requestedSort = param('sort') || 'default'
          const sort = requestedSort === 'new' ? 'newest' : ['popular','rating','oldest','shuffle','newest'].includes(requestedSort) ? requestedSort : 'default'
          const seed = Number(param('seed')) >>> 0
          const cacheKey = request.method === 'GET'
            ? JSON.stringify([query, kind, genre, actor, director, moreGenres, decade, minRating, beforeYear, maxRuntime, includeAdult, sort, seed,channel,studio,childhood,
              sort === 'popular' || sort === 'default' ? new Date().toISOString().slice(0, 10) : ''])
            : undefined
          const cached = cacheKey === undefined ? undefined : selectionCache.get(cacheKey)
          const personalCatalog = included ? [...included].flatMap(id => { const film=byId.get(id); return film && !film.catalog_duplicate_of ? [film] : [] }) : undefined
          const localFind = (text:string,actorFilter=actor) => personalCatalog ? filterCatalog(personalCatalog,text,kind,sourceGenre,actorFilter,director,sourceMoreGenres) : (text.trim()?franchiseSearchCatalog:searchCatalog)(text,kind,sourceGenre,actorFilter,director,sourceMoreGenres)
          const alternateHasResults = () => { const swapped = alternateCatalogQuery(query); return !!swapped && localFind(swapped).length > 0 }
          // Only resolve full names, not every keystroke or normal title search.
          const nameQuery = normalizePersonName(query)
          const cacheFresh = !!cached && cached.expires > Date.now()
          const plausibleName = /^[\p{L}][\p{L}\p{M}'’. -]+$/u.test(query.trim()) && nameQuery.split(' ').length >= 2 && nameQuery.split(' ').length <= 4
          const lookupName = actor || (!cacheFresh && !director && plausibleName && (knownActors.has(nameQuery) || localFind(query).length === 0) ? query.trim() : '')
          // A translated or misspelled name is resolved locally first; providers then receive its original spelling.
          const correction = !cacheFresh && query.trim() && !personalCatalog && !actor && !director && localFind(query).length === 0 && !alternateHasResults() ? correctQuery(query) : undefined
          const remoteKeys = !cacheFresh && lookupName ? await personCredits(correction?.kind === 'person' && correction.query.includes(' ') ? correction.query : lookupName) : new Set<string>()
          if(response.destroyed)return
          const find = (text: string) => {
            const local = [...localFind(text), ...(!actor && !director && plausibleName && knownActors.has(nameQuery) ? localFind('',text) : [])]
            const remote = remoteKeys.size ? localFind(actor ? text : '', '').filter(item=>personMatches(item,remoteKeys)) : []
            return [...new Map([...local,...remote].map(item=>[item.id,item])).values()]
            .filter(item => {
              if(kind!=='cartoon')return true
              const tags=cartoonIndex.get(item.id)??cartoonTags(item)
              return cartoonGenreKeys.every(g=>tags.has('genre:'+g))&&(!channel||tags.has('channel:'+channel))&&(!studio||tags.has('studio:'+studio))&&(!childhood||tags.has('classic:childhood'))
            })
            .filter(item => !excluded.has(item.id) &&
              (includeAdult || !adultTitle(item)) &&
              (!decade || Math.floor(Number(item.release_year) / 10) * 10 === decade) &&
              (!beforeYear || Number(item.release_year) > 0 && Number(item.release_year) < beforeYear) &&
              (!maxRuntime || Number(item.runtime) > 0 && Number(item.runtime) <= maxRuntime) &&
              (!minRating || Number(item.vote_average) >= minRating))
          }
          let results: CatalogFilm[]
          let alternative: string
          if (cached && cached.expires > Date.now()) {
            results = cached.results
            alternative = cached.correctedQuery
            // Refresh LRU order, but do not extend the original TTL.
            selectionCache.delete(cacheKey!)
            selectionCache.set(cacheKey!, cached)
          } else {
            results = find(query)
            alternative = !results.length && query ? alternateCatalogQuery(query) : ''
            if (alternative) results = find(alternative)
            if (!results.length && correction) { alternative = correction.query; results = find(alternative) }
            if (sort === 'default') {
              if (query.trim()) {
                const term = (alternative || query).trim().toLocaleLowerCase('ru').replace(/ё/g,'е')
                const exact = (f: CatalogFilm) => [f.title, f.original_title, ...String(f.search_aliases || '').split('|')].some(value => String(value || '').trim().toLocaleLowerCase('ru').replace(/ё/g,'е') === term)
                // Whole words come before letters inside another word: «брат» is not «обратный».
                const wanted = searchWords(term)
                const rank = new Map(results.map(film => {
                  const words = searchWords([film.title, film.original_title, film.search_aliases].join(' '))
                  return [film.id, exact(film) ? 2 : wanted.every(word => words.some(other => other.startsWith(word))) ? 1 : 0]
                }))
                results.sort((a,b)=>rank.get(b.id)!-rank.get(a.id)! || compareByPopularity(a,b))
              } else results = rankDiscoveryGroup(results)
            }
            if (sort === 'rating') results.sort(compareByRating)
            if (sort === 'newest') results.sort(compareNewest)
            if (sort === 'oldest') results.sort((a, b) => (Number(a.release_year) || Infinity) - (Number(b.release_year) || Infinity))
            if (sort === 'popular') {
              const now = new Date()
              const scores = new Map(results.map(f=>[f.id,currentPopularityScore(f,now)]))
              results.sort((a,b)=>scores.get(b.id)!-scores.get(a.id)! || compareByPopularity(a,b))
            }
            if (sort === 'shuffle') {
              results.sort((a, b) => shuffleKey(a.id, seed) - shuffleKey(b.id, seed) || a.id - b.id)
            }
            if (cacheKey !== undefined) {
              selectionCache.delete(cacheKey)
              selectionCache.set(cacheKey, { results, correctedQuery: alternative, expires: Date.now() + selectionCacheTtl })
              if (selectionCache.size > selectionCacheLimit) selectionCache.delete(selectionCache.keys().next().value!)
            }
          }
          const lastPage = Math.max(1, Math.ceil(results.length / CATALOG_PAGE_SIZE))
          const page = Math.min(lastPage, Math.max(1, Math.floor(Number(param('page')) || 1)))
          const start = (page - 1) * CATALOG_PAGE_SIZE
          return send({
            items: results.slice(start, start + CATALOG_PAGE_SIZE).map(film => summaries.get(film.id) ?? summarize(film)),
            ...(personalSelection && {personalSelection:true}),
            total: results.length, allTotal: publicCatalog.length, eraPolicy: ERA_POLICY, page, genres: kind==='cartoon'?cartoonGenres:includeAdult ? genres : genres.filter(value => value !== 'Adult'), decades,
            ...(kind==='cartoon'&&{cartoonOptions}),
            ...(alternative && results.length && { correctedQuery: alternative }),
          })
        }
        if (request.method === 'POST') {
          return void excludedCatalogIds(request).then(ids => { if (!response.destroyed) return personalSelection ? respond(new Set<number>(),ids) : respond(ids) })
            .catch(() => { if (!response.destroyed) send({ error: 'Invalid catalog query' }, 400) })
        }
        return void respond(new Set<number>()).catch(() => { if (!response.destroyed) send({error:'Catalog unavailable'},502) })
      }
      case '/api/catalog/preview': {
        response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'private, no-store', Vary: 'User-Agent' })
        return response.end(filmPreview(canonicalById(id)))
      }
      case '/api/catalog/poster': {
        const film=byId.get(id)
        const mal=film?.kind==='anime'?(id<=-2000000?-2000000-id:narutoMovieMalIds[Number(film.tmdb_id)]):undefined
        const tvmazeId=film?.tmdb_type==='tv'?Number(film.tvmaze_id):0
        const tmdb=film?.tmdb_type==='movie'?Number(film.tmdb_id):0
        const imdbMovie=film?.tmdb_type==='movie'&&/^tt\d+$/.test(String(film.imdb_id||''))&&!!process.env.MOVIE_HIVE_TMDB_TOKEN
        if(!film||(!mal&&!(Number.isSafeInteger(tvmazeId)&&tvmazeId>0)&&!(Number.isSafeInteger(tmdb)&&tmdb>0)&&!imdbMovie)){response.writeHead(404,{'Cache-Control':'public,max-age=60'});return response.end()}
        const poster=mal?resolveAnimePoster(id,mal):tvmazeId>0?resolveTvPoster(film,tvmazeId):tmdb>0?resolveMoviePoster(film,tmdb):loadExtra(film).then(extra=>/^\/[\w.-]+\.(?:jpg|png|webp)$/i.test(String(extra.poster_path||''))?'https://image.tmdb.org/t/p/w500'+extra.poster_path:undefined)
        return void poster.then(url=>{if(response.destroyed)return;if(!url){response.writeHead(404,{'Cache-Control':'public,max-age=60'});response.end();return}response.writeHead(302,{Location:url,'Cache-Control':'public,max-age=3600,s-maxage=86400'});response.end()})
      }
      case '/api/catalog/item': {
        const film = canonicalById(id)
        const { universe, members, known } = seriesFor(film?.id ?? id)
        if (!film) return send({ film: null, related: members.filter(item => item.id !== id && publicAnimationVisible(item) && publicRussianAudioVisible(item)).map(summarize), ...(universe && { universe: universe.name }) })
        if (param('basic') === '1' || isLegacyCatalogEntry(film.id)) return send({ film, ...cinematicShelf(film), related: members.filter(item => item.id !== (film?.id ?? id) && publicAnimationVisible(item) && publicRussianAudioVisible(item)).map(summarize), ...(universe && { universe: universe.name }), ...(known && { collectionName: known.title }) })
        return void Promise.all([loadExtra(film),loadRussianPlot(film),loadCredits(film),loadTvIdentity(film)]).then(async ([extra, russianPlot, credits, identity]) => {
          let parts = members
          if (!known && !universe && Number(extra.tmdb_collection_id) > 0)
            parts = orderedFilmParts([...members, ...await fetchCollection(Number(extra.tmdb_collection_id))].filter(item => !knownFilmSeriesFor(item.id)))
          if (!response.destroyed) send({ film: { ...film, ...extra, ...credits, ...identity, overview: choosePlot(russianPlot, extra.overview, film.overview, film.game_plot) }, ...cinematicShelf(film), related: parts.filter(item => item.id !== (film?.id ?? id) && publicAnimationVisible(item) && publicRussianAudioVisible(item)).map(summarize), ...(universe && { universe: universe.name }), ...(known && { collectionName: known.title }) })
        })
      }
      case '/api/catalog/series': {
        const ids = param('ids', 800).split(',').slice(0, CATALOG_PAGE_SIZE).map(Number)
        const groups = new Map<string, CatalogSeries>()
        for (const filmId of ids) {
          const { universe, collection, members, known } = seriesFor(filmId)
          const publicMembers=members.filter(item=>publicAnimationVisible(item)&&publicRussianAudioVisible(item))
          if (publicMembers.length < 2) continue
          const key = known ? `series:${known.key}` : universe ? `universe:${universe.ids[0]}` : `collection:${collection}`
          groups.set(key, { key, title: known?.title ?? universe?.name ?? members[0].title, members: publicMembers.map(summarize) })
        }
        return send([...groups.values()])
      }
      case '/api/catalog/lookup': {
        const ids = new Set(param('ids', 800).split(',').slice(0, CATALOG_PAGE_SIZE).map(Number))
        return send([...ids].flatMap(key => {
          const item = summaries.get(key)
          const film = byId.get(key)
          return item && film ? [{ ...item, original_title: film.original_title, imdb_id: film.imdb_id }] : []
        }))
      }
      case '/api/catalog/game-pool': {
        const kind=param('kind');const eligible=publicCatalog.filter(f=>!adultTitle(f)&&(kind==='all'||!kind||f.kind===kind))
        // Limit transfer size, retain genre/runtime diversity, and avoid undiscovered future releases.
        const ranked=[...eligible].sort(compareByPopularity).filter(f=>Number(f.release_year)<=new Date().getUTCFullYear())
        const ids=new Set<number>();const result:CatalogFilm[]=[]
        const add=(f:CatalogFilm)=>{if(ids.has(f.id)||result.length>=1200)return;ids.add(f.id);result.push({...summarize(f),cast:'',overview:String(f.overview||'').slice(0,420),runtime:f.runtime,backdrop_path:f.backdrop_path,adult:f.adult})}
        for(const genre of genres)for(const f of ranked.filter(f=>String(f.genres||'').split(', ').includes(genre)).slice(0,30))add(f)
        for(const f of ranked.slice(0,450))add(f)
        for(const f of ranked.filter(f=>Number(f.runtime)>0&&Number(f.runtime)<=90).slice(0,200))add(f)
        for(const f of ranked.filter(f=>Number(f.runtime)>=95&&Number(f.runtime)<=135).slice(0,200))add(f)
        return send(result)
      }
      case '/api/catalog/random/genres':
        return send(movieGenres)
      case '/api/catalog/random': {
        const references = [...new Set(param('references').split(',').map(Number))]
          .slice(0, 2).flatMap(key => byId.get(key) ?? [])
        const excluded = new Set(param('excluded', 1024).split(',').map(Number))
        const genre = param('genre')
        const candidates = filterCatalog(movies, '', 'all', genre, '').filter(film =>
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
        const kind = requestedKind === 'tv' || requestedKind === 'anime' || requestedKind === 'cartoon' ? requestedKind : 'movie'
        const source = canonicalById(id)
        const sourceGenres = String(source?.genres || param('genres', 320)).split(', ').filter(Boolean)
        const excluded = new Set(param('excluded', 1200).split(',').slice(0, 64).map(Number))
        if(param('mode')==='shelf')return send(source?rankRelatedTitles(source,publicCatalog.filter(item=>!adultTitle(item)),excluded).map(summarize):[])
        return send(similarFilm({ tmdbId:source?.id??id, kind, genres: sourceGenres }, publicCatalog, excluded) ?? null)
      }
      default:
        return send({ error: 'Unknown route' }, 404)
    }
  }
}

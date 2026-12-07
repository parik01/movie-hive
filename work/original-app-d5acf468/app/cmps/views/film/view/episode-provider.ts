import { animeSeriesRegistry } from './anime-series-registry'
import { jojoSeries,jojoCombinedId,jojoCombinedSeasons } from './jojo-series'
import type { EpisodeProgress } from '../../../../store/library'
export interface CatalogEpisode extends EpisodeProgress {
  name?: string
  image?: string
  airdate?: string
  runtime?: number
  rating?: number
  seasonPoster?: string
  seasonPremiere?: string
}

// Only accept explicit, bounded season/episode counts from metadata, never invent
// missing seasons or extrapolate the last season's length.
export function readSeasonCounts(value: unknown): [number, number][] {
  let parsed: unknown = value
  if (typeof value === 'string') {
    try { parsed = JSON.parse(value) } catch { return [] }
  }
  if (!Array.isArray(parsed)) return []
  const seasons = new Map<number, number>()
  for (const row of parsed) {
    if (!Array.isArray(row) || row.length !== 2) continue
    const [season, count] = row
    if (!Number.isSafeInteger(season) || season < 0 || season > 9999 ||
        !Number.isSafeInteger(count) || count < 1 || count > 10000) continue
    seasons.set(season, Math.max(seasons.get(season) ?? 0, count))
  }
  return [...seasons].sort((a,b) => a[0]-b[0])
}

export function mergeSeasonCounts(...values: unknown[]): string | undefined {
  const counts = readSeasonCounts(values.flatMap(readSeasonCounts))
  return counts.length ? JSON.stringify(counts) : undefined
}

export function episodesFromSeasonCounts(value: unknown): CatalogEpisode[] {
  const result: CatalogEpisode[] = []
  for (const [season,count] of readSeasonCounts(value)) {
    for (let episode=1; episode<=count && result.length<10000; episode++) result.push({season,episode})
    if (result.length===10000) break
  }
  return result
}

export function mergeEpisodeLists(...lists: unknown[]): CatalogEpisode[] {
  const records = new Map<string,CatalogEpisode>()
  for (const list of lists) {
    if (!Array.isArray(list)) continue
    for (const item of list) {
      if (!item || !Number.isSafeInteger(item.season) || item.season < 0 || item.season > 9999 ||
          !Number.isSafeInteger(item.episode) || item.episode < 1 || item.episode > 10000) continue
      const key = item.season + ':' + item.episode
      if (records.size >= 10000 && !records.has(key)) continue
      const defined = Object.fromEntries(Object.entries(item).filter(([,value]) => value !== undefined && value !== null && value !== ''))
      records.set(key, { ...records.get(key), ...defined, season:item.season, episode:item.episode })
    }
  }
  return [...records.values()].sort((a,b) => a.season-b.season || a.episode-b.episode)
}

const rangerSeasonByImdb: Record<string,[number,number]> = {'tt0118436':[5,45],'tt0120575':[6,43],'tt0451469':[14,32]}
export function requestedRangerSeason(imdbId?: string): [number,number] | undefined {
  return rangerSeasonByImdb[String(imdbId??'')]
}
export const selectedRangerCounts = '[[5,45],[6,43],[14,32]]'
export function isCombinedRangers(id:number,imdbId?:string,tvmazeId?:number):boolean {
  return imdbId==='tt0106064'||tvmazeId===794||id===-1000794
}
export function requestedSeriesEpisodes(id:number,imdbId:string|undefined,items:CatalogEpisode[],tvmazeId?:number):CatalogEpisode[]{
  if(!isCombinedRangers(id,imdbId,tvmazeId))return items
  const counts=new Map(readSeasonCounts(selectedRangerCounts))
  return items.filter(e=>counts.has(e.season)&&e.episode>=1&&e.episode<=counts.get(e.season)!)
}
export function rangerSeasonLabel(season:number):string|undefined{
  return ({5:'Турбо',6:'В космосе',14:'Мистическая сила'} as Record<number,string>)[season]
}
export function knownSeasonCounts(id: number, imdbId?: string): string | undefined {
  if(isCombinedRangers(id,imdbId))return selectedRangerCounts
  const ranger=requestedRangerSeason(imdbId)
  if(ranger)return JSON.stringify([[1,ranger[1]]])
  if(imdbId==='tt7631058'||(id===-1033352&&!imdbId))return '[[1,8],[2,8],[3,8]]'
  if(imdbId==='tt0165598')return '[[1,25],[2,26],[3,25],[4,27],[5,25],[6,25],[7,25],[8,22]]'
  const curatedAnime=animeSeriesRegistry.find(item=>item.id===id&&item.tmdb_type==='tv')
  if(curatedAnime?.tmdb_seasons)return String(curatedAnime.tmdb_seasons)
  if(id===jojoCombinedId)return jojoCombinedSeasons
  const jojo=jojoSeries.find(item=>item.id===id)
  if(jojo)return String(jojo.tmdb_seasons)
  return imdbId === 'tt0773262' || (id === -1000161 && !imdbId)
    ? JSON.stringify(Array.from({length:8},(_,i)=>[i+1,12])) : undefined
}

// The curated catalog assigned local IDs before the TVmaze import.
const curatedShowIds = new Map([
  [-100042, 169], [-100043, 2993], [-100044, 17861], [-100045, 919],
  [-100046, 40], [-100047, 1121], [-100048, 55138],
])

async function providerJson<T>(url: string, signal: AbortSignal): Promise<T | undefined> {
  const response = await fetch(url, { signal })
  if (response.status === 404) return
  if (!response.ok) throw new Error('Episode provider unavailable')
  return await response.json() as T
}

export async function fetchProviderEpisodes(id: number, imdbId: string | undefined, signal: AbortSignal, explicitTvmazeId?: number): Promise<CatalogEpisode[]> {
  const ranger=requestedRangerSeason(imdbId)
  if(ranger){
    // The arc uses one local season; TVmaze identifies its original season
    // inside the combined series. Fetch only that arc's episode metadata.
    const episodes=await providerJson<{season:number;number:number|null;name?:string;image?:{medium?:string};airdate?:string;runtime?:number}[]>('https://api.tvmaze.com/shows/794/episodes',signal)
    return (episodes??[]).flatMap(e=>e.season===ranger[0]&&Number.isSafeInteger(e.number)&&e.number!>=1&&e.number!<=ranger[1]?[{season:1,episode:e.number!,name:e.name,image:e.image?.medium,airdate:e.airdate||undefined,runtime:e.runtime??undefined}]:[])
  }
  const trustedTvmazeId = Number.isSafeInteger(explicitTvmazeId) && explicitTvmazeId! > 0 ? explicitTvmazeId : undefined
  if (id <= -2000000 && !trustedTvmazeId) {
    const anime = await providerJson<{ episodes?: number; episodes_aired?:number; status?:string }>(`https://shikimori.one/api/animes/${-2000000 - id}`, signal)
    const total = Math.min(10000, Math.max(0, Math.floor(Number(anime?.status==='ongoing'||anime?.status==='anons'?anime.episodes_aired:anime?.episodes) || 0)))
    return Array.from({ length: total }, (_, index) => ({ season: 1, episode: index + 1 }))
  }
  // Explicit provider metadata takes precedence. A negative local ID is a legacy
  // namespace hint, not proof of identity when an IMDb ID is available.
  let tvmazeId = trustedTvmazeId
  if (!tvmazeId && /^tt\d+$/.test(String(imdbId))) {
    const show = await providerJson<{ id: number }>(`https://api.tvmaze.com/lookup/shows?imdb=${imdbId}`, signal)
    tvmazeId = Number.isSafeInteger(show?.id) && show!.id > 0 ? show!.id : undefined
  } else if (!tvmazeId) {
    tvmazeId = id <= -1000000 && id > -2000000 ? -1000000 - id : curatedShowIds.get(id)
  }
  if (!tvmazeId || tvmazeId <= 0) return []
  const [episodes, seasonDetails] = await Promise.all([
    providerJson<{ season: number; number: number | null; name?: string; image?: { medium?: string }; airdate?: string; runtime?: number; rating?: { average?: number } }[]>(`https://api.tvmaze.com/shows/${tvmazeId}/episodes?specials=1`, signal),
    providerJson<{ number: number; premiereDate?: string; image?: { medium?: string; original?: string } }[]>(`https://api.tvmaze.com/shows/${tvmazeId}/seasons`, signal).catch(() => undefined),
  ])
  signal.throwIfAborted()
  const seasons = new Map((seasonDetails ?? []).map(item => [item.number, item]))
  const keys = new Set<string>()
  const result = (episodes ?? []).flatMap(item => {
    if (!Number.isSafeInteger(item.number) || !item.number || item.number < 1 || !Number.isSafeInteger(item.season) || item.season < 0) return []
    const key = `${item.season}:${item.number}`
    if (keys.has(key)) return []
    keys.add(key)
    const season = seasons.get(item.season)
    return [{ season: item.season, episode: item.number, name: item.name, image: item.image?.medium, airdate: item.airdate || undefined, runtime: item.runtime ?? undefined, rating: item.rating?.average ?? undefined, seasonPoster: season?.image?.medium || season?.image?.original, seasonPremiere: season?.premiereDate || undefined }]
  }).sort((a, b) => a.season - b.season || a.episode - b.episode)
  return requestedSeriesEpisodes(id,imdbId,result,tvmazeId)
}

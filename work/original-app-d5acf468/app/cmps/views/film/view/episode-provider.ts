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

export async function fetchProviderEpisodes(id: number, imdbId: string | undefined, signal: AbortSignal): Promise<CatalogEpisode[]> {
  if (id <= -2000000) {
    const anime = await providerJson<{ episodes?: number }>(`https://shikimori.one/api/animes/${-2000000 - id}`, signal)
    const total = Math.min(10000, Math.max(0, Number(anime?.episodes) || 0))
    return Array.from({ length: total }, (_, index) => ({ season: 1, episode: index + 1 }))
  }
  let tvmazeId = id <= -1000000 ? -1000000 - id : curatedShowIds.get(id)
  if (!tvmazeId && /^tt\d+$/.test(String(imdbId))) {
    const show = await providerJson<{ id: number }>(`https://api.tvmaze.com/lookup/shows?imdb=${imdbId}`, signal)
    tvmazeId = show?.id
  }
  if (!tvmazeId) return []
  const [episodes, seasonDetails] = await Promise.all([
    providerJson<{ season: number; number: number | null; name?: string; image?: { medium?: string }; airdate?: string; runtime?: number; rating?: { average?: number } }[]>(`https://api.tvmaze.com/shows/${tvmazeId}/episodes`, signal),
    providerJson<{ number: number; premiereDate?: string; image?: { medium?: string; original?: string } }[]>(`https://api.tvmaze.com/shows/${tvmazeId}/seasons`, signal).catch(() => undefined),
  ])
  signal.throwIfAborted()
  const seasons = new Map((seasonDetails ?? []).map(item => [item.number, item]))
  const keys = new Set<string>()
  return (episodes ?? []).flatMap(item => {
    if (!item.number || item.season < 1) return []
    const key = `${item.season}:${item.number}`
    if (keys.has(key)) return []
    keys.add(key)
    const season = seasons.get(item.season)
    return [{ season: item.season, episode: item.number, name: item.name, image: item.image?.medium, airdate: item.airdate || undefined, runtime: item.runtime ?? undefined, rating: item.rating?.average ?? undefined, seasonPoster: season?.image?.medium || season?.image?.original, seasonPremiere: season?.premiereDate || undefined }]
  }).sort((a, b) => a.season - b.season || a.episode - b.episode)
}

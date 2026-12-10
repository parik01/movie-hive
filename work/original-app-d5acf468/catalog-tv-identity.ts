import type { CatalogFilm } from './app/cmps/views/film/view/local-catalog'

type Identity = { tmdb_id?: number }
export function createCatalogTvIdentityLookup(token: string | undefined) {
  const cache = new Map<string, { expires: number; task: Promise<Identity> }>()
  return (film: CatalogFilm): Promise<Identity> => {
    const imdb = String(film.imdb_id ?? '')
    if (!token || film.kind !== 'cartoon' || film.tmdb_type !== 'tv' || Number(film.tmdb_id) > 0 || !/^tt\d{5,12}$/.test(imdb)) return Promise.resolve({})
    const key = imdb + ':' + String(film.release_year)
    const existing = cache.get(key)
    if (existing && existing.expires > Date.now()) return existing.task
    const entry = { expires: Date.now() + 300_000, task: Promise.resolve({} as Identity) }
    entry.task = (async (): Promise<Identity> => {
      const signal = AbortSignal.timeout(3500)
      const request = async <T>(path: string): Promise<T> => {
        const response = await fetch('https://api.themoviedb.org/3/' + path, { headers: { Authorization: 'Bearer ' + token }, signal, redirect: 'error' })
        if (!response.ok) throw Error('TMDB metadata unavailable')
        return response.json() as Promise<T>
      }
      const result = await request<{ tv_results?: { id?: number; first_air_date?: string }[] }>('find/' + imdb + '?external_source=imdb_id')
      if (!Array.isArray(result.tv_results) || result.tv_results.length !== 1) return {}
      const candidate = result.tv_results[0]
      if (!Number.isSafeInteger(candidate.id) || candidate.id! <= 0) return {}
      const year = Number(candidate.first_air_date?.slice(0, 4))
      const catalogYear = Number(film.release_year)
      if (year > 0 && catalogYear > 0 && Math.abs(year - catalogYear) > 1) return {}
      const external = await request<{ imdb_id?: string }>('tv/' + candidate.id + '/external_ids')
      if (external.imdb_id !== imdb) return {}
      entry.expires = Date.now() + 86_400_000
      return { tmdb_id: candidate.id }
    })().catch(() => { if (cache.get(key) === entry) cache.delete(key); return {} })
    if (cache.size >= 500) cache.delete(cache.keys().next().value!)
    cache.set(key, entry)
    return entry.task
  }
}

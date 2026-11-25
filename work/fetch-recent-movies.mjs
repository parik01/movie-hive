import { rename, writeFile } from 'node:fs/promises'

const token = process.env.MOVIE_HIVE_TMDB_TOKEN
if (!token) throw new Error('Set MOVIE_HIVE_TMDB_TOKEN in the current shell')

async function tmdb(path, params = {}) {
  const url = new URL(path, 'https://api.themoviedb.org/3/')
  url.search = new URLSearchParams(params)
  for (let attempt = 0; attempt < 3; attempt++) {
    const response = await fetch(url, {
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
      signal: AbortSignal.timeout(15000),
    })
    if (response.ok) return response.json()
    if (response.status !== 429 && response.status < 500) throw new Error(`TMDB ${path}: HTTP ${response.status}`)
    await new Promise(resolve => setTimeout(resolve, 2000 * (attempt + 1)))
  }
  throw new Error(`TMDB ${path} temporarily unavailable`)
}

const today = new Date().toISOString().slice(0, 10)
const currentYear = Number(today.slice(0, 4))
const isTv = process.argv.includes('--tv')
const media = isTv ? 'tv' : 'movie'
const dateField = isTv ? 'first_air_date' : 'primary_release_date'
const { genres } = await tmdb(`genre/${media}/list`, { language: 'en-US' })
const genreNames = new Map(genres.map(genre => [genre.id, genre.name]))
const titles = new Map()
const searches = [
  { sort: 'popularity.desc', filters: {} },
  { sort: `${isTv ? 'first_air_date' : 'primary_release_date'}.desc`, filters: {} },
  { sort: 'popularity.desc', filters: { with_genres: '16', with_original_language: 'ja' } },
]

for (let year = 2024; year <= currentYear; year++) {
  for (const { sort, filters } of searches) {
    for (let page = 1; page <= 8; page++) {
      const result = await tmdb(`discover/${media}`, {
        language: 'ru-RU', include_adult: 'false', ...(!isTv && { include_video: 'false' }),
        [`${dateField}.gte`]: `${year}-01-01`,
        [`${dateField}.lte`]: year === currentYear ? today : `${year}-12-31`,
        'vote_count.gte': '10', sort_by: sort, page, ...filters,
      })
      for (const item of result.results) {
        const title = isTv ? item.name : item.title
        const releaseDate = isTv ? item.first_air_date : item.release_date
        if (!Number.isSafeInteger(item.id) || item.id <= 0 || !title || !item.poster_path ||
          !/^\d{4}-\d{2}-\d{2}$/.test(releaseDate) || releaseDate > today) continue
        const animated = item.genre_ids.includes(16)
        const kind = animated ? (item.original_language === 'ja' ? 'anime' : 'cartoon') : media
        titles.set(item.id, {
          id: isTv ? 1000000000 + item.id : item.id, tmdb_id: item.id, tmdb_type: media,
          kind, title, original_title: isTv ? item.original_name : item.original_title, overview: item.overview,
          release_year: Number(releaseDate.slice(0, 4)), release_date: releaseDate,
          poster_path: item.poster_path, backdrop_path: item.backdrop_path ?? '',
          vote_average: item.vote_average, vote_count: item.vote_count, popularity: item.popularity,
          genres: item.genre_ids.map(id => genreNames.get(id)).filter(Boolean).join(', '),
          cast: '',
        })
      }
      if (page >= result.total_pages) break
    }
  }
}

if (!titles.size) throw new Error(`TMDB returned no eligible ${media} titles`)
const filename = isTv ? 'recent-series' : 'recent-movies'
const destination = new URL(`./catalog-data/${filename}.json`, import.meta.url)
const temporary = new URL(`./catalog-data/${filename}.${process.pid}.tmp`, import.meta.url)
const snapshot = [...titles.values()].sort((first, second) => first.id - second.id)
if (isTv) {
  for (let offset = 0; offset < snapshot.length; offset += 8) {
    await Promise.all(snapshot.slice(offset, offset + 8).map(async item => {
      const details = await tmdb(`tv/${item.tmdb_id}`, { append_to_response: 'external_ids' })
      item.imdb_id = details.external_ids?.imdb_id ?? ''
      item.tmdb_seasons = JSON.stringify((details.seasons ?? [])
        .filter(season => season.season_number > 0 && season.air_date && season.air_date <= today)
        .map(season => [season.season_number, season.episode_count]))
    }))
  }
}
await writeFile(temporary, JSON.stringify(snapshot) + '\n', { flag: 'wx' })
await rename(temporary, destination)
console.log(`Saved ${snapshot.length} TMDB ${media} titles, through ${today}`)

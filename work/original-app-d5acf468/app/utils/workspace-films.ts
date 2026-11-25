import type { CatalogFilm, CatalogSummary } from '@/cmps/views/film/view/local-catalog'
import type { Collection, FilmEntry } from '@/store/library'
import { genreNames } from './film-presentation'

const normalize = (text: string) => text.normalize('NFKD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase().trim()
const englishKeys = "qwertyuiop[]asdfghjkl;'zxcvbnm,.`"
const russianKeys = 'йцукенгшщзхъфывапролджэячсмитьбюё'

export function alternateCatalogQuery(query: string) {
  const lowered = query.toLowerCase().trim()
  const [from, to] = /^[а-яё\s]+$/iu.test(lowered) ? [russianKeys, englishKeys] : [englishKeys, russianKeys]
  if (from === englishKeys && !/^[a-z[\];',.`\s]+$/i.test(lowered)) return ''
  const converted = Array.from(lowered, letter => to[from.indexOf(letter)] ?? letter).join('')
  return converted === lowered ? '' : converted
}

export function filterCatalog(catalog: CatalogFilm[], query: string, kind: string, genre: string, actor = '', director = '', moreGenres: readonly string[] = []) {
  const words = normalize(query).split(/\s+/).filter(Boolean)
  const actorName = normalize(actor)
  const directorName = normalize(director)
  const requestedGenres = [genre, ...moreGenres].filter(Boolean)
  return catalog.filter(item => {
    if (kind !== 'all' && (item.kind || 'movie') !== kind) return false
    const genres = String(item.genres || '').split(', ')
    if (!requestedGenres.every(value => genres.includes(value))) return false
    if (actorName && !item.cast.split('|').some(name => normalize(name) === actorName)) return false
    if (directorName && !String(item.director || '').split('|').some(name => normalize(name) === directorName)) return false
    if (!words.length) return true
    const text = normalize([item.title, item.original_title, item.search_aliases, item.cast, item.director, item.release_year, ...genres.map(name => genreNames[name] || name)].join(' '))
    return words.every(word => text.includes(word))
  })
}
export function savedFilms(catalog: CatalogSummary[], entries: Record<string, FilmEntry>, collections: Collection[]) {
  const collectionIds = new Set(collections.flatMap(collection => collection.films))
  const ids = new Set([...Object.keys(entries).map(Number), ...collectionIds])
  const index = new Map(catalog.map(film => [film.id, film]))
  return [...ids].filter(id => {
    const entry = entries[id]
    return !!(entry?.watched || entry?.watchlist || entry?.favorite || entry?.rating || entry?.review || entry?.progress || entry?.playback || collectionIds.has(id))
  }).map(id => ({ ...(index.get(id) ?? { id, title: `Произведение №${id}`, cast: '', genres: '' }), ...entries[id]?.details }) as CatalogFilm)
}

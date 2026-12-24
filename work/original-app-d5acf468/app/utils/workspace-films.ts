import type { CatalogFilm, CatalogSummary } from '@/cmps/views/film/view/local-catalog'
import type { Collection, FilmEntry } from '@/store/library'
import { genreNames } from './film-presentation'

const normalizeName = (text: string) => text.normalize('NFKD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
const personAliasGroups = [
  ['Oscar Isaac','Оскар Айзек','Оскар Исаак','Оскар Исаак Эрнандес Эстрада','Óscar Isaac Hernández Estrada'],
  ['Taron Egerton','Тэрон Эджертон','Тарон Эджертон'],
  ['Ethan Hawke','Итан Хоук'],
  ['Leonardo DiCaprio','Леонардо Ди Каприо','Леонардо ДиКаприо'],
  ['Wes Anderson','Уэс Андерсон','Уэсс Андерсон'],
] as const
const personAliases=new Map<string,string>(personAliasGroups.flatMap(group=>group.map(name=>[normalizeName(name),group[0]] as [string,string])))
export const personSearchName=(name:string)=>personAliases.get(normalizeName(name))??name.trim()
export const normalizePersonName=(name:string)=>normalizeName(personSearchName(name))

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

type SearchFields = { genres: string[]; text?: string; actors?: string[]; directors?: string[] }

// The API catalog is immutable after startup. Keep derived fields scoped to that
// catalog, and build expensive text/name indexes only when a query needs them.
export function createCatalogFilter(catalog: CatalogFilm[]) {
  const index = new WeakMap<CatalogFilm, SearchFields>()
  return (query: string, kind: string, genre: string, actor = '', director = '', moreGenres: readonly string[] = []) =>
    filterCatalog(catalog, query, kind, genre, actor, director, moreGenres, index)
}

export function filterCatalog(catalog: CatalogFilm[], query: string, kind: string, genre: string, actor = '', director = '', moreGenres: readonly string[] = [], index?: WeakMap<CatalogFilm, SearchFields>) {
  const words = normalize(query).split(/\s+/).filter(Boolean)
  const actorName = normalizePersonName(actor)
  const directorName = normalizePersonName(director)
  const requestedGenres = [genre, ...moreGenres].filter(Boolean)
  return catalog.filter(item => {
    if (kind !== 'all' && (item.kind || 'movie') !== kind) return false
    if (!requestedGenres.length && !actorName && !directorName && !words.length) return true
    let fields = index?.get(item)
    if (!fields) {
      fields = { genres: String(item.genres || '').split(', ') }
      index?.set(item, fields)
    }
    const { genres } = fields
    if (!requestedGenres.every(value => genres.includes(value))) return false
    if (actorName && !(fields.actors ??= String(item.cast || '').split('|').map(normalizePersonName)).includes(actorName)) return false
    if (directorName && !(fields.directors ??= String(item.director || '').split('|').map(normalizePersonName)).includes(directorName)) return false
    if (!words.length) return true
    const text = fields.text ??= normalize([item.title, item.original_title, item.search_aliases, item.cast, item.director, item.release_year, ...genres.map(name => genreNames[name] || name)].join(' '))
    return words.every(word => text.includes(word))
  })
}

export function savedFilms(catalog: CatalogSummary[], entries: Record<string, FilmEntry>, collections: Collection[]) {
  const collectionIds = new Set(collections.flatMap(collection => collection.films))
  const ids = new Set([...Object.keys(entries).map(Number), ...collectionIds])
  const index = new Map(catalog.map(film => [film.id, film]))
  return [...ids].filter(id => {
    const entry = entries[id]
    return !!(entry?.watched || entry?.watchlist || entry?.favorite || entry?.rating || entry?.review || entry?.progress || entry?.resumeEpisode || entry?.playback || collectionIds.has(id))
  }).map(id => ({ ...(index.get(id) ?? { id, title: `Произведение №${id}`, cast: '', genres: '' }), ...entries[id]?.details }) as CatalogFilm)
}

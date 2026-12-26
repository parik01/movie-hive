import type { CatalogSummary } from './local-catalog'
import { narutoMovieIds } from './naruto-movies'
import { curatedFranchises } from './curated-franchises'
import { verifiedFilmContinuities } from './verified-film-continuities'

// Explicit story continuities for entries missing a collection ID in the catalog.
// These are catalog/TMDB movie IDs, not title-based guesses. Do not merge reboots.
const knownFilmSeries = [
  ...curatedFranchises,
  ...verifiedFilmContinuities,
  { key: 'naruto-movies', title: 'Наруто · полнометражные фильмы', ids: narutoMovieIds },
  { key: 'spider-man-holland', title: 'Человек-паук · Том Холланд', ids: [315635, 429617, 634649, 969681] },
  { key: 'spider-man-raimi', title: 'Человек-паук · Тоби Магуайр', ids: [557, 558, 559] },
  { key: 'spider-man-webb', title: 'Новый Человек-паук · Эндрю Гарфилд', ids: [1930, 102382] },
  { key: 'scream', title: 'Крик', ids: [4232, 4233, 4234, 41446, 646385, 934433, 1159559] },
  { key: 'final-destination', title: 'Пункт назначения', ids: [9532, 9358, 9286, 19912, 55779, 574475] },
  { key: 'conjuring', title: 'Заклятие', ids: [138843, 259693, 423108, 1038392] },
  { key: 'insidious', title: 'Астрал', ids: [49018, 91586, 280092, 406563, 614479, 1291595] },
  { key: 'saw', title: 'Пила', ids: [176, 215, 214, 663, 11917, 22804, 41439, 298250, 602734, 951491] },
  { key: 'it', title: 'Оно', ids: [346364, 474350] },
  { key: 'smile', title: 'Улыбка', ids: [882598, 1100782] },
  { key: 'terrifier', title: 'Ужасающий', ids: [420634, 663712, 1034541] },
  { key: 'halloween-remake', title: 'Хэллоуин · перезапуск', ids: [2082, 24150] },
  { key: 'halloween-2018', title: 'Хэллоуин · новая трилогия', ids: [424139, 610253, 616820] },
  { key: 'avatar', title: 'Аватар', ids: [19995, 76600, 83533] },
  { key: 'mission-impossible', title: 'Миссия невыполнима', ids: [954, 955, 956, 56292, 177677, 353081, 575264, 575265] },
  { key: 'zootopia', title: 'Зверополис', ids: [269149, 1084242] },
  { key: 'toy-story', title: 'История игрушек', ids: [862, 863, 10193, 301528, 1084244] },
  { key: 'harry-potter', title: 'Гарри Поттер', ids: [671, 672, 673, 674, 675, 767, 12444, 12445] },
  { key: 'fantastic-beasts', title: 'Фантастические твари', ids: [259316, 338952, 338953] },
  { key: 'unbreakable', title: 'Неуязвимый · Сплит · Стекло', ids: [9741, 381288, 450465] },
] as const
export interface FranchiseDefinition { key: string; title?: string; ids: readonly number[] }
export const franchiseAchievementKey = (ids: readonly number[]) => 'franchise:' + Math.min(...ids)
let registryPromise: Promise<FranchiseDefinition[]> | undefined
export function loadFranchiseRegistry(): Promise<FranchiseDefinition[]> {
  registryPromise ??= import('./franchise-index').then(({ indexedCollections }) => {
    const explicit = knownFilmSeries.map(group => ({ key: franchiseAchievementKey(group.ids), title: group.title, ids: group.ids }))
    const reserved = new Set<number>(explicit.flatMap(group => [...group.ids]))
    const result = new Map<string, FranchiseDefinition>(explicit.map(group => [group.key, group]))
    for (const collection of indexedCollections) {
      const ids = [...new Set(collection)].filter(id => !reserved.has(id))
      if (ids.length < 2) continue
      const key = franchiseAchievementKey(ids)
      if (!result.has(key)) result.set(key, { key, ids })
    }
    return [...result.values()].sort((a, b) => Math.min(...a.ids) - Math.min(...b.ids))
  }).catch(error => { registryPromise = undefined; throw error })
  return registryPromise
}
export function knownFilmSeriesFor(id: number) {
  return knownFilmSeries.find(group => (group.ids as readonly number[]).includes(id))
}
let indexedGroups: Promise<Map<number, readonly number[]>> | undefined
export async function indexedFilmIds(id: number) {
  const explicit = knownFilmSeriesFor(id)
  if (explicit) return explicit.ids
  indexedGroups ??= import('./franchise-index').then(({ indexedCollections }) =>
    new Map(indexedCollections.flatMap(ids => ids.map(id => [id, ids] as const))))
    .catch(error => { indexedGroups = undefined; throw error })
  return (await indexedGroups).get(id)?.filter(part => !knownFilmSeriesFor(part))
}
export function orderedFilmParts<T extends CatalogSummary>(items: T[], ids?: readonly number[]): T[] {
  const unique = [...new Map(items.map(item => [item.id, item])).values()]
  if (ids) {
    const byId = new Map(unique.map(item => [item.id, item]))
    return ids.flatMap(id => { const item = byId.get(id); return item ? [item] : [] })
  }
  return unique.sort((a, b) => {
    const year = (item: T) => Number(item.release_year) || 9999
    return year(a) - year(b) || String(a.release_date || '9999').localeCompare(String(b.release_date || '9999')) || a.id - b.id
  })
}

import type { loadCatalogData } from '../catalog-data'

type CatalogData = Pick<ReturnType<typeof loadCatalogData>, 'russianLabels' | 'localizedDetails' | 'catalogById'>
const cyrillic = /[А-Яа-яЁё]/

/** Replaces the English text of an upstream film batch with the local Russian catalogue. */
export function localizeFilms(body: string, { russianLabels, localizedDetails, catalogById }: CatalogData) {
  const films = JSON.parse(body)
  if (!Array.isArray(films)) throw new Error('Invalid film batch')
  for (const film of films) {
    const id = Number(film.id)
    const label = russianLabels[String(film.id)]
    if (label) { film.original_title = film.title; film.title = label.title }
    if (localizedDetails[id]) Object.assign(film, localizedDetails[id])
    if (id === 635910) film.overview = 'Во время плавания из Карпат в Лондон экипаж торгового судна сталкивается с опасным существом.'
    const local = catalogById.get(id)
    if (local) {
      if (cyrillic.test(local.title)) film.title = local.title
      if (cyrillic.test(String(local.overview || ''))) film.overview = local.overview
    }
  }
  return JSON.stringify(films)
}

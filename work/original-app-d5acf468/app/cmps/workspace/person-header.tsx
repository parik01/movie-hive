import { useEffect, useMemo, useState } from 'react'
import { Star } from 'lucide-react'
import { useLibrary } from '@/store/library'
import { useWorkspace } from '@/store/workspace'
import { actorInitials } from '@/utils/film-presentation'
import { usePersonName } from '@/utils/person-name'
import { sitePosterUrl } from '@/utils/poster-delivery'
import { loadCatalogDetails, loadCatalogPage, type CatalogSummary } from '../views/film/view/local-catalog'
import { pluralWorks } from './poster-tile'
import './person-header.css'

type Role = 'actor' | 'director'
const roleLabels: Record<Role, string> = { actor: 'Актёр', director: 'Режиссёр' }
const names = (value: unknown) => String(value ?? '').split('|').map(name => name.trim().toLocaleLowerCase())

/** Who the filmography below belongs to, and how much of it has been seen. */
export function PersonHeader({ actor, director, items, total }: { actor: string; director: string; items?: CatalogSummary[]; total?: number }) {
  const role: Role = actor ? 'actor' : 'director'
  const other: Role = actor ? 'director' : 'actor'
  const name = actor || director
  const personName = usePersonName()
  const films = useLibrary(state => state.films)
  const [photo, setPhoto] = useState('')
  const [otherTotal, setOtherTotal] = useState(0)
  const sample = items?.slice(0, 4).map(item => item.id).join(',')

  useEffect(() => {
    if (!sample) return
    const request = new AbortController()
    void (async () => {
      for (const id of sample.split(',').map(Number)) {
        const details = await loadCatalogDetails(id, AbortSignal.any([request.signal, AbortSignal.timeout(8000)])).catch(() => undefined)
        if (request.signal.aborted) return
        let photos: Record<string, string> = {}
        try { photos = JSON.parse(String(details?.film?.people_photos || '{}')) } catch { /* No photo then. */ }
        const path = Object.entries(photos).find(([key]) => key.toLocaleLowerCase() === name.toLocaleLowerCase())?.[1]
        if (path) { setPhoto(sitePosterUrl(path.startsWith('https://') ? path : `/poster-image/w185${path}`)); return }
      }
    })()
    return () => request.abort()
  }, [sample, name])
  useEffect(() => {
    const request = new AbortController()
    loadCatalogPage({ query: '', kind: 'all', genre: '', actor: '', director: '', pageNumber: 1, [other]: name }, AbortSignal.any([request.signal, AbortSignal.timeout(8000)]))
      .then(page => { if (!request.signal.aborted) setOtherTotal(page.total) }).catch(() => {})
    return () => request.abort()
  }, [name, other])

  const mine = useMemo(() => {
    const own = Object.values(films).filter(entry => names(role === 'actor' ? entry.details?.cast : entry.details?.director).includes(name.toLocaleLowerCase()))
    const ratings = own.flatMap(entry => entry.rating ? [entry.rating] : [])
    return { watched: own.filter(entry => entry.watched).length, average: ratings.length ? ratings.reduce((sum, value) => sum + value, 0) / ratings.length : 0 }
  }, [films, name, role])
  const shown = personName(name)
  return <section className='person-header' aria-label={`${roleLabels[role]}: ${shown}`}>
    <span className='person-header-photo' aria-hidden='true'>{actorInitials(shown)}{photo && <img src={photo} alt='' onError={() => setPhoto('')} />}</span>
    <div>
      <p>{roleLabels[role]}</p>
      <h2>{shown}</h2>
      {shown !== name && <p>{name}</p>}
      <p className='person-header-facts'>{total !== undefined && <span>{total.toLocaleString('ru')} {pluralWorks(total)} в каталоге</span>}
        {mine.watched > 0 && <span>Вы посмотрели {mine.watched}</span>}
        {mine.average > 0 && <span><Star size={13} fill='currentColor' aria-hidden='true' />{mine.average.toLocaleString('ru', { maximumFractionDigits: 1 })} ваша средняя оценка</span>}</p>
      {otherTotal > 0 && <button type='button' onClick={() => useWorkspace.getState().browseCatalog({ [other]: name })}>{other === 'director' ? 'Как режиссёр' : 'Как актёр'} · {otherTotal}</button>}
    </div>
  </section>
}

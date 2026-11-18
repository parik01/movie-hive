import { useEffect, useMemo, useState } from 'react'
import { Award, Check } from 'lucide-react'
import { useLibrary } from '@/store/library'
import { useWorkspace } from '@/store/workspace'
import { Film } from '@/vf/utils/films'
import { CATALOG_PAGE_SIZE, loadCatalogSeries, type CatalogSeries } from '../views/film/view/local-catalog'
import './profile-milestones.css'

export function Achievements() {
  const { films, collections } = useLibrary()
  const entries = Object.values(films)
  const watched = entries.filter(entry => entry.watched).length
  const goals = [
    { title: 'Первый просмотр', count: watched, target: 1 },
    { title: '10 просмотренных', count: watched, target: 10 },
    { title: '5 оценок', count: entries.filter(entry => entry.rating).length, target: 5 },
    { title: 'Первое мнение', count: entries.filter(entry => entry.review?.trim()).length, target: 1 },
    { title: 'Первая коллекция', count: collections.length, target: 1 },
  ]
  return <section className='profile-milestones' aria-labelledby='profile-achievements-title'>
    <h2 id='profile-achievements-title'>Достижения</h2>
    <ul>{goals.map(goal => <li key={goal.title}>
      <Award size={20} aria-hidden='true' />
      <span>{goal.title}</span>
      <strong>{goal.count >= goal.target ? 'Открыто' : `${goal.count} из ${goal.target}`}</strong>
    </li>)}</ul>
  </section>
}

export function ViewingProgress() {
  const films = useLibrary(state => state.films)
  const openFilm = useWorkspace(state => state.openFilm)
  const watchedIds = useMemo(() => Object.entries(films).filter(([, entry]) => entry.watched).map(([id]) => id).join(','), [films])
  const [groups, setGroups] = useState<CatalogSeries[]>([])
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  useEffect(() => {
    const request = new AbortController()
    const ids = watchedIds ? watchedIds.split(',').map(Number) : []
    const batches = []
    for (let index = 0; index < ids.length; index += CATALOG_PAGE_SIZE) {
      batches.push(ids.slice(index, index + CATALOG_PAGE_SIZE))
    }
    setStatus('loading')
    Promise.all(batches.map(batch => loadCatalogSeries(batch, request.signal))).then(result => {
      if (request.signal.aborted) return
      setGroups([...new Map(result.flat().map(group => [group.key, group])).values()])
      setStatus('ready')
    }).catch(() => { if (!request.signal.aborted) setStatus('error') })
    return () => request.abort()
  }, [watchedIds])

  const episodes = Object.values(films).flatMap(entry => entry.progress && entry.details
    ? [{ film: new Film(entry.details), progress: entry.progress, watched: entry.watched }] : [])
  return <section className='profile-milestones' aria-labelledby='profile-progress-title'>
    <h2 id='profile-progress-title'>Прогресс просмотра</h2>
    <h3>Сериалы и аниме</h3>
    {episodes.length ? <ul>{episodes.map(({ film, progress, watched }) => <li key={film.tmdbId}>
      <button onClick={() => openFilm(film)}>{film.title}</button>
      <span>Сезон {progress.season} · серия {progress.episode}{watched ? ' · Просмотрено' : ''}</span>
    </li>)}</ul> : <p>Отметь последний просмотренный эпизод в карточке сериала или аниме.</p>}
    <h3>Франшизы</h3>
    {status === 'loading' && <p role='status'>Загружаем прогресс…</p>}
    {status === 'error' && <p role='status'>Не удалось загрузить франшизы.</p>}
    {status === 'ready' && (groups.length ? <ul>{groups.map(group => {
      const count = group.members.filter(member => films[member.id]?.watched).length
      const next = group.members.find(member => !films[member.id]?.watched)
      return <li key={group.key}>
        <button onClick={() => openFilm(new Film(next ?? group.members[0]))}>{group.title}</button>
        <progress aria-label={group.title} value={count} max={group.members.length} />
        <strong>{count} из {group.members.length}{!next && <Check size={15} aria-label='Завершено' />}</strong>
      </li>
    })}</ul> : <p>Отмеченные части франшиз появятся здесь после просмотра.</p>)}
  </section>
}

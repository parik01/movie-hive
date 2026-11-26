import { useEffect, useMemo, useRef, useState } from 'react'
import { Film as FilmIcon } from 'lucide-react'
import { isEpisodeComplete, latestPlayback, useLibrary, type FilmEntry } from '@/store/library'
import { achievementLeaders, achievementProgress } from '@/store/achievement-tickets'
import { useWorkspace } from '@/store/workspace'
import { Film } from '@/vf/utils/films'
import { posterUrl } from '@/utils/film-presentation'
import { CATALOG_PAGE_SIZE, loadCatalogEpisodes, loadCatalogSeries, type CatalogSeries } from '../views/film/view/local-catalog'
import { AchievementAlbum } from './first-session-ticket'
import { EpisodeCount, ProgressPill } from '../views/film/view/episode-count'
import './profile-milestones.css'

export function Achievements() {
  const films = useLibrary(state => state.films)
  const collections = useLibrary(state => state.collections)
  const results = useLibrary(state => state.togetherResults)
  const owner = useLibrary(state => state.ownerId)
  const progress = useMemo(() => achievementProgress(films, collections, results), [films, collections, results])
  const leaders = useMemo(() => achievementLeaders(films), [films])
  return <section className='profile-milestones' aria-labelledby='profile-achievements-title'>
    <h2 id='profile-achievements-title'>Достижения</h2>
    <AchievementAlbum key={owner ?? 'guest'} progress={progress} leaders={leaders} />
    <FranchiseAchievements key={owner ?? 'guest'} />
  </section>
}

function FranchiseAchievements() {
  const films = useLibrary(state => state.films)
  const owner = useLibrary(state => state.ownerId)
  const idsKey = Object.entries(films).filter(([, entry]) => entry.watched || entry.playback?.movie?.completed).map(([id]) => id).sort().join(',')
  const [groups, setGroups] = useState<CatalogSeries[]>([])
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  useEffect(() => {
    const controller = new AbortController()
    const ids = idsKey ? idsKey.split(',').map(Number) : []
    const batches = Array.from({ length: Math.ceil(ids.length / CATALOG_PAGE_SIZE) }, (_, index) => ids.slice(index * CATALOG_PAGE_SIZE, (index + 1) * CATALOG_PAGE_SIZE))
    setStatus('loading')
    Promise.all(batches.map(batch => loadCatalogSeries(batch, controller.signal))).then(values => {
      if (controller.signal.aborted || useLibrary.getState().ownerId !== owner) return
      setGroups([...new Map(values.flat().filter(group => !group.key.startsWith('universe:')).map(group => [group.key, group])).values()])
      setStatus('ready')
    }).catch(() => { if (!controller.signal.aborted) setStatus('error') })
    return () => controller.abort()
  }, [idsKey, owner])
  const earned = new Map(Object.values(films).flatMap(entry => Object.entries(entry.franchiseAwards ?? {})))
  const rows = groups.flatMap(group => {
    const ids = [...new Set(group.expectedIds ?? group.members.map(item => item.id))]
    if (ids.length < 2) return []
    const key = 'franchise:' + Math.min(...ids)
    const count = ids.filter(id => films[id]?.watched || films[id]?.playback?.movie?.completed).length
    return [{ key, ids, count, title: group.title }]
  })
  useEffect(() => {
    if (useLibrary.getState().ownerId !== owner) return
    for (const row of rows) if (row.count === row.ids.length && !earned.has(row.key)) useLibrary.getState().claimFranchise(row.key, row.title, row.ids)
  }, [rows, earned, owner])
  const visible = new Map(rows.map(row => [row.key, { title: row.title, count: row.count, total: row.ids.length, earned: earned.has(row.key) }]))
  for (const [key, award] of earned) visible.set(key, { title: award.title, count: award.total, total: award.total, earned: true })
  return <section className='profile-franchise-achievements' aria-label='Достижения франшиз'>
    <h3>Достижения франшиз</h3>
    <p>Посмотри или отметь просмотренными все части серии, чтобы получить её достижение.</p>
    {status === 'loading' && <p role='status'>Загружаем серии…</p>}
    {status === 'error' && <p role='status'>Не удалось обновить прогресс франшиз.</p>}
    {!!visible.size && <ul>{[...visible].map(([key, item]) => <li key={key} data-earned={item.earned || undefined}><strong>{item.title}</strong><span>{item.earned ? 'Получено' : item.count + ' / ' + item.total + ' частей'}</span></li>)}</ul>}
    {status === 'ready' && !visible.size && <p>Начатые кинофраншизы появятся здесь после просмотра или отметки первой части.</p>}
  </section>
}

function SeriesRow({ film, entry, complete }: { film: Film; entry: FilmEntry; complete: boolean }) {
  const openFilm = useWorkspace(state => state.openFilm)
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState('')
  const request = useRef<AbortController>(undefined)
  useEffect(() => () => request.current?.abort(), [])
  const artwork = posterUrl(film)

  async function advance() {
    if (request.current || complete) return
    const controller = new AbortController()
    const owner = useLibrary.getState().ownerId
    request.current = controller
    setBusy(true)
    setStatus('')
    try {
      const available = (await loadCatalogEpisodes(film.tmdbId, film.imdbId, AbortSignal.any([controller.signal, AbortSignal.timeout(10_000)])))
        .slice().sort((a, b) => a.season - b.season || a.episode - b.episode)
      const library = useLibrary.getState()
      if (controller.signal.aborted || library.ownerId !== owner) return
      const current = library.films[film.tmdbId]
      const playback = latestPlayback(current)
      const [season, episode] = playback?.[0].split(':').map(Number) ?? []
      const known = available.find(item => item.season === season && item.episode === episode)
      const next = available.find(item => !isEpisodeComplete(current, item) && (!known ||
        item.season > known.season || item.season === known.season && item.episode >= known.episode))
      if (!next) {
        setStatus(available.length ? 'Следующей доступной серии нет' : 'Список серий пока недоступен')
        return
      }
      library.updateFilm(film.tmdbId, { progress: { season: next.season, episode: next.episode } })
      setStatus(useLibrary.getState().error || `Сохранено · сезон ${next.season}, серия ${next.episode}`)
    } catch { if (!controller.signal.aborted) setStatus('Не удалось загрузить серии. Попробуйте ещё раз') }
    finally { if (!controller.signal.aborted) { request.current = undefined; setBusy(false) } }
  }

  return <li className='profile-series-progress profile-series-with-poster'>
    <span className='profile-series-poster' aria-hidden='true'>
      {artwork ? <img src={artwork} alt='' loading='lazy' width={52} height={78} /> : <FilmIcon size={19} />}
    </span>
    <div>
      <div className='profile-series-heading'>
        <button type='button' onClick={() => openFilm(film)}>{film.title}</button>
        <span>{complete ? 'Завершено' : entry.progress ? `Сезон ${entry.progress.season} · серия ${entry.progress.episode}` : entry.playback ? 'Начато' : 'Не начато'}</span>
      </div>
      <EpisodeCount film={film} marker={entry.progress} watched={complete} />
      {!complete && <button className='profile-series-next' type='button' disabled={busy}
        aria-label={`Отметить следующую серию: ${film.title}`} onClick={() => void advance()}>{busy ? 'Загружаем…' : '+1 серия'}</button>}
      {status && <p role='status'>{status}</p>}
    </div>
  </li>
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

  const entries = Object.values(films)
  const episodes = entries.flatMap(entry => {
    const hasPlayback = Object.values(entry.playback ?? {}).some(position =>
      position.time > 0 || position.completed || position.nextEpisode || position.seriesEnded)
    if (!entry.details || !(entry.progress || hasPlayback || entry.watched)) return []
    const film = new Film(entry.details)
    return film.mediaType === 'tv' ? [{ film, entry, complete: !!entry.watched || !!latestPlayback(entry)?.[1].seriesEnded }] : []
  })
  const active = episodes.filter(item => !item.complete)
  const complete = episodes.filter(item => item.complete)
  const rows = (items: typeof episodes) => <ul>{items.map(item => <SeriesRow key={item.film.tmdbId} {...item} />)}</ul>
  return <section className='profile-milestones' aria-labelledby='profile-progress-title'>
    <h2 id='profile-progress-title'>Прогресс просмотра</h2>
    <h3>Сериалы и аниме</h3>
    {!!active.length && <section><h4>Смотрю сейчас</h4>{rows(active)}</section>}
    {!!complete.length && <details className='profile-completed-series'><summary>Завершено · {complete.length}</summary>{rows(complete)}</details>}
    {!episodes.length && <p>Отметь последний просмотренный эпизод в карточке сериала или аниме.</p>}
    <h3>Франшизы</h3>
    {status === 'loading' && <p role='status'>Загружаем прогресс…</p>}
    {status === 'error' && <p role='status'>Не удалось загрузить франшизы.</p>}
    {status === 'ready' && (groups.length ? <ul>{groups.map(group => {
      const count = group.members.filter(member => films[member.id]?.watched).length
      const next = group.members.find(member => !films[member.id]?.watched)
      return <li className='profile-franchise-progress' key={group.key}>
        <button onClick={() => openFilm(new Film(next ?? group.members[0]))}>{group.title}</button>
        <ProgressPill label={group.title} count={count} total={group.members.length} tone='franchise' />
        {next && <button type='button' className='profile-franchise-next' onClick={() => openFilm(new Film(next))}>Дальше: {next.title}{next.release_year ? ` (${next.release_year})` : ''}</button>}
        <details><summary>Все части · {group.members.length}</summary><ol className='profile-franchise-parts'>
          {group.members.map(item => {
            const art = posterUrl(new Film(item))
            return <li key={item.id}><button type='button' onClick={() => openFilm(new Film(item))}>
              {art && <img src={art} alt='' loading='lazy' />}
              <span>{item.title}</span>{films[item.id]?.watched && <small>Просмотрено</small>}
            </button></li>
          })}
        </ol></details>
      </li>
    })}</ul> : <p>Отмеченные части франшиз появятся здесь после просмотра.</p>)}
  </section>
}

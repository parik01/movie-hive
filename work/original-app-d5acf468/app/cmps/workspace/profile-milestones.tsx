import { useEffect, useMemo, useRef, useState } from 'react'
import { viewingInsights, thematicAchievements } from '@/store/viewing-insights'
import { Film as FilmIcon, Trophy } from 'lucide-react'
import { findFranchiseAwardInIndex, isEpisodeComplete, latestPlayback, useLibrary, type FilmEntry } from '@/store/library'
import { achievementLeaders, achievementProgress } from '@/store/achievement-tickets'
import { useWorkspace } from '@/store/workspace'
import { Film } from '@/vf/utils/films'
import { posterUrl } from '@/utils/film-presentation'
import { CATALOG_PAGE_SIZE, loadCatalogEpisodes, loadCatalogSeries, lookupCatalog, type CatalogSeries } from '../views/film/view/local-catalog'
import { franchiseAchievementKey, loadFranchiseRegistry, orderedFilmParts, type FranchiseDefinition } from '../views/film/view/franchise-order'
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
    <ThematicAchievements films={films} />
    <FranchiseAchievements key={owner ?? 'guest'} />
  </section>
}

function ThematicAchievements({ films }: { films: Record<string, FilmEntry> }) {
  const awards = useMemo(() => thematicAchievements(viewingInsights(films)), [films])
  return <section className='profile-franchise-achievements' aria-label='Тематические достижения'>
    <h3>Тематические достижения</h3>
    <ul>{awards.map(award => <li key={award.key} data-earned={award.count >= award.target || undefined}>
      <div><strong><Trophy size={15} aria-hidden='true'/> {award.title}</strong><p>{award.condition}</p></div>
      <span>{award.count >= award.target ? 'Получено' : award.count + ' / ' + award.target}</span>
      <progress aria-label={award.title} value={Math.min(award.count, award.target)} max={award.target}/>
    </li>)}</ul>
  </section>
}
function FranchiseAchievements() {
  const films = useLibrary(state => state.films)
  const owner = useLibrary(state => state.ownerId)
  const idsKey = Object.entries(films).filter(([, entry]) => entry.watched || entry.playback?.movie?.completed).map(([id]) => id).sort().join(',')
  const [registry, setRegistry] = useState<FranchiseDefinition[]>([])
  const [groups, setGroups] = useState<CatalogSeries[]>([])
  const [names, setNames] = useState<Record<string, string>>({})
  const [artwork, setArtwork] = useState<Record<string,string>>({})
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [filter, setFilter] = useState<'all' | 'active' | 'earned' | 'locked'>('all')
  const [page, setPage] = useState(1)
  const perPage = 24
  useEffect(() => {
    let active = true
    loadFranchiseRegistry().then(result => { if (active) { setRegistry(result); setStatus('ready') } })
      .catch(() => { if (active) setStatus('error') })
    return () => { active = false }
  }, [])
  useEffect(() => {
    const controller = new AbortController()
    const ids = idsKey ? idsKey.split(',').map(Number) : []
    const batches = Array.from({ length: Math.ceil(ids.length / CATALOG_PAGE_SIZE) }, (_, index) => ids.slice(index * CATALOG_PAGE_SIZE, (index + 1) * CATALOG_PAGE_SIZE))
    Promise.all(batches.map(batch => loadCatalogSeries(batch, controller.signal))).then(values => {
      if (controller.signal.aborted || useLibrary.getState().ownerId !== owner) return
      setGroups(values.flat().filter(group => !group.key.startsWith('universe:')))
    }).catch(() => {}) // The complete local index remains available when the server is unavailable.
    return () => controller.abort()
  }, [idsKey, owner])
  const earned = useMemo(() => new Map(Object.values(films).flatMap(entry => Object.entries(entry.franchiseAwards ?? {}))), [films])
  const rows = useMemo(() => {
    const definitions = new Map(registry.map(group => [group.key, group]))
    for (const group of groups) {
      const ids = [...new Set(group.expectedIds ?? group.members.map(item => item.id))]
      if (ids.length < 2) continue
      const key = franchiseAchievementKey(ids)
      const old = definitions.get(key)
      definitions.set(key, { key, ids: [...new Set([...(old?.ids ?? []), ...ids])], title: old?.title || group.title })
    }
    return [...definitions.values()].map(group => {
      const award=findFranchiseAwardInIndex(earned,group.key,group.ids,group.title||names[group.key])
      return {...group,count:group.ids.filter(id=>films[id]?.watched||films[id]?.playback?.movie?.completed).length,award,earned:!!award}
    })
  }, [registry, groups, films, earned, names])
  const complete = useMemo(()=>rows.filter(row => row.count === row.ids.length && !row.earned && (!!(row.title||names[row.key]) || !row.ids.some(id=>earned.has('franchise:'+id)))),[rows,names,earned])
  useEffect(() => {
    if (useLibrary.getState().ownerId !== owner) return
    for (const row of complete) useLibrary.getState().claimFranchise(row.key, row.title || names[row.key] || 'Киносерия №' + Math.min(...row.ids), row.ids)
  }, [complete, names, owner])
  const visible = useMemo(() => {
    const items = rows.map(row => ({ key: row.key, ids: row.ids, title: row.title || names[row.key] || row.award?.award.title || 'Киносерия №' + Math.min(...row.ids), count: row.count, total: row.ids.length, earned: row.earned, awardKey:row.award?.key, earnedTotal:row.award?.award.total }))
    for (const [key, award] of earned) if (!items.some(item => item.key === key || item.awardKey===key)) items.push({ key, ids: [], title: award.title, count: award.total, total: award.total, earned: true, awardKey:key, earnedTotal:award.total })
    return items.sort((a, b) => Number(b.earned) - Number(a.earned) || Number(b.count > 0) - Number(a.count > 0) || a.key.localeCompare(b.key, undefined, { numeric: true }))
  }, [rows, names, earned])
  const filtered = visible.filter(item => filter === 'all' || (filter === 'earned' ? item.earned : filter === 'active' ? !item.earned && item.count > 0 : !item.earned && item.count === 0))
  const pages = Math.max(1, Math.ceil(filtered.length / perPage))
  const currentPage = Math.min(page, pages)
  const shown = filtered.slice((currentPage - 1) * perPage, currentPage * perPage)
  const nameIds = shown.filter(item => item.ids.length && (!artwork[item.key] || item.title.startsWith('Киносерия №'))).map(item => item.key).join(',')
  useEffect(() => {
    if (!nameIds) return
    const controller = new AbortController()
    const selected = rows.filter(row => nameIds.split(',').includes(row.key))
    const ids = [...new Set(selected.flatMap(row => row.ids.slice(0,2)))]
    const batches = Array.from({length: Math.ceil(ids.length / CATALOG_PAGE_SIZE)}, (_, index) => ids.slice(index * CATALOG_PAGE_SIZE, (index + 1) * CATALOG_PAGE_SIZE))
    void Promise.all(batches.map(batch => lookupCatalog(batch.join(','), AbortSignal.any([controller.signal, AbortSignal.timeout(10000)])))).then(values => {
      if (controller.signal.aborted) return
      const byId = new Map(values.flat().map(item => [item.id, item]))
      const resolved = Object.fromEntries(selected.flatMap(row => {
        const first = orderedFilmParts(row.ids.flatMap(id => byId.get(id) ?? []))[0]
        return first ? [[row.key, first.title]] : []
      }))
      setNames(old => ({...old, ...resolved}))
      const covers = Object.fromEntries(selected.map(row => { const item = row.ids.map(id=>byId.get(id)).find(Boolean); return [row.key, item ? posterUrl(new Film(item)) || '-' : '-'] }))
      setArtwork(old=>({...old,...covers}))
    }).catch(() => {})
    return () => controller.abort()
  }, [nameIds]) 
  return <section className='profile-franchise-achievements' aria-label='Достижения франшиз'>
    <h3>Достижения франшиз · {visible.length}</h3>
    <p>Посмотри или отметь просмотренными все части серии, чтобы получить её достижение.</p>
    <div className='profile-franchise-filters' role='group' aria-label='Фильтр достижений'>
      {([['all','Все'],['active','В процессе'],['earned','Получено'],['locked','Не начато']] as const).map(([key, label]) => <button type='button' key={key} aria-pressed={filter === key} onClick={() => { setFilter(key); setPage(1) }}>{label}</button>)}
    </div>
    {status === 'loading' && <p role='status'>Загружаем полный индекс франшиз…</p>}
    {status === 'error' && <p role='status'>Не удалось загрузить полный индекс франшиз.</p>}
    {!!shown.length && <ul>{shown.map(item => <li key={item.key} data-earned={item.earned || undefined}><div className='hive-award-medal'>{artwork[item.key] && artwork[item.key]!=='-' ? <img src={artwork[item.key]} alt='' loading='lazy' decoding='async'/> : <FilmIcon size={26}/>}<span><Trophy size={17}/></span></div><div className='hive-award-copy'>{item.ids.length ? <a href={'/franchise/'+item.ids[0]+'/series'}><strong>{item.title}</strong></a> : <strong>{item.title}</strong>}<span>{item.earned ? 'Получено' + (item.count<item.total ? ' · сейчас '+item.count+' / '+item.total+' частей' : '') : item.count + ' / ' + item.total + ' частей'}</span><progress aria-label={'Прогресс: '+item.title} value={item.count} max={Math.max(1,item.total)}/></div></li>)}</ul>}
    {status === 'ready' && !shown.length && <p>В этой категории пока нет достижений.</p>}
    {pages > 1 && <div className='profile-franchise-filters'><button type='button' disabled={currentPage <= 1} onClick={() => setPage(currentPage - 1)}>Назад</button><span>{currentPage} / {pages}</span><button type='button' disabled={currentPage >= pages} onClick={() => setPage(currentPage + 1)}>Далее</button></div>}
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
        <span>{complete ? 'Завершено' : entry.progress ? `Сезон ${entry.progress.season} · серия ${entry.progress.episode}` : entry.resumeEpisode ? `Отметка · С${entry.resumeEpisode.season} Э${entry.resumeEpisode.episode}` : entry.playback ? 'Начато' : 'Не начато'}</span>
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
    if (!entry.details || !(entry.progress || entry.resumeEpisode || hasPlayback || entry.watched)) return []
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

import * as Dialog from '@radix-ui/react-dialog'
import { Check, CheckCheck, FolderPlus, Heart, Plus, Shuffle, Star, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { selectIsSelectMode, useShallowState } from '@/store'
import { useLibrary } from '@/store/library'
import { useWorkspace } from '@/store/workspace'
import { actorInitials, genreNames, kindNames, posterUrl, snapshotFilm } from '@/utils/film-presentation'
import { Film } from '@/vf/utils/films'
import config from '@/config'
import { EpisodeProgress } from './episode-progress'
import { FilmCardPlayback } from './film-card-playback'
import { loadCatalogDetails, loadSimilarFilm, type CatalogDetails, type CatalogFilters, type CatalogSummary } from './local-catalog'
import './film-card.css'

const ratingLabel = (value: number) => value.toLocaleString('ru-RU', { maximumFractionDigits: 1 })
const personPhoto = (path: string) => path.startsWith('https://') ? path : `https://image.tmdb.org/t/p/w185${path}`

export function FilmCardDialog() {
  const { activeFilm: hiveFilm, open: hiveOpen, close: closeHive } = useShallowState(state => ({
    activeFilm: state.film, open: selectIsSelectMode(state), close: state.exitSelectMode,
  }))
  const { selectedFilm, page, closeFilm, browseCatalog } = useWorkspace()
  const open = !!selectedFilm || (page === 'hive' && hiveOpen)
  const activeFilm = selectedFilm ?? hiveFilm
  const close = () => { if (selectedFilm) closeFilm(); else closeHive() }
  const [selection, setSelection] = useState<Film>()
  const captured = useRef(false)
  const [details, setDetails] = useState<{ id: number; data: CatalogDetails }>()
  const [retry, setRetry] = useState(0)
  const [catalogError, setCatalogError] = useState(false)
  const [similarLoading, setSimilarLoading] = useState(false)
  const similarRequest = useRef<AbortController | undefined>(undefined)
  const [relatedMessage, setRelatedMessage] = useState('')
  const shown = useRef(new Set<number>())
  const [collectionsOpen, setCollectionsOpen] = useState(false)
  const [collectionName, setCollectionName] = useState('')
  const [draft, setDraft] = useState('')
  const [reviewSaved, setReviewSaved] = useState(false)
  const [hoverRating, setHoverRating] = useState(0)
  const [posterError, setPosterError] = useState(false)
  const scrollRef = useRef<HTMLDivElement>(null)
  const library = useLibrary()
  const currentDetails = details && details.id === selection?.tmdbId ? details.data : undefined
  const film = useMemo(() => {
    if (!selection || !currentDetails?.film) return selection
    return new Film({ ...snapshotFilm(selection), ...currentDetails.film })
  }, [selection, currentDetails])
  const loading = !!selection && !currentDetails && !catalogError
  const entry = film ? library.films[film.tmdbId] ?? {} : {}
  const related = currentDetails?.related ?? []
  const watchedParts = Number(!!entry.watched) + related.filter(item => library.films[item.id]?.watched).length

  useEffect(() => {
    if (!open) { captured.current = false; setSelection(undefined); return }
    if (!captured.current && activeFilm) {
      captured.current = true
      setSelection(activeFilm)
      shown.current = new Set([activeFilm.tmdbId])
    }
  }, [open, activeFilm])

  useEffect(() => {
    if (!open || !selection) return
    const request = new AbortController()
    const id = selection.tmdbId
    setDetails(undefined)
    setCatalogError(false)
    loadCatalogDetails(id, request.signal)
      .then(data => { if (!request.signal.aborted) setDetails({ id, data }) })
      .catch(() => { if (!request.signal.aborted) setCatalogError(true) })
    return () => {
      request.abort()
      similarRequest.current?.abort()
      similarRequest.current = undefined
      setSimilarLoading(false)
    }
  }, [open, selection, retry])
  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = 0
    setDraft(film ? useLibrary.getState().films[film.tmdbId]?.review ?? '' : '')
    setReviewSaved(false); setRelatedMessage(''); setCollectionsOpen(false)
    setHoverRating(0); setPosterError(false); setCollectionName('')
  }, [film?.tmdbId])

  const cast = film?.cast?.slice(0, 4) ?? []
  const backdrop = film?.backdrop.startsWith('/') ? config.backdropBaseUrl + film.backdrop : undefined
  const updateEntry = (id: number, patch: Parameters<typeof library.updateFilm>[1]) => library.updateFilm(id, { ...patch, ...(film ? { details: snapshotFilm(film) } : {}) })
  const membershipCount = film ? library.collections.filter(item => item.films.includes(film.tmdbId)).length : 0
  const saveReview = () => {
    if (!film) return
    updateEntry(film.tmdbId, { review: draft.trim() })
    setReviewSaved(!useLibrary.getState().error)
  }
  const findSimilar = async () => {
    if (!film || similarRequest.current) return
    const request = new AbortController()
    similarRequest.current = request
    setSimilarLoading(true)
    setRelatedMessage('')
    try {
      const next = await loadSimilarFilm(film, shown.current, request.signal)
      if (request.signal.aborted) return
      if (!next) { setRelatedMessage('В доступной подборке больше нет похожих фильмов.'); return }
      openRelated(next)
    } catch {
      if (!request.signal.aborted) setRelatedMessage('Не удалось подобрать похожий фильм. Попробуйте ещё раз.')
    } finally {
      if (similarRequest.current === request) {
        similarRequest.current = undefined
        setSimilarLoading(false)
      }
    }
  }
  const openRelated = (item: CatalogSummary) => {
    shown.current.add(item.id)
    setSelection(new Film(item))
  }
  const openFilteredCatalog = (filter: Partial<Pick<CatalogFilters, 'genre' | 'actor' | 'director'>>) => {
    close()
    browseCatalog(filter)
  }

  return <Dialog.Root open={open} onOpenChange={value => { if (!value) close() }}>
    <Dialog.Portal>
      <Dialog.Overlay className='film-card-overlay' />
      <Dialog.Content className='film-card-dialog' aria-describedby='film-card-description'
        onPointerMove={event => event.stopPropagation()} onWheel={event => event.stopPropagation()}>
        <Dialog.Close className='film-card-close' aria-label='Закрыть карточку'><X size={20} /></Dialog.Close>
        <div className='film-card-scroll' ref={scrollRef}>
        {film ? <>
          <div className='film-card-backdrop' aria-hidden='true'>
            {backdrop && <img key={backdrop} src={backdrop} alt='' decoding='async' onError={event => { event.currentTarget.hidden = true }} />}
          </div>
          <aside className='film-card-poster-column'>
            <div className='film-card-poster'>
              {!posterError && posterUrl(film)
                ? <img src={posterUrl(film)} alt={`Постер: ${film.title}`} onError={() => setPosterError(true)} />
                : <span>Постер пока недоступен</span>}
            </div>
            <button className='film-card-similar' onClick={findSimilar} disabled={similarLoading || loading}>
              <Shuffle size={17} />{similarLoading ? 'Подбираем фильм…' : 'Похожие фильмы'}
            </button>
            <p className='film-card-hint'>По жанрам и известным актёрам</p>
            {relatedMessage && <p role='status' className='film-card-hint'>{relatedMessage}</p>}
          </aside>
          <div className='film-card-details'>
            <FilmCardPlayback key={film.tmdbId} film={film} progress={entry.progress} />
            <div className='film-card-eyebrow'>{kindNames[film.kind].toLocaleUpperCase('ru')} <span>{film.year || '—'}</span></div>
            <Dialog.Title className='film-card-title'>{film.title}</Dialog.Title>
            <div className='film-card-meta'>
              <span className='film-card-score'><Star size={15} fill='currentColor' />{Number.isFinite(film.rating) ? ratingLabel(film.rating / 10) : '—'} <small>{film.kind === 'movie' ? 'TMDB' : 'Рейтинг'}</small></span>
              {film.genres?.map(genre => <button key={genre} className='film-card-genre'
                onClick={() => openFilteredCatalog({ genre })}>{genreNames[genre] ?? genre}</button>)}
            </div>
            <div className='film-card-actions' aria-label='Мои отметки'>
              <button aria-pressed={!!entry.watchlist} onClick={() => updateEntry(film.tmdbId, { watchlist: !entry.watchlist })}>
                {entry.watchlist ? <Check size={17} /> : <Plus size={17} />}Хочу посмотреть
              </button>
              <button aria-pressed={!!entry.watched} onClick={() => updateEntry(film.tmdbId, { watched: !entry.watched })}><CheckCheck size={17} />Просмотрено</button>
              <button aria-pressed={!!entry.favorite} onClick={() => updateEntry(film.tmdbId, { favorite: !entry.favorite })}><Heart size={17} fill={entry.favorite ? 'currentColor' : 'none'} />Любимое</button>
              <button aria-expanded={collectionsOpen} onClick={() => setCollectionsOpen(value => !value)}><FolderPlus size={17} />В коллекцию{membershipCount > 0 && <span className='film-card-count'>{membershipCount}</span>}</button>
              <button type='button' onClick={() => { close(); useWorkspace.getState().openInvite(film) }}>Позвать друга</button>
            </div>
            {film.mediaType === 'tv' && <EpisodeProgress key={film.tmdbId} film={film} watched={entry.watched} progress={entry.progress}
              save={progress => updateEntry(film.tmdbId, { progress })} />}
            {collectionsOpen && <section className='film-card-collections' aria-label='Коллекции'>
              <h3>Мои коллекции</h3>
              {library.collections.length ? <div className='film-card-collection-list'>{library.collections.map(collection => <label key={collection.id}>
                <input type='checkbox' checked={collection.films.includes(film.tmdbId)} onChange={() => { updateEntry(film.tmdbId, {}); library.toggleCollection(collection.id, film.tmdbId) }} />
                <span>{collection.name}</span><small>{collection.films.length}</small>
              </label>)}</div> : <p className='film-card-muted'>Первая коллекция начинается с этого фильма.</p>}
              <form onSubmit={event => { event.preventDefault(); updateEntry(film.tmdbId, {}); if (library.createCollection(collectionName, film.tmdbId)) setCollectionName('') }}>
                <input aria-label='Название новой коллекции' placeholder='Название новой коллекции' maxLength={60} value={collectionName} onChange={event => setCollectionName(event.target.value)} />
                <button type='submit' disabled={!collectionName.trim()}>Создать и добавить</button>
              </form>
            </section>}
            <Dialog.Description id='film-card-description' className='film-card-description'>
              {film.overview || 'Описание этого фильма пока недоступно.'}
              {film.wikipediaSource && <> <a href={film.wikipediaSource} target='_blank' rel='noreferrer'>Википедия</a></>}
            </Dialog.Description>
            {film.director && <section className='film-card-cast' aria-label='Режиссёр'>
              <h3>Режиссёр</h3>
              <div className='film-card-actors'>{film.director.split('|').filter(Boolean).slice(0, 1).map(director => <button key={director} onClick={() => openFilteredCatalog({ director })}>
                <span className='film-card-actor-avatar' aria-hidden='true'>{actorInitials(director)}{film.peoplePhotos[director] && <img src={personPhoto(film.peoplePhotos[director])} alt='' loading='lazy' onError={event => { event.currentTarget.style.display = 'none' }} />}</span>
                <span className='film-card-actor-name'>{director}</span>
              </button>)}</div>
            </section>}
            {film.kind !== 'anime' && film.kind !== 'cartoon' && <section className='film-card-cast' aria-label='Главные актёры'>
              <h3>В главных ролях</h3>
              {cast.length ? <div className='film-card-actors'>{cast.map(actor => <button key={actor} onClick={() => openFilteredCatalog({ actor })}><span className='film-card-actor-avatar' aria-hidden='true'>{actorInitials(actor)}{film.peoplePhotos[actor] && <img src={personPhoto(film.peoplePhotos[actor])} alt='' loading='lazy' onError={event => { event.currentTarget.style.display = 'none' }} />}</span><span className='film-card-actor-name'>{actor}</span></button>)}</div>
                : <p className='film-card-muted'>{loading ? 'Загружаем актёров…' : 'Данные об актёрах пока недоступны.'}</p>}
            </section>}
            <section className='film-card-personal'>
              <div className='film-card-rating-heading'><h3>Моя оценка</h3><span>{entry.rating ? `${ratingLabel(entry.rating)} / 5` : 'Ещё не оценён'}</span></div>
              <div className='film-card-rating-row'>
                <div className='film-card-stars' role='group' aria-label='Поставить оценку' onMouseLeave={() => setHoverRating(0)}>
                  {Array.from({ length: 10 }, (_, index) => {
                    const value = (index + 1) / 2
                    return <button key={value} aria-label={`Оценить на ${ratingLabel(value)} из 5`} aria-pressed={entry.rating === value}
                      className={`film-card-half-star ${index % 2 ? 'right-half' : ''} ${(hoverRating || entry.rating || 0) >= value ? 'filled' : ''}`}
                      onMouseEnter={() => setHoverRating(value)} onFocus={() => setHoverRating(value)} onBlur={() => setHoverRating(0)}
                      onClick={() => updateEntry(film.tmdbId, { rating: value })}><Star size={30} /></button>
                  })}
                </div>
                {!!entry.rating && <button className='film-card-reset' onClick={() => updateEntry(film.tmdbId, { rating: 0 })}>Сбросить</button>}
              </div>
              <label className='film-card-review-label' htmlFor='film-card-review'>Моё мнение</label>
              <textarea id='film-card-review' placeholder='Что зацепило? Что осталось после просмотра?' maxLength={5000} value={draft}
                onChange={event => { setDraft(event.target.value); setReviewSaved(false) }}
                onKeyDown={event => { if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') saveReview() }} />
              <div className='film-card-review-footer'>
                <span role='status'>{reviewSaved ? 'Мнение сохранено' : draft.trim() !== (entry.review ?? '') ? 'Есть несохранённые изменения' : 'Личное мнение · видно только вам'}</span>
                <button onClick={saveReview} disabled={draft.trim() === (entry.review ?? '')}>{reviewSaved ? <Check size={15} /> : null}Сохранить</button>
              </div>
            </section>
            {!!currentDetails?.related.length && <section className='film-card-universe' aria-labelledby='film-card-universe-title'>
              <h3 id='film-card-universe-title'>{currentDetails.universe ? 'В этой вселенной' : 'Другие части серии'}</h3>
              {currentDetails.universe && <p>{currentDetails.universe}</p>}
              <div className='film-card-series-progress'>
                <progress aria-label='Прогресс просмотра частей' value={watchedParts} max={related.length + 1} />
                <span>Просмотрено {watchedParts} из {related.length + 1}</span>
              </div>
              <ul>
                {currentDetails.related.map(item => {
                  const relatedFilm = new Film(item)
                  return <li key={item.id}>
                    <button onClick={() => openRelated(item)}>
                      <span className='film-card-universe-poster'>
                        {posterUrl(relatedFilm) && <img src={posterUrl(relatedFilm)} alt='' loading='lazy' decoding='async' />}
                      </span>
                      <span>{item.title}</span>
                      <small>{[relatedFilm.year, kindNames[relatedFilm.kind]].filter(Boolean).join(' · ')}</small>
                    </button>
                  </li>
                })}
              </ul>
            </section>}
            {catalogError && <p className='film-card-warning'>Не удалось загрузить подробности. <button onClick={() => setRetry(value => value + 1)}>Повторить</button></p>}
            {library.error && <p role='alert' className='film-card-warning'>{library.error}</p>}
          </div>
        </> : <div className='film-card-loading'><Dialog.Title>Загружаем фильм…</Dialog.Title><Dialog.Description id='film-card-description'>Получаем данные выбранного постера.</Dialog.Description></div>}
        </div>
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>
}

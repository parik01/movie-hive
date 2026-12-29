import { usePosterTint } from '@/utils/poster-tint'
import { posterPreview } from '@/utils/poster-transition'
import { usePersonName } from '@/utils/person-name'
import { ExpandableText } from './expandable-text'
import { withSiteName } from '@/utils/page-meta'
import {sitePosterUrl} from '@/utils/poster-delivery'
import { ShelfFilmMarks, franchiseWatched } from '../../../workspace/shelf-film-marks'
import { SectionNavigation } from '@/cmps/workspace/section-navigation'
import { CatalogBrand } from '../../../workspace/catalog-brand'
import { CollectionAccessFields, privateAccess, saveCollectionAccess, type CollectionAccess } from '../../../workspace/collection-access'
import * as Dialog from '@radix-ui/react-dialog'
import { Bookmark, CheckCheck, FolderPlus, Heart, Play, Plus, Share2, Shuffle, Star, UserPlus, X } from 'lucide-react'
import { lazy, Suspense, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { selectIsSelectMode, useShallowState } from '@/store'
import { findFranchiseAward, useLibrary } from '@/store/library'
import { resumePresentation } from './episode-resume'
import { useAccount } from '@/store/account-state'
import { useWorkspace } from '@/store/workspace'
import { showToast } from '@/store/toast'
import { usePosterRecovery } from '@/utils/poster-recovery'
import { actorInitials, genreNames, kindNames, posterUrl, snapshotFilm } from '@/utils/film-presentation'
import { Film } from '@/vf/utils/films'
import config from '@/config'
import { ProgressPill } from './episode-count'
import { FilmCardPlayback } from './film-card-playback'
import {legacyCatalogEntryKind} from './legacy-film-groups'
import { FilmSharedCollections } from './film-shared-collections'
import { catalogEpisodeSnapshot, getCachedCatalogDetails, loadCatalogBasic, loadCatalogCore, loadCatalogDetails, loadSimilarShelf, type CatalogDetails, type CatalogFilters, type CatalogSummary } from './local-catalog'
import { knownFilmSeriesFor, orderedFilmParts } from './franchise-order'
import './film-card.css'

const ShareCard = lazy(() => import('./share-card'))
const ratingLabel = (value: number) => value.toLocaleString('ru-RU', { maximumFractionDigits: 1 })
const personPhoto = (path: string) => sitePosterUrl(path.startsWith('https://') ? path : `/poster-image/w185${path}`)

function FilmHeaderArtwork({ backdrop, poster }: { backdrop: string; poster: string }) {
  const [backdropFailed, setBackdropFailed] = useState(false)
  const [posterFailed, setPosterFailed] = useState(false)
  const [loadedSource, setLoadedSource] = useState('')
  const showBackdrop = !!backdrop && !backdropFailed
  const source = showBackdrop ? backdrop : !posterFailed && poster !== backdrop ? poster : ''

  return <div className='film-card-backdrop' aria-hidden='true'>
    {source && <img key={source} src={source} alt='' decoding='async' data-loaded={loadedSource === source}
      className={showBackdrop ? undefined : 'film-card-backdrop-poster'}
      onLoad={() => setLoadedSource(source)}
      onError={showBackdrop ? () => setBackdropFailed(true) : () => setPosterFailed(true)} />}
  </div>
}

function FilmFrame({ page, hasBack, close, onCatalog, children }: { page: boolean; hasBack: boolean; close: () => void; onCatalog: () => void; children: ReactNode }) {
  if (page) return <main className='film-card-dialog film-card-page' aria-label='Страница фильма'>
    <header className='film-card-site-header'><CatalogBrand onNavigate={onCatalog}/><SectionNavigation /><button type='button' className='film-card-page-back' onClick={close}>{hasBack ? '← Назад' : '← В каталог'}</button></header>
    {children}
  </main>
  return <Dialog.Portal>
    <Dialog.Overlay className='film-card-overlay' />
    <Dialog.Content className='film-card-dialog film-card-page film-card-modal-page' aria-describedby='film-card-description'
      onPointerMove={event => event.stopPropagation()} onWheel={event => event.stopPropagation()}>
      <header className='film-card-site-header'><CatalogBrand onNavigate={onCatalog}/><Dialog.Close className='film-card-close' aria-label='Закрыть карточку'><X size={20} /></Dialog.Close></header>
      {children}
    </Dialog.Content>
  </Dialog.Portal>
}

export function FilmCardDialog() {
  const { activeFilm: hiveFilm, open: hiveOpen, close: closeHive, filmLoadError, retryFilm } = useShallowState(state => ({
    activeFilm: state.film, open: selectIsSelectMode(state), close: state.exitSelectMode, filmLoadError:state.filmLoadError,retryFilm:state.retryFilm,
  }))
  const { selectedFilm, filmPageId, filmHasBack, resumeFilm, page, closeFilm, browseCatalog } = useWorkspace()
  const isCatalogPage = filmPageId !== undefined
  const open = isCatalogPage || !!selectedFilm || (page === 'hive' && hiveOpen)
  const activeFilm = selectedFilm ?? hiveFilm
  const close = () => { if (isCatalogPage || selectedFilm) closeFilm(); else closeHive() }
  const [selection, setSelection] = useState<Film>()
  const captured = useRef(false)
  const [details, setDetails] = useState<{ id: number; data: CatalogDetails }>()
  const [basicDetails,setBasicDetails] = useState<{id:number;data:CatalogDetails}>()
  const [retry, setRetry] = useState(0)
  const [failedId, setFailedId] = useState<number>()
  const [similarLoading, setSimilarLoading] = useState(false)
  const [similar, setSimilar] = useState<{ id: number; items: CatalogSummary[] }>()
  const similarRequest = useRef<AbortController | undefined>(undefined)
  const [relatedMessage, setRelatedMessage] = useState('')
  const shown = useRef(new Set<number>())
  const [collectionsOpen, setCollectionsOpen] = useState(false)
  const [collectionName, setCollectionName] = useState('')
  const [collectionAccess,setCollectionAccess]=useState<CollectionAccess>(privateAccess)
  const [collectionAccessBusy,setCollectionAccessBusy]=useState(false)
  const [collectionAccessNotice,setCollectionAccessNotice]=useState('')
  const [draft, setDraft] = useState('')
  const [editingReview, setEditingReview] = useState(false)
  const reviewInput = useRef<HTMLTextAreaElement>(null)
  const [reviewSaved, setReviewSaved] = useState(false)
  const [linkStatus, setLinkStatus] = useState('')
  const [hoverRating, setHoverRating] = useState(0)
  const scrollRef = useRef<HTMLDivElement>(null)
  const playerHeadingRef = useRef<HTMLHeadingElement>(null)
  const [requestedResume, setRequestedResume] = useState<number>()
  const [trailerOpen,setTrailerOpen]=useState(false)
  const [sharing, setSharing] = useState(false)
  const personName = usePersonName()
  const [wide, setWide] = useState(() => matchMedia('(min-width: 901px)').matches)
  useEffect(() => {
    const media = matchMedia('(min-width: 901px)')
    const update = () => setWide(media.matches)
    media.addEventListener('change', update)
    return () => media.removeEventListener('change', update)
  }, [])
  const library = useLibrary()
  const userId = useAccount(state => state.userId)
  const summary = isCatalogPage ? selectedFilm : selection ?? activeFilm
  const filmId = isCatalogPage ? filmPageId : summary?.tmdbId
  const currentDetails = details && details.id === filmId ? details.data : undefined
  const legacyEntry = filmId!==undefined?legacyCatalogEntryKind(filmId):undefined
  const film = useMemo(() => {
    const record=currentDetails?.film ?? (basicDetails?.id===filmId ? basicDetails?.data.film : undefined)
    if (!record) return summary
    return new Film(summary ? {...snapshotFilm(summary),...record}:record)
  }, [summary, currentDetails, basicDetails, filmId])
  const hiveMetadataError = page==='hive' && hiveOpen && !selectedFilm && filmId===undefined && filmLoadError
  const catalogError = filmId !== undefined && failedId === filmId
  const loading = filmId !== undefined && !currentDetails && !catalogError
  const entry = film ? library.films[film.tmdbId] ?? {} : {}
  const savedPlayback = resumePresentation(entry,film?.mediaType==='tv',film?.mediaType==='tv'?catalogEpisodeSnapshot(film.tmdbId,film.imdbId,{seasonCounts:film.seasonCounts,tvmazeId:film.providerTvmazeId}):[])
  const shouldResume = !!film && filmId !== undefined && (requestedResume !== undefined && requestedResume === film.tmdbId || !!resumeFilm && selectedFilm?.tmdbId === filmId)
  const related = currentDetails?.related ?? []
  const universe = currentDetails?.cinematicUniverse
  const watchedParts = Number(franchiseWatched(entry)) + related.filter(item => franchiseWatched(library.films[item.id])).length
  // Broad universes can contain unrelated story arcs and spin-offs. Only use
  // the confirmed film collection for sequential playback.
  const parts = useMemo(() => film && currentDetails && !currentDetails.universe && film.mediaType === 'movie'
    ? orderedFilmParts([{ ...snapshotFilm(film), id: film.tmdbId, title: film.title }, ...currentDetails.related].filter(item => new Film(item).mediaType === 'movie'), knownFilmSeriesFor(film.tmdbId)?.ids)
    : [], [film, currentDetails])
  const confirmedOrder = film && !currentDetails?.universe ? knownFilmSeriesFor(film.tmdbId)?.ids : undefined
  const partSlots = confirmedOrder?.map(id => ({ id, item: parts.find(item => item.id === id) })) ?? parts.map(item => ({ id: item.id, item }))
  const awardIds = currentDetails?.franchiseIds ?? partSlots.map(slot => slot.id)
  const awardKey = awardIds.length > 1 ? 'franchise:' + Math.min(...awardIds) : undefined
  const awardTitle = currentDetails?.collectionName || String(parts[0]?.title || film?.title || 'Киносерия')
  const awardCount = awardIds.filter(id => library.films[id]?.watched || library.films[id]?.playback?.movie?.completed).length
  const awardEarned = !!awardKey && !!findFranchiseAward(library.films,awardKey,awardIds,awardTitle)
  useEffect(() => {
    if (awardKey && !awardEarned && awardCount === awardIds.length) useLibrary.getState().claimFranchise(awardKey, awardTitle, awardIds)
  }, [awardKey, awardEarned, awardCount, awardIds, awardTitle])
  const partIndex = partSlots.findIndex(slot => slot.id === filmId)
  // Do not silently skip a missing middle installment when the order is confirmed.
  const previousPart = partIndex > 0 ? partSlots[partIndex - 1]?.item : undefined
  const nextPart = partIndex >= 0 ? partSlots[partIndex + 1]?.item : undefined
  const goPart = (part: typeof previousPart) => {
    if (!part) return
    useWorkspace.getState().openFilm(new Film(part), true)
    if (!isCatalogPage) setSelection(new Film(part))
  }

  useEffect(() => {
    if (!open) { captured.current = false; setSelection(undefined); setDetails(undefined); setBasicDetails(undefined); return }
    if (filmPageId !== undefined) {
      if (!captured.current) shown.current = new Set()
      captured.current = true
      shown.current.add(filmPageId)
    } else if (activeFilm && (!captured.current || selection?.tmdbId !== activeFilm.tmdbId)) {
      captured.current = true
      setSelection(activeFilm)
      shown.current = new Set([activeFilm.tmdbId])
    }
  }, [open, activeFilm, filmPageId, selection?.tmdbId])

  useEffect(() => {
    if (!open || filmId === undefined) return
    const request = new AbortController()
    const id = filmId
    const cached=getCachedCatalogDetails(id)
    setDetails(cached?{id,data:cached}:undefined)
    setBasicDetails(undefined)
    setFailedId(undefined)
    if(!cached && !summary) void loadCatalogBasic(id,AbortSignal.any([request.signal,AbortSignal.timeout(10000)])).then(data=>{if(!request.signal.aborted&&data.film)setBasicDetails(previous=>previous?.id===id?previous:{id,data})}).catch(()=>{})
    if(!cached) void loadCatalogCore(id,AbortSignal.any([request.signal,AbortSignal.timeout(12000)])).then(data=>{if(!request.signal.aborted&&data.film)setBasicDetails({id,data})}).catch(()=>{})
    loadCatalogDetails(id, AbortSignal.any([request.signal, AbortSignal.timeout(12000)]))
      .then(data => {
        if (request.signal.aborted) return
        if (data.film) setDetails({ id, data })
        else setFailedId(id)
      })
      .catch(() => { if (!request.signal.aborted) setFailedId(id) })
    return () => {
      request.abort()
      similarRequest.current?.abort()
      similarRequest.current = undefined
      setSimilarLoading(false)
    }
  }, [open, filmId, retry])
  useEffect(() => {
    const scroll = scrollRef.current?.closest('.film-card-page') ?? scrollRef.current
    if (scroll) scroll.scrollTop = 0
    setDraft('')
    setEditingReview(false)
    setRequestedResume(undefined)
    setTrailerOpen(false)
    setLinkStatus(''); setSharing(false)
    setReviewSaved(false); setRelatedMessage(''); setCollectionsOpen(false)
    setHoverRating(0); setCollectionName('')
  }, [filmId, library.ownerId])

  const title = film?.title
  const year = film?.year
  useEffect(() => {
    if (!isCatalogPage || !title) return
    const previousTitle = document.title
    document.title = withSiteName(`${title}${year ? ` (${year})` : ''}`)
    return () => { document.title = previousTitle }
  }, [isCatalogPage, title, year])

  useEffect(() => {
    if (!editingReview) return
    reviewInput.current?.focus()
  }, [editingReview])

  useEffect(() => {
    if (shouldResume) playerHeadingRef.current?.scrollIntoView({ block: 'start' })
  }, [isCatalogPage, shouldResume, filmId])

  const cast = film?.cast?.slice(0, 8) ?? []
  const directors = (film?.director?.split('|').map(name => name.trim()).filter(Boolean) ?? []).slice(0, 6)
  const runtime = Number(currentDetails?.film?.runtime ?? (basicDetails?.id===filmId ? basicDetails?.data.film?.runtime : undefined))
  const sourceTrailer = String(currentDetails?.film?.trailer_url ?? (basicDetails?.id===filmId?basicDetails?.data.film?.trailer_url:undefined) ?? '')
  const verifiedTrailer = /^https:\/\/(?:www\.)?(?:youtube\.com|youtu\.be|vimeo\.com|rutube\.ru)\//i.test(sourceTrailer) ? sourceTrailer : ''
  const trailerSearch = `https://www.youtube.com/results?search_query=${encodeURIComponent([film?.title||'',film?.year||'','официальный трейлер'].join(' '))}`
  const trailerId=(()=>{try{const url=new URL(verifiedTrailer);const id=url.hostname==='youtu.be'?url.pathname.slice(1):url.hostname==='www.youtube.com'||url.hostname==='youtube.com'?url.searchParams.get('v')||url.pathname.match(/^\/embed\/([\w-]{11})$/)?.[1]:undefined;return id&&/^[\w-]{11}$/.test(id)?id:undefined}catch{return undefined}})()
  const backdropPath = film?.backdrop ?? ''
  const backdrop = backdropPath.startsWith('/') && !backdropPath.startsWith('//')
    ? config.backdropBaseUrl + backdropPath : backdropPath.startsWith('https://') ? sitePosterUrl(backdropPath) : ''
  const { poster, broken: posterError, recover: recoverPoster, remember: rememberPoster } = usePosterRecovery(film, film ? posterUrl(film) : '', true)
  const tint = usePosterTint(posterError ? '' : poster)
  const updateEntry = (id: number, patch: Parameters<typeof library.updateFilm>[1]) => {
    library.updateFilm(id, { ...patch, ...(film ? { details: snapshotFilm(film) } : {}) })
    if (useLibrary.getState().error) return
    if (typeof patch.favorite === 'boolean') showToast(patch.favorite ? 'Добавлено в «Любимое»' : 'Убрано из «Любимое»', patch.favorite ? 'accent' : 'default')
    else if (typeof patch.watchlist === 'boolean') showToast(patch.watchlist ? 'Добавлено в «Хочу посмотреть»' : 'Убрано из «Хочу посмотреть»', patch.watchlist ? 'accent' : 'default')
    else if (typeof patch.watched === 'boolean' && patch.rating === undefined) showToast(patch.watched ? 'Отмечено как просмотренное' : 'Отметка просмотра снята', patch.watched ? 'accent' : 'default')
  }
  const membershipCount = film ? library.collections.filter(item => item.films.includes(film.tmdbId)).length : 0
  const saveReview = () => {
    const review = draft.trim()
    if (!film || !review) return
    updateEntry(film.tmdbId, { review })
    if (useLibrary.getState().error) return
    setDraft('')
    setEditingReview(false)
    setReviewSaved(true)
    showToast('Мнение сохранено', 'accent')
  }
  const findSimilar = async () => {
    if (!film || similarRequest.current) return
    const request = new AbortController()
    similarRequest.current = request
    setSimilarLoading(true)
    setRelatedMessage('')
    try {
      {
        const items = await loadSimilarShelf(film, new Set([...related, ...(universe?.items ?? [])].map(item => item.id)), request.signal)
        if (!request.signal.aborted) setSimilar({ id: film.tmdbId, items })
        return
      }
    } catch {
      if (!request.signal.aborted) setRelatedMessage('Не удалось подобрать похожий фильм. Попробуйте ещё раз.')
    } finally {
      if (similarRequest.current === request) {
        similarRequest.current = undefined
        setSimilarLoading(false)
      }
    }
  }
  useEffect(() => {
    if (!open || !currentDetails || !film || !film.genres?.length) return
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      loadSimilarShelf(film, new Set([...currentDetails.related, ...(currentDetails.cinematicUniverse?.items ?? [])].map(item => item.id)), AbortSignal.any([controller.signal, AbortSignal.timeout(12_000)]))
        .then(items => { if (!controller.signal.aborted) setSimilar({ id: film.tmdbId, items }) })
        .catch(() => {}) // Manual retry remains available.
    }, 500)
    return () => { clearTimeout(timer); controller.abort() }
  }, [isCatalogPage, open, currentDetails, film])
  const openRelated = (item: CatalogSummary) => {
    shown.current.add(item.id)
    const relatedFilm = new Film(item)
    if (isCatalogPage) useWorkspace.getState().openFilm(relatedFilm)
    else setSelection(relatedFilm)
  }
  const openFilteredCatalog = (filter: Partial<Pick<CatalogFilters, 'genre' | 'actor' | 'director'>>) => {
    if (!isCatalogPage) close()
    browseCatalog(filter)
  }

  const premiereDate = /^\d{4}-\d\d-\d\d/.exec(String(currentDetails?.film?.release_date ?? ''))?.[0]
  const premiere = premiereDate && !premiereDate.endsWith('-01-01') ? new Date(premiereDate + 'T12:00').toLocaleDateString('ru', { day: 'numeric', month: 'long', year: 'numeric' }) : ''
  const directorsBlock = film && !!directors.length && <section className='film-card-cast' aria-label={directors.length === 1 ? 'Режиссёр' : 'Режиссёры'}>
              <h3>{directors.length === 1 ? 'Режиссёр' : 'Режиссёры'}</h3>
              <div className='film-card-actors'>{directors.map(director => <button key={director} onClick={() => openFilteredCatalog({ director })}>
                <span className='film-card-actor-avatar' aria-hidden='true'>{actorInitials(personName(director))}{film.peoplePhotos[director] && <img src={personPhoto(film.peoplePhotos[director])} alt='' loading='lazy' onError={event => { event.currentTarget.style.display = 'none' }} />}</span>
                <span className='film-card-actor-name'>{personName(director)}</span>
              </button>)}</div>
            </section>
  const sourceLinks = film && <div className='film-card-source-links'>
              {film.wikipediaSource && <a href={film.wikipediaSource} target='_blank' rel='noreferrer'>Википедия</a>}
              {film.imdbId && /^tt\d+$/.test(film.imdbId) && <a href={`https://www.imdb.com/title/${film.imdbId}/`} target='_blank' rel='noreferrer'>IMDb</a>}
              {/^https:\/\/www\.tvmaze\.com\/shows\/\d+$/.test(String(currentDetails?.film?.source_tvmaze ?? '')) && <><a href={String(currentDetails?.film?.source_tvmaze)} target='_blank' rel='noreferrer'>Данные: TVmaze</a><a href='https://creativecommons.org/licenses/by-sa/4.0/' target='_blank' rel='noreferrer'>CC BY-SA</a></>}
              {!!film.providerTmdbId && film.providerTmdbId > 0 && <a href={`https://www.themoviedb.org/${film.mediaType}/${film.providerTmdbId}`} target='_blank' rel='noreferrer'>TMDB</a>}
              <a href={verifiedTrailer || `https://www.youtube.com/results?search_query=${encodeURIComponent([film.originalTitle || film.title, film.year || '', 'official trailer'].join(' '))}`}
                target='_blank' rel='noreferrer'>{verifiedTrailer ? 'Трейлер' : 'Найти трейлер'}</a>
            </div>

  return <Dialog.Root open={open} onOpenChange={value => { if (!value) close() }}>
    {open && <FilmFrame page={isCatalogPage} hasBack={filmHasBack} close={close} onCatalog={() => { if (hiveOpen) closeHive() }}>
        <div className='film-card-scroll' ref={scrollRef} style={tint ? { '--film-tint': tint } as CSSProperties : undefined} data-tinted={tint ? true : undefined}>
        <FilmHeaderArtwork key={JSON.stringify([filmId, backdrop, poster])}
          backdrop={backdrop} poster={poster} />
        {film ? <>
          <aside className='film-card-poster-column'>
            <div className='film-card-poster' style={posterPreview(film.tmdbId) ? { backgroundImage: `url("${posterPreview(film.tmdbId)}")` } : undefined}>
              {!posterError && poster
                ? <img src={poster} alt={`Постер: ${film.title}`} onLoad={rememberPoster} onError={recoverPoster} />
                : <span>Постер пока недоступен</span>}
            </div>
            {!isCatalogPage && <button className='film-card-similar' onClick={findSimilar} disabled={similarLoading || loading}>
              <Shuffle size={17} />{similarLoading ? 'Подбираем фильм…' : 'Похожие фильмы'}
            </button>}
            <button type='button' className='film-card-similar' onClick={() => setSharing(true)}><Share2 size={17} aria-hidden='true' />Поделиться</button>
            {sharing && <Suspense fallback={null}><ShareCard onClose={() => setSharing(false)} onStatus={text => { setLinkStatus(text); showToast(text, text.startsWith('Не') ? 'default' : 'accent') }}
              film={{ id: film.tmdbId, title: film.title, year: film.year, kind: kindNames[film.kind], poster: posterError ? '' : poster, tint, rating: entry.rating, review: entry.review }} /></Suspense>}
            {linkStatus && <p role='status' className='film-card-hint'>{linkStatus}</p>}
            {wide && <div className='film-card-facts'>{directorsBlock}{premiere && <section><h3>Премьера</h3><p>{premiere}</p></section>}<section><h3>Ссылки</h3>{sourceLinks}</section></div>}
            {!isCatalogPage && relatedMessage && <p role='status' className='film-card-hint'>{relatedMessage}</p>}
          </aside>
          <div className='film-card-details'>
            <div className='film-card-heading'>
            <div className='film-card-eyebrow'>{legacyEntry==='collection'?'СБОРНИК ФИЛЬМОВ':legacyEntry==='season'?'АРХИВНАЯ КАРТОЧКА СЕЗОНА':legacyEntry==='nonfilm'?'ПОДКАСТ':kindNames[film.kind].toLocaleUpperCase('ru')} <span>{film.year || '—'}</span>
              {Number.isFinite(runtime) && runtime > 0 && <span>{runtime} мин{film.mediaType === 'tv' ? ' / серия' : ''}</span>}
            </div>
            {isCatalogPage ? <h1 className='film-card-title'>{film.title}</h1> : <Dialog.Title className='film-card-title'>{film.title}</Dialog.Title>}
            {film.originalTitle && film.originalTitle.toLocaleLowerCase() !== film.title.toLocaleLowerCase() &&
              <p className='film-card-original'>{film.originalTitle}</p>}
            <div className='film-card-meta'>
              <span className='film-card-score'><Star size={15} fill='currentColor' />{Number.isFinite(film.rating) ? ratingLabel(film.rating / 10) : '—'} <small>{film.kind === 'movie' ? 'TMDB' : 'Рейтинг'}</small></span>
              {film.genres?.map(genre => <button key={genre} className='film-card-genre'
                onClick={() => openFilteredCatalog({ genre })}>{genreNames[genre] ?? genre}</button>)}
            </div>
            </div>
            <div className='film-card-body'>
            <div className='film-card-intro'>
            {legacyEntry?<div className='hive-film-cta'><p className='film-card-muted'>{legacyEntry==='collection'?'Это прежняя карточка сборника. Выберите отдельный фильм в связанных произведениях ниже.':legacyEntry==='season'?'Этот сезон входит в основную карточку сериала, откройте её ниже.':'Этот разговорный подкаст сохранён только в истории каталога.'}</p>{legacyEntry!=='nonfilm'&&<button type='button' className='film-card-jump' onClick={()=>document.getElementById('film-card-connected-title')?.scrollIntoView({block:'start'})}>К связанным произведениям</button>}</div>:<div className='hive-film-cta'><button type='button' className='film-card-jump' onClick={() => {
              const heading = playerHeadingRef.current
              setRequestedResume(film.tmdbId)
              heading?.focus({ preventScroll: true })
              heading?.scrollIntoView({
                block: 'start', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
              })
            }}><Play size={17} aria-hidden='true' />{savedPlayback ? (savedPlayback.target?'Продолжить · С'+savedPlayback.target.season+' Э'+savedPlayback.target.episode:'Продолжить') : 'Смотреть'}</button><button type='button' className='hive-trailer-button' aria-expanded={trailerOpen} onClick={()=>setTrailerOpen(v=>!v)}><Play size={16} aria-hidden='true'/>Трейлер</button></div>}
            {!legacyEntry&&trailerOpen&&<section className='hive-trailer-panel' aria-label='Трейлер'><header><strong>Трейлер</strong><button type='button' aria-label='Закрыть трейлер' onClick={()=>setTrailerOpen(false)}><X size={18}/></button></header>{trailerId?<iframe title={'Трейлер: '+film.title} src={'https://www.youtube-nocookie.com/embed/'+trailerId+'?autoplay=1&rel=0'} allow='autoplay; encrypted-media; picture-in-picture; fullscreen' allowFullScreen referrerPolicy='strict-origin-when-cross-origin'/>:<p>{loading?'Ищем ссылку на трейлер…':verifiedTrailer?'Трейлер доступен на площадке источника.':'В каталоге пока нет подтверждённой ссылки на трейлер.'}</p>}<a href={verifiedTrailer||trailerSearch} target='_blank' rel='noopener noreferrer'>{verifiedTrailer?'Открыть трейлер в новой вкладке':'Найти официальный трейлер'}</a></section>}
            <div className='film-card-actions' aria-label='Мои отметки'>
              <button className='film-card-want' aria-pressed={!!entry.watchlist} onClick={() => updateEntry(film.tmdbId, { watchlist: !entry.watchlist })}>
                <Bookmark size={18} aria-hidden='true' fill={entry.watchlist ? 'currentColor' : 'none'} />Хочу посмотреть
              </button>
              <div className='film-card-marks'>
                <button aria-pressed={!!entry.watched} onClick={() => updateEntry(film.tmdbId, { watched: !entry.watched })}><CheckCheck size={19} aria-hidden='true' /><span>Просмотрено</span></button>
                <button aria-pressed={!!entry.favorite} onClick={() => updateEntry(film.tmdbId, { favorite: !entry.favorite })}><Heart size={19} aria-hidden='true' fill={entry.favorite ? 'currentColor' : 'none'} /><span>Любимое</span></button>
                <button aria-expanded={collectionsOpen} onClick={() => setCollectionsOpen(value => !value)}><FolderPlus size={19} aria-hidden='true' /><span>В коллекцию</span>{membershipCount > 0 && <span className='film-card-count'>{membershipCount}</span>}</button>
                <button type='button' onClick={() => { if (!isCatalogPage) close(); useWorkspace.getState().openInvite(film) }}><UserPlus size={19} aria-hidden='true' /><span>Позвать друга</span></button>
              </div>
            </div>
            {collectionsOpen && <section className='film-card-collections' aria-label='Коллекции'>
              <h3>Мои коллекции</h3>
              {library.collections.length ? <div className='film-card-collection-list'>{library.collections.map(collection => <label key={collection.id}>
                <input type='checkbox' checked={collection.films.includes(film.tmdbId)} onChange={() => { updateEntry(film.tmdbId, {}); library.toggleCollection(collection.id, film.tmdbId) }} />
                <span>{collection.name}</span><small>{collection.films.length}</small>
              </label>)}</div> : <p className='film-card-muted'>Первая коллекция начинается с этого фильма.</p>}
              <form onSubmit={async event => { event.preventDefault(); if(collectionAccessBusy)return;const existing=library.collections.find(c=>c.name.toLocaleLowerCase()===collectionName.trim().toLocaleLowerCase());updateEntry(film.tmdbId, {}); const id=library.createCollection(collectionName, film.tmdbId);if(!id)return;setCollectionAccessBusy(true);setCollectionAccessNotice('');try{if(!existing&&library.ownerId&&collectionAccess.mode!=='private')await saveCollectionAccess(library.ownerId,id,collectionAccess)}catch{setCollectionAccessNotice('Коллекция создана приватной: настройки доступа не сохранены.')}finally{setCollectionName('');setCollectionAccess(privateAccess);setCollectionAccessBusy(false)} }}>
                <input aria-label='Название новой коллекции' placeholder='Название новой коллекции' maxLength={60} value={collectionName} onChange={event => setCollectionName(event.target.value)} />
                {library.ownerId&&<CollectionAccessFields owner={library.ownerId} value={collectionAccess} onChange={setCollectionAccess} disabled={collectionAccessBusy}/>}
                <button type='submit' disabled={!collectionName.trim()||collectionAccessBusy||(collectionAccess.mode==='selected'&&!collectionAccess.allowed_accounts.length)}>Создать и добавить</button>
                {collectionAccessNotice&&<p role='status'>{collectionAccessNotice}</p>}
              </form>
              {userId && <FilmSharedCollections key={`${userId}:${film.tmdbId}`} userId={userId} filmId={film.tmdbId} />}
            </section>}
            <div id='film-card-description' className='film-card-description'>
              {/[а-яё]/i.test(film.tagline ?? '') && <p className='film-card-tagline'>{film.tagline}</p>}
              <ExpandableText key={film.tmdbId}>{film.overview || 'Описание этого фильма пока недоступно.'}</ExpandableText>
            </div>
            {!wide && sourceLinks}
            <section className='film-card-personal'>
              <div className='film-card-rating-row'>
                <h3>Моя оценка</h3>
                <div className='film-card-stars' role='group' aria-label='Поставить оценку' onMouseLeave={() => setHoverRating(0)}>
                  {Array.from({ length: 10 }, (_, index) => {
                    const value = (index + 1) / 2
                    return <button key={value} aria-label={`Оценить на ${ratingLabel(value)} из 5`} aria-pressed={entry.rating === value}
                      className={`film-card-half-star ${index % 2 ? 'right-half' : ''} ${(hoverRating || entry.rating || 0) >= value ? 'filled' : ''}`}
                      onMouseEnter={() => setHoverRating(value)} onFocus={() => setHoverRating(value)} onBlur={() => setHoverRating(0)}
                      onClick={() => updateEntry(film.tmdbId, { rating: value, watched: true })}><Star size={30} /></button>
                  })}
                </div>
                {!!entry.rating && <><span className='film-card-rating-value'>{ratingLabel(entry.rating)} из 5</span><button className='film-card-reset' onClick={() => updateEntry(film.tmdbId, { rating: 0 })}>Сбросить</button></>}
                {!editingReview && !entry.review && <button type='button' className='film-card-note-button' onClick={() => setEditingReview(true)}><Plus size={16} aria-hidden='true' />Написать мнение</button>}
              </div>
              {(editingReview || entry.review) && <h3>Моё мнение</h3>}
              {editingReview && <>
              <label className='sr-only' htmlFor='film-card-review'>Текст мнения</label>
              <textarea ref={reviewInput} id='film-card-review' placeholder='Что зацепило? Что осталось после просмотра?' maxLength={5000} value={draft}
                onChange={event => { setDraft(event.target.value); setReviewSaved(false) }}
                onKeyDown={event => { if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') saveReview() }} />
              <div className='film-card-review-footer'>
                <span role='status'>{reviewSaved ? 'Мнение сохранено' : draft.trim() && draft.trim() !== (entry.review ?? '') ? 'Есть несохранённые изменения' : 'Личное мнение · видно только вам'}</span>
                <button type='button' onClick={() => { setDraft(''); setEditingReview(false) }}>Отмена</button>
                <button type='button' onClick={saveReview} disabled={!draft.trim() || draft.trim() === entry.review}>Сохранить</button>
              </div>
              </>}
              {!editingReview && reviewSaved && <p role='status' className='film-card-muted'>Мнение сохранено</p>}
              {!editingReview && entry.review && <article className='film-card-saved-review' aria-label='Сохранённое мнение'>
                <p>{entry.review}</p>
                <div>
                  <button type='button' onClick={() => {
                    setDraft(entry.review ?? '')
                    setEditingReview(true)
                    setReviewSaved(false)
                  }}>Редактировать</button>
                  <button type='button' onClick={() => {
                    updateEntry(film.tmdbId, { review: '' })
                    if (useLibrary.getState().error) return
                    setDraft('')
                    setEditingReview(false)
                    setReviewSaved(false)
                  }}>Удалить</button>
                </div>
              </article>}
            </section>
            {!wide && directorsBlock}
            {(cast.length > 0 || (film.kind !== 'anime' && film.kind !== 'cartoon')) && <section className='film-card-cast' aria-label='Главные актёры'>
              <h3>{film.kind === 'anime' || film.kind === 'cartoon' ? 'Актёрский состав / озвучка' : 'В главных ролях'}</h3>
              {cast.length ? <div className='film-card-actors'>{cast.map(actor => <button key={actor} onClick={() => openFilteredCatalog({ actor })}><span className='film-card-actor-avatar' aria-hidden='true'>{actorInitials(personName(actor))}{film.peoplePhotos[actor] && <img src={personPhoto(film.peoplePhotos[actor])} alt='' loading='lazy' onError={event => { event.currentTarget.style.display = 'none' }} />}</span><span className='film-card-actor-name'>{personName(actor)}</span></button>)}</div>
                : <p className='film-card-muted'>{loading ? 'Загружаем актёров…' : 'Данные об актёрах пока недоступны.'}</p>}
            </section>}
            </div>
            {!legacyEntry&&<section className='film-card-page-player' aria-labelledby='film-card-player-title'>
              <h3 id='film-card-player-title' tabIndex={-1} ref={playerHeadingRef}>Плеер</h3>
              <FilmCardPlayback key={`${film.tmdbId}:${library.ownerId}`} film={film} progress={entry.progress} onSaveProgress={progress=>updateEntry(film.tmdbId,{progress})} previousPart={previousPart ? { title: String(previousPart.title), open: () => goPart(previousPart) } : undefined} nextPart={nextPart ? { title: String(nextPart.title), open: () => goPart(nextPart) } : undefined} autoResume={shouldResume} />
            </section>}
            {currentDetails && (!!currentDetails.related.length || awardIds.length > 1) && <section className='film-card-universe film-card-franchise' aria-labelledby='film-card-universe-title'>
              <div className='film-card-franchise-header'>
                <div><h3 id='film-card-universe-title'>{currentDetails.universe ? 'В этой вселенной' : 'Другие части серии'}</h3>
                  <p>{currentDetails.universe || currentDetails.collectionName || 'Порядок выхода фильмов'}</p><a className='hive-franchise-link' href={`/franchise/${filmId}/series`}>Открыть франшизу →</a></div>
                <ProgressPill label='Просмотрено частей' count={currentDetails.universe ? watchedParts : awardCount} total={currentDetails.universe ? related.length + 1 : awardIds.length} tone='franchise' />
              </div>
              {awardKey && <p className='film-card-franchise-award' data-earned={awardEarned || undefined}>Достижение: {awardTitle} · {awardEarned ? 'Получено' + (awardCount<awardIds.length ? ' · сейчас '+awardCount+' / '+awardIds.length+' частей' : '') : awardCount + ' / ' + awardIds.length + ' частей'}</p>}
              <ul>
                {(currentDetails.universe ? currentDetails.related.map(item => ({ id: item.id, item })) : partSlots).map(({ id, item }, index) => {
                  if (!item) return <li key={id} className='film-card-missing-part'><div className='film-card-universe-poster'><span className='film-card-part-number'>{index + 1}</span><span>Нет в каталоге</span></div><span>Часть {index + 1}</span><small>Пока недоступна</small></li>
                  const relatedFilm = new Film(item)
                  const current = item.id === filmId
                  return <li key={item.id} data-current={current || undefined}>
                    <button type='button' aria-current={current ? 'true' : undefined} aria-disabled={current || undefined} onClick={() => { if (!current) openRelated(item) }}>
                      <span className='film-card-universe-poster'>
                        {posterUrl(relatedFilm) && <img src={posterUrl(relatedFilm)} alt='' loading='lazy' decoding='async' />}
                        {!currentDetails.universe && <span className='film-card-part-number'>{index + 1}</span>}
                        {franchiseWatched(library.films[item.id]) && <span className='film-card-part-watched' title='Просмотрено'><CheckCheck size={14} /></span>}
                      </span>
                      <span>{item.title}</span>
                      <small>{relatedFilm.year || '—'}{current ? ' · Сейчас открыто' : ''}</small>
                    </button>
                    <ShelfFilmMarks item={item}/>
                  </li>
                })}
              </ul>
            </section>}
            {universe && <section className='film-card-universe film-card-world-shelf' aria-labelledby='film-card-world-title'>
              <h3 id='film-card-world-title'>Киновселенная</h3><p>{universe.title} · порядок выхода</p><a className='hive-franchise-link' href={`/franchise/${filmId}/world`}>Открыть киновселенную →</a>
              {!universe.items.length && <p>Другие произведения этой вселенной пока не найдены в каталоге.</p>}
              <ul>{universe.items.map(item => { const other = new Film(item), image = posterUrl(other); return <li key={item.id}><button type='button' onClick={() => openRelated(item)}><span className='film-card-universe-poster'>{image && <img src={image} alt='' loading='lazy' decoding='async' />}</span><span>{item.title}</span><small>{item.relation || (other.mediaType === 'tv' ? (other.kind === 'cartoon' || other.kind === 'anime' ? 'Мультсериал' : 'Сериал') : (other.kind === 'cartoon' || other.kind === 'anime' ? 'Мультфильм' : 'Фильм'))} · {item.release_year || '—'}</small></button><ShelfFilmMarks item={item}/></li> })}</ul>
            </section>}
            {!!currentDetails?.connectedStories?.items.length && <section className='film-card-universe film-card-world-shelf' aria-labelledby='film-card-connected-title'>
              <h3 id='film-card-connected-title'>Связанные произведения и спин-оффы</h3><p>{currentDetails.connectedStories.title} · порядок выхода</p><a className='hive-franchise-link' href={`/franchise/${filmId}/story`}>Все связанные произведения →</a>
              <ul>{currentDetails.connectedStories.items.map(item => { const other = new Film(item), image = posterUrl(other); return <li key={item.id}><button type='button' onClick={() => openRelated(item)}><span className='film-card-universe-poster'>{image && <img src={image} alt='' loading='lazy' decoding='async' />}</span><span>{item.title}</span><small>{item.relation} · {item.release_year || '—'}</small></button><ShelfFilmMarks item={item}/></li> })}</ul>
            </section>}
            {<section className='film-card-universe film-card-similar-shelf' aria-labelledby='film-card-similar-title'>
              <h3 id='film-card-similar-title'>{film.mediaType==='tv'?'Похожие сериалы':film.kind==='cartoon'?'Похожие мультфильмы':film.kind==='anime'?'Похожее аниме':'Похожие фильмы'}</h3>
              {similar?.id === film.tmdbId ? similar.items.length ? <ul>
                {similar.items.map(item => {
                  const image = posterUrl(new Film(item))
                  return <li key={item.id}><button type='button' onClick={() => openRelated(item)}>
                    <span className='film-card-universe-poster'>
                      {image && <img src={image} alt='' loading='lazy' decoding='async' />}
                    </span>
                    <span>{item.title}</span>
                  </button><ShelfFilmMarks item={item}/></li>
                })}
              </ul> : <p role='status'>В Каталоге пока нет похожих тайтлов</p> : <>
                <button type='button' className='film-card-note-button' disabled={similarLoading || loading} onClick={findSimilar}>
                  {similarLoading ? 'Подбираем фильмы…' : 'Показать похожие'}
                </button>
                {relatedMessage && <p role='status'>{relatedMessage}</p>}
              </>}
            </section>}
            {catalogError && <p className='film-card-warning'>Не удалось загрузить подробности. <button onClick={() => setRetry(value => value + 1)}>Повторить</button></p>}
            {library.error && <p role='alert' className='film-card-warning'>{library.error}</p>}
            </div>
          </div>
        </> : <div className='film-card-loading'>
          {isCatalogPage ? <h1>{catalogError ? 'Фильм недоступен' : 'Загружаем фильм…'}</h1> : <Dialog.Title>{hiveMetadataError ? 'Не удалось загрузить фильм' : 'Загружаем фильм…'}</Dialog.Title>}
          {hiveMetadataError ? <button type='button' onClick={retryFilm}>Повторить</button> : catalogError ? <button type='button' onClick={() => setRetry(value => value + 1)}>Повторить</button>
            : <div id='film-card-description' role='status'>
              <span className='sr-only'>Получаем данные фильма.</span>
              <div className='film-card-skeleton' aria-hidden='true'><span /><span /><span /></div>
            </div>}
        </div>}
        </div>
    </FilmFrame>}
  </Dialog.Root>
}

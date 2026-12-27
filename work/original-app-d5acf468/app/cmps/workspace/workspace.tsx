import {sitePosterUrl} from '@/utils/poster-delivery'
import { catalogEpisodeSnapshot } from '../views/film/view/local-catalog'
import { resumePresentation } from '../views/film/view/episode-resume'
import { CatalogBrand } from './catalog-brand'
import { CollectionAccessFields, privateAccess, saveCollectionAccess, type CollectionAccess } from './collection-access'
import { cartoonGenreLabels, cartoonChannelLabels, cartoonStudioLabels } from '../views/film/view/cartoon-filters'
import { lazy, memo, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, Bookmark, CheckCheck, ChevronDown, Film as FilmIcon, Heart, Play, Plus, Search, SlidersHorizontal, Star, Ticket, X } from 'lucide-react'
import { useAccount } from '@/store/account-state'
import { collectionColors, selectShowcaseTicket, useLibrary, type Collection, type FilmEntry } from '@/store/library'
import { destinations, useWorkspace, type WorkspacePage } from '@/store/workspace'
import { Film } from '@/vf/utils/films'
import { CATALOG_PAGE_SIZE, loadCatalogDetails, loadCatalogPage, lookupCatalog, type CatalogFilters, type CatalogPage, type CatalogSummary } from '../views/film/view/local-catalog'
import { genreNames, kindNames, posterUrl, snapshotFilm } from '@/utils/film-presentation'
import { showToast } from '@/store/toast'
import { usePosterRecovery } from '@/utils/poster-recovery'
import { savedFilms } from '@/utils/workspace-films'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select'
import { reduceMotionEnabled } from '@/utils/settings'
import { achievementTickets, readyAchievementTickets } from '@/store/achievement-tickets'
import { SlidingSelection } from './sliding-selection'
import { WorkspaceSettings } from './workspace-settings'
import { WindowedCatalog } from './windowed-catalog'
import { CATALOG_CACHE_TTL, CATALOG_CACHE_LIMIT, canWarmCategories, canWarmConnection, categoryWarmTargets, catalogPosterAttributes } from './catalog-prefetch'
import './workspace.css'

const DrapeBackground = lazy(() => import('./drape-background'))
const loadFriends = () => import('./friends')
const loadTogether = () => import('./together')
const loadAccountProfile = () => import('./account-profile')
const Friends = lazy(() => loadFriends().then(module => ({ default: module.Friends })))
const Together = lazy(() => loadTogether().then(module => ({ default: module.Together })))
const SharedCollections = lazy(() => import('./shared-collections').then(module => ({ default: module.SharedCollections })))
const ShowcaseSettings = lazy(() => import('./profile-showcase').then(module => ({ default: module.ShowcaseSettings })))
const AccountProfile = lazy(() => loadAccountProfile().then(module => ({ default: module.AccountProfile })))
const AccountSignIn = lazy(() => loadAccountProfile().then(module => ({ default: module.AccountSignIn })))
const HiveSearch = lazy(() => import('./hive-search').then(module => ({ default: module.HiveSearch })))
const RandomFilm = lazy(() => import('./random-film').then(module => ({ default: module.RandomFilm })))
const Achievements = lazy(() => import('./profile-milestones').then(module => ({ default: module.Achievements })))
const ViewingProgress = lazy(() => import('./profile-milestones').then(module => ({ default: module.ViewingProgress })))
const TicketArt = lazy(() => import('./first-session-ticket').then(module => ({ default: module.TicketArt })))
const PersonalCollection = lazy(() => import('./personal-collection').then(module => ({ default: module.PersonalCollection })))
const ProfileCalendar = lazy(() => import('./profile-calendar').then(module => ({ default: module.ProfileCalendar })))
const ProfileTaste = lazy(() => import('./profile-taste').then(module => ({ default: module.ProfileTaste })))
const LibraryTransfer = lazy(() => import('./library-transfer').then(module => ({ default: module.LibraryTransfer })))

function preloadSection(page: WorkspacePage) {
  if (page === 'hive') void import('@/voroforce').catch(() => {})
  if (page === 'together') void loadTogether().catch(() => {})
  if (page === 'profile' || page === 'friends') {
    void loadAccountProfile().catch(() => {})
    void import('./account-session').catch(() => {})
  }
  if (page === 'friends') void loadFriends().catch(() => {})
}

function SectionLoading() {
  return <p className='workspace-section-loading' role='status'>Открываем раздел…</p>
}

function SlidingNavigation({ compact = false }: { compact?: boolean }) {
  const page = useWorkspace(state => state.page)
  const navigate = useWorkspace(state => state.navigate)
  return <nav aria-label='Разделы сайта' className='workspace-tab-scroll'>
    <SlidingSelection className='workspace-tabs'>
      {destinations.map(item => <a key={item.id} href={`/${item.id}`}
        aria-current={page === item.id ? 'page' : undefined}
        onPointerEnter={event => { if (event.pointerType === 'mouse' && page !== item.id) preloadSection(item.id) }}
        onFocus={() => { if (page !== item.id) preloadSection(item.id) }}
        onClick={event => { event.preventDefault(); navigate(item.id) }}>
        {item.label}{item.soon && !compact && <small>Скоро</small>}
      </a>)}
    </SlidingSelection>
  </nav>
}

type LibraryFilter = 'diary' | 'watchlist' | 'watched' | 'favorite' | 'rated' | 'reviews' | 'collections'
const libraryFilters: { id: LibraryFilter; label: string }[] = [
  { id: 'watchlist', label: 'Хочу посмотреть' },
  { id: 'collections', label: 'Коллекции' },
]
const diaryFilters: { id: LibraryFilter; label: string }[] = [
  { id: 'diary', label: 'Все записи' }, { id: 'watched', label: 'Просмотрено' }, { id: 'favorite', label: 'Любимое' },
  { id: 'rated', label: 'Оценки' }, { id: 'reviews', label: 'Рецензии' },
]
const isDiaryFilter = (filter: LibraryFilter) => diaryFilters.some(item => item.id === filter)
const pluralWorks = (count: number) => ({ one: 'произведение', few: 'произведения', many: 'произведений', other: 'произведения', zero: 'произведений', two: 'произведения' })[new Intl.PluralRules('ru').select(count)]

// Keep the same poster geometry; reveal only after the selected image is decoded.
const decodedPosters = new Set<string>()
function revealPoster(image: HTMLImageElement) {
  const source = image.currentSrc || image.src
  if (!image.complete || !image.naturalWidth) return
  if (decodedPosters.has(source)) { image.dataset.posterReady = 'cached'; return }
  const reveal = () => {
    if (!image.isConnected || (image.currentSrc || image.src) !== source || !image.naturalWidth) return
    decodedPosters.add(source)
    if (decodedPosters.size > 512) decodedPosters.delete(decodedPosters.values().next().value!)
    image.dataset.posterReady = 'true'
  }
  if (typeof image.decode === 'function') void image.decode().then(reveal, reveal)
  else reveal()
}
export const PosterTile = memo(function PosterTile({ data, showReview = false, catalogIndex, onRemove }: { data: CatalogSummary; showReview?: boolean; catalogIndex?: number; onRemove?: () => void }) {
  const openFilm = useWorkspace(state => state.openFilm)
  const entry = useLibrary(state => state.films[data.id])
  const isCatalog = catalogIndex !== undefined
  const [useOriginalPoster, setUseOriginalPoster] = useState(false)
  const film = useMemo(() => new Film(data), [data])
  const primaryPoster = posterUrl(film)
  const { poster, broken, recover, remember } = usePosterRecovery(film, primaryPoster, false)
  useEffect(() => setUseOriginalPoster(false), [data.id, poster])
  const eagerPoster = isCatalog && catalogIndex < 6
  const { srcSet: posterSources, sizes: posterSizes } = catalogPosterAttributes(poster, eagerPoster, isCatalog && !useOriginalPoster)
  const prefetch = useRef<number>(undefined)
  const clearPrefetch = () => window.clearTimeout(prefetch.current)
  const warmFilm = () => {
    void import('../views/film/view/film-card-dialog').catch(() => {})
    void loadCatalogDetails(data.id, AbortSignal.timeout(7000)).catch(() => {})
  }
  const prefetchDetails = () => {
    if (!isCatalog) return
    clearPrefetch()
    prefetch.current = window.setTimeout(warmFilm, 180)
  }
  const openTile = () => {
    clearPrefetch()
    // Start metadata and the dialog chunk together, including on touch devices.
    warmFilm()
    openFilm(film)
  }
  useEffect(() => () => window.clearTimeout(prefetch.current), [])
  return <article className='workspace-film-tile' data-collection-item={!!onRemove||undefined}>
    <button type='button' onClick={event=>{if(event.ctrlKey||event.metaKey||event.shiftKey){window.open('/film/'+data.id,'_blank','noopener,noreferrer');return}openTile()}} onMouseDown={event=>{if(event.button===1)event.preventDefault()}} onAuxClick={event=>{if(event.button===1){event.preventDefault();clearPrefetch();window.open('/film/'+data.id,'_blank','noopener,noreferrer')}}} aria-label={`Открыть: ${film.title}`} data-catalog-film-id={isCatalog ? data.id : undefined}
      onPointerEnter={event => { if (event.pointerType === 'mouse') prefetchDetails() }} onPointerLeave={clearPrefetch}
      onFocus={prefetchDetails} onBlur={clearPrefetch}>
      <div className='workspace-tile-poster'>
        {!broken && poster ? <img key={poster + ':' + useOriginalPoster} className='workspace-poster-image' ref={image => { if (image) revealPoster(image) }} onLoad={event => { revealPoster(event.currentTarget); remember() }} loading={eagerPoster ? 'eager' : 'lazy'}
          fetchPriority={catalogIndex === 0 ? 'high' : undefined} decoding='async' src={poster}
          srcSet={posterSources} sizes={posterSources ? posterSizes : undefined} width={300} height={450}
          alt='' onError={() => posterSources ? setUseOriginalPoster(true) : recover()} /> : <FilmIcon size={28} />}
        {!!entry?.rating && <span className='workspace-personal-rating'><Star size={10} fill='currentColor' />{entry.rating.toLocaleString('ru')}</span>}
        {isCatalog && Number.isFinite(film.rating) && <span className='workspace-tile-score'><Star size={10} fill='currentColor' aria-hidden='true' />{(film.rating / 10).toLocaleString('ru', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}</span>}
        {(entry?.favorite || !isCatalog && (entry?.watched || entry?.watchlist)) && <span className='workspace-tile-flags'>
          {entry?.favorite && <Heart size={12} fill='currentColor' />}{!isCatalog && entry?.watched && <CheckCheck size={14} />}{!isCatalog && entry?.watchlist && <Bookmark size={12} />}
        </span>}
      </div>
      <h3>{film.title}</h3>
      <p className='workspace-tile-meta'><time>{film.year || '—'}</time><span>·</span> {kindNames[film.kind]}{!isCatalog && Number.isFinite(film.rating) && <><span>·</span><Star size={10} />{(film.rating / 10).toLocaleString('ru', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}</>}</p>
    </button>
    {isCatalog && <div className='workspace-tile-actions' role='group' aria-label={`Отметки: ${film.title}`}>
      {([{ key: 'watchlist', label: 'Хочу посмотреть', Icon: Bookmark }, { key: 'watched', label: 'Просмотрено', Icon: CheckCheck }] as const)
        .map(({ key, label, Icon }) => <button key={key} type='button' aria-label={label} title={label} aria-pressed={!!entry?.[key]}
          onClick={() => {
            const library = useLibrary.getState()
            const current = library.films[data.id]
            const next = !current?.[key]
            library.updateFilm(data.id, { [key]: next, details: current?.details ?? snapshotFilm(film) })
            if (!useLibrary.getState().error) showToast(key === 'watchlist' ? (next ? 'Добавлено в «Хочу посмотреть»' : 'Убрано из «Хочу посмотреть»') : (next ? 'Отмечено как просмотренное' : 'Отметка просмотра снята'), next ? 'accent' : 'default')
          }}><Icon size={16} aria-hidden='true' fill={key==='watchlist'&&entry?.[key]?'currentColor':'none'} strokeWidth={entry?.[key]?2.8:1.6} /></button>)}
    </div>}
    {showReview && entry?.review && <p className='workspace-review-excerpt'>{entry.review}</p>}
    {onRemove && <button type='button' className='profile-remove-collection-item' aria-label={`Убрать «${film.title}» из коллекции`}
      title='Убрать из коллекции' onClick={onRemove}><X size={15} aria-hidden='true' /></button>}
  </article>
})

function CatalogPagination({ page, total, onChange, prefetchNext }: { page: number; total: number; onChange: (page: number) => void; prefetchNext?: () => void }) {
  const last = Math.ceil(total / CATALOG_PAGE_SIZE)
  if (last <= 1) return null
  const pages = [...new Set([1, page - 2, page - 1, page, page + 1, page + 2, last])]
    .filter(number => number >= 1 && number <= last).sort((a, b) => a - b)
  return <nav className='workspace-pagination' aria-label='Страницы каталога'>
    <button disabled={page <= 1} onClick={() => onChange(page - 1)}>Назад</button>
    {pages.map((number, index) => <span key={number} className='workspace-page-number'>
      {index > 0 && number - pages[index - 1] > 1 && <span aria-hidden='true'>…</span>}
      <button aria-label={`Страница ${number}`} aria-current={number === page ? 'page' : undefined}
        onClick={() => onChange(number)}>{number}</button>
    </span>)}
    <button disabled={page >= last} onClick={() => onChange(page + 1)} onPointerEnter={prefetchNext} onFocus={prefetchNext}>Далее</button>
  </nav>
}

function catalogCacheKey(filters: CatalogFilters, excluded: string, personal = '') {
  return JSON.stringify([filters.query, filters.kind, filters.genre, filters.actor, filters.director, filters.pageNumber,
    filters.sort || 'default', filters.decade || '', filters.minRating || '', !!filters.hideWatched, excluded,
    filters.genres?.join('|') ?? '', !!filters.includeAdult, filters.beforeYear || '', filters.maxRuntime || '', filters.seed || '', filters.personal || '', personal,filters.cartoonChannel||'',filters.cartoonStudio||'',!!filters.cartoonChildhood])
}

function DiaryPoster({ film }: { film: Film }) {
  const [broken, setBroken] = useState(false)
  const src = posterUrl(film)
  return <span className='profile-diary-poster'>
    {src && !broken ? <img src={src} alt='' loading='lazy' onError={() => setBroken(true)} /> : <FilmIcon size={22} aria-hidden='true' />}
  </span>
}

function DiaryRecord({ data, entry }: { data: CatalogSummary; entry?: FilmEntry }) {
  const film = new Film(data)
  const openFilm = useWorkspace(state => state.openFilm)
  const watchedAt = entry?.watched && entry.watchedAt ? new Date(entry.watchedAt) : undefined
  return <article className='profile-diary-record'>
    <button type='button' className='profile-poster-link' aria-label={`Открыть: ${film.title}`} onClick={() => openFilm(film)}><DiaryPoster film={film} /></button>
    <div>
      <h3><button type='button' onClick={() => openFilm(film)}>{film.title}</button></h3>
      <div className='profile-diary-meta'>
        {watchedAt && <time dateTime={watchedAt.toISOString()}>{watchedAt.toLocaleDateString('ru', { day: 'numeric', month: 'long', year: 'numeric' })}</time>}
        {!watchedAt && entry?.watched && <span>Просмотрено</span>}
        {!!entry?.rating && <span className='profile-diary-rating'><Star size={14} fill='currentColor' aria-hidden='true' />{entry.rating.toLocaleString('ru')} из 5</span>}
      </div>
      {entry?.review?.trim() && <p>{entry.review}</p>}
    </div>
  </article>
}

function RecentProfileFilms({ films, dated }: { films: CatalogSummary[]; dated: boolean }) {
  const openFilm = useWorkspace(state => state.openFilm)
  return <section className='profile-recent' aria-labelledby='profile-recent-title'>
    <h2 id='profile-recent-title'>{dated ? 'Последние просмотры' : 'Из просмотренного'}</h2>
    {films.length > 0 ? <ul>{films.map(item => {
      const film = new Film(item)
      return <li key={item.id}>
        <button type='button' onClick={() => openFilm(film)} title={film.title} aria-label={`Открыть: ${film.title}`}>
          <DiaryPoster film={film} />
        </button>
      </li>
    })}</ul> : <p>Отметьте фильм просмотренным, чтобы он появился здесь.</p>}
  </section>
}

export function Workspace() {
  const [reduceMotion] = useState(reduceMotionEnabled)
  const { page, filmPageId, menuOpen, setMenuOpen, navigate, catalogFilters, setCatalogFilters, randomOpen, setRandomOpen, searchOpen, setSearchOpen, selectedFilm } = useWorkspace()
  const showWorkspace = page !== 'hive'
  const catalogCovered = filmPageId !== undefined
  const previousFilmPage = useRef<number | undefined>(filmPageId)
  const showCatalog = page === 'catalog' && showWorkspace
  const library = useLibrary()
  const accountReady = useAccount(state => state.ready)
  const userId = useAccount(state => state.userId)
  const [recentSearches, setRecentSearches] = useState<string[]>([])
  const searchHistoryKey = `movie-hive-recent-searches:${userId ?? 'guest'}`
  useEffect(() => {
    try {
      const saved: unknown = JSON.parse(sessionStorage.getItem(searchHistoryKey) ?? '[]')
      setRecentSearches(Array.isArray(saved) ? saved.filter((item): item is string => typeof item === 'string').slice(0, 6) : [])
    } catch { setRecentSearches([]) }
  }, [searchHistoryKey])
  const rememberSearch = (value: string) => {
    const term = value.trim().slice(0, 120)
    if (term.length < 2) return
    setRecentSearches(previous => {
      const next = [term, ...previous.filter(item => item.toLocaleLowerCase('ru') !== term.toLocaleLowerCase('ru'))].slice(0, 6)
      try { sessionStorage.setItem(searchHistoryKey, JSON.stringify(next)) } catch {}
      return next
    })
  }
  const profileUserId = page === 'profile' && accountReady ? userId : null
  const profile = Boolean(profileUserId)
  const pageNeedsSignIn = (page === 'profile' || page === 'friends') && (!accountReady || !userId)
  const showcaseTicket = profile ? selectShowcaseTicket(library) : undefined
  const [catalog, setCatalog] = useState<CatalogPage>()
  const [catalogResultKey, setCatalogResultKey] = useState('')
  const [compactCatalog, setCompactCatalog] = useState(() => matchMedia('(max-width: 660px)').matches)
  const [pageStack, setPageStack] = useState<{ key: string; through: number; items: CatalogSummary[] }>()
  const pagePrefetch = useRef('')
  const [profileCatalog, setProfileCatalog] = useState<CatalogSummary[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(false)
  const [retry, setRetry] = useState(0)
  const [profilePage, setProfilePage] = useState(1)
  const [profileSection, setProfileSection] = useState<'overview' | 'library' | 'collections' | 'achievements' | 'progress' | 'taste'>('overview')
  const [profileQuery, setProfileQuery] = useState('')
  const [profileKind, setProfileKind] = useState('all')
  const [profileSort, setProfileSort] = useState('auto')
  const readyTickets = useMemo(() => profile ? readyAchievementTickets(library) : [],
    [profile, library.films, library.collections, library.togetherResults, library.earnedTickets])
  const { query, kind, genre, actor, director, pageNumber, sort, decade, minRating, hideWatched, includeAdult, beforeYear, maxRuntime } = catalogFilters
  const { cartoonChannel, cartoonStudio }=catalogFilters
  const extraFilters = [decade, minRating, hideWatched, includeAdult].filter(Boolean).length
  const [phoneFilters, setPhoneFilters] = useState(false)
  const [libraryFilter, setLibraryFilter] = useState<LibraryFilter>('diary')
  const [collectionName, setCollectionName] = useState('')
  const [collectionAccess,setCollectionAccess]=useState<CollectionAccess>(privateAccess)
  const [creatingCollectionBusy,setCreatingCollectionBusy]=useState(false)
  const [collectionAccessError,setCollectionAccessError]=useState('')
  const [collectionId, setCollectionId] = useState('')
  const [sharedCollectionId,setSharedCollectionId]=useState('')
  const contentRef = useRef<HTMLDivElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const catalogCache = useRef(new Map<string, { result: CatalogPage; expiresAt: number }>())
  const categoryWarm = useRef<{ key: string; controller: AbortController; promise: Promise<void> } | undefined>(undefined)
  const excludedKey = useMemo(() => hideWatched ? Object.keys(library.films).filter(id => library.films[id].watched).join(',') : '', [hideWatched, library.films])
  const personal = catalogFilters.personal
  const personSearch = !!(actor.trim() || director.trim())
  const unifiedSearch = personSearch || (!!query.trim() && !personal)
  const personalKey = useMemo(() => personal ? Object.keys(library.films).filter(id => library.films[id]?.[personal] && (!hideWatched || !library.films[id].watched)).map(Number).sort((a,b)=>a-b).join(',') : '', [personal, hideWatched, library.films])
  const catalogKey = catalogCacheKey(catalogFilters, excludedKey, personalKey)
  const filterKey = catalogCacheKey({ ...catalogFilters, pageNumber: 1 }, excludedKey, personalKey)
  const selectedGenres = useMemo(() => [...new Set([genre, ...(catalogFilters.genres ?? [])].filter(Boolean))], [genre, catalogFilters.genres])
  const phoneFilterCount = extraFilters + selectedGenres.length + [sort && sort !== 'default', personal, cartoonChannel, cartoonStudio].filter(Boolean).length
  const catalogPosition = useRef<{ key: string; top: number }>(undefined)
  useEffect(() => {
    if (!showCatalog) return
    const closeOutside = (event: PointerEvent) => {
      const target = event.target
      if (!(target instanceof Element)) return
      // Radix select menus are portaled outside the disclosure.
      if (target.closest('[role=listbox],[role=option],[data-radix-popper-content-wrapper]')) return
      document.querySelectorAll<HTMLDetailsElement>('details[name=catalog-filter-disclosure][open]').forEach(panel => {
        if (!panel.contains(target)) panel.open = false
      })
    }
    document.addEventListener('pointerdown', closeOutside)
    return () => document.removeEventListener('pointerdown', closeOutside)
  }, [showCatalog])

  useEffect(() => {
    const media = matchMedia('(max-width: 660px)')
    const update = () => setCompactCatalog(media.matches)
    media.addEventListener('change', update)
    return () => media.removeEventListener('change', update)
  }, [])

  const saveCatalogPage = useCallback((key: string, result: CatalogPage) => {
    const entries = catalogCache.current
    entries.delete(key)
    entries.set(key, { result, expiresAt: Date.now() + CATALOG_CACHE_TTL })
    const oldest = entries.keys().next().value
    if (entries.size > CATALOG_CACHE_LIMIT && oldest !== undefined) entries.delete(oldest)
  }, [])

  const canWarmNow = useCallback(() => {
    const state = useWorkspace.getState()
    const connection = (navigator as Navigator & { connection?: Parameters<typeof canWarmConnection>[0] }).connection
    return state.page === 'catalog' && state.filmPageId === undefined && !state.selectedFilm &&
      !document.hidden && navigator.onLine !== false && canWarmConnection(connection) && canWarmCategories(state.catalogFilters)
  }, [])

  const warmCategory = useCallback((filters: CatalogFilters) => {
    if (!canWarmNow() || !canWarmCategories(filters)) return Promise.resolve()
    const key = catalogCacheKey(filters, '')
    const current = useWorkspace.getState().catalogFilters
    if (key === catalogCacheKey(current, '') || (catalogCache.current.get(key)?.expiresAt ?? 0) > Date.now()) return Promise.resolve()
    if (categoryWarm.current) return categoryWarm.current.promise
    const controller = new AbortController()
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(7000)])
    const promise = loadCatalogPage(filters, signal).then(result => {
      if (signal.aborted) return
      saveCatalogPage(key, result)
      if (!canWarmNow() || useWorkspace.getState().catalogFilters.kind === filters.kind) return
      // Warm only the first four posters, using exactly the same srcset/sizes as visible tiles.
      for (const item of result.items.slice(0, 4)) {
        const poster = posterUrl(new Film(item))
        if (!poster || !/^https?:\/\//.test(poster) && !poster.startsWith('/poster-image/')) continue
        const image = new Image()
        image.decoding = 'async'
        image.fetchPriority = 'low'
        const attributes = catalogPosterAttributes(poster, true)
        if (attributes.sizes) image.sizes = attributes.sizes
        if (attributes.srcSet) image.srcset = attributes.srcSet
        image.src = poster
      }
    }).catch(() => {}).finally(() => {
      if (categoryWarm.current?.controller === controller) categoryWarm.current = undefined
    })
    categoryWarm.current = { key, controller, promise }
    return promise
  }, [canWarmNow, saveCatalogPage])

  useEffect(() => {
    const cancel = () => {
      if (!canWarmNow()) categoryWarm.current?.controller.abort()
    }
    cancel()
    // Keep a warm request only if it matches the category the user just chose.
    // An unrelated background request must not compete with foreground navigation.
    if (categoryWarm.current && categoryWarm.current.key !== catalogKey) categoryWarm.current.controller.abort()
    document.addEventListener('visibilitychange', cancel)
    window.addEventListener('offline', cancel)
    return () => {
      document.removeEventListener('visibilitychange', cancel)
      window.removeEventListener('offline', cancel)
    }
  }, [showCatalog, catalogCovered, selectedFilm, catalogKey, canWarmNow])
  useEffect(() => () => categoryWarm.current?.controller.abort(), [])

  useEffect(() => {
    if (!menuOpen) return
    const trigger = document.querySelector<HTMLButtonElement>('[aria-controls="workspace-menu"]')
    menuRef.current?.querySelector<HTMLAnchorElement>('[aria-current="page"]')?.focus()

    const dismissOutside = (event: PointerEvent) => {
      if (!(event.target instanceof Node)) return
      if (menuRef.current?.contains(event.target) || trigger?.contains(event.target)) return
      setMenuOpen(false)
    }
    const dismissOnEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      event.stopPropagation()
      setMenuOpen(false)
      trigger?.focus()
    }
    document.addEventListener('pointerdown', dismissOutside)
    document.addEventListener('keydown', dismissOnEscape)
    return () => {
      document.removeEventListener('pointerdown', dismissOutside)
      document.removeEventListener('keydown', dismissOnEscape)
    }
  }, [menuOpen, setMenuOpen])

  useEffect(() => {
    if (!showCatalog) return
    const cached = catalogCache.current.get(catalogKey)
    if (cached && cached.expiresAt > Date.now()) {
      setCatalog(cached.result)
      setCatalogResultKey(catalogKey)
      setLoading(false)
      setError(false)
      return
    }
    const request = new AbortController()
    setLoading(true)
    setError(false)
    const load = () => {
      loadCatalogPage(catalogFilters, request.signal, excludedKey ? excludedKey.split(',').map(Number) : [], personalKey ? personalKey.split(',').map(Number) : [])
        .then(result => {
          if (request.signal.aborted) return
          saveCatalogPage(catalogKey, result)
          setCatalog(result)
          setCatalogResultKey(catalogKey)
        })
        .catch(() => { if (!request.signal.aborted) setError(true) })
        .finally(() => { if (!request.signal.aborted) setLoading(false) })
    }
    // Only text search needs debouncing; category and page changes start immediately.
    const timeout = query ? window.setTimeout(load, 160) : undefined
    if (timeout === undefined) load()
    return () => { window.clearTimeout(timeout); request.abort() }
  }, [showCatalog, catalogKey, catalogFilters, excludedKey, personalKey, query, retry, saveCatalogPage])
  useLayoutEffect(() => {
    const position = catalogPosition.current
    if (showCatalog && contentRef.current) {
      if (position?.key === catalogKey) contentRef.current.scrollTop = position.top
      else if (pageStack?.key !== filterKey || pageStack.through !== pageNumber) contentRef.current.scrollTop = 0
    }
  }, [showCatalog, catalogKey, filterKey, pageNumber, pageStack])
  useLayoutEffect(() => {
    const previous = previousFilmPage.current
    previousFilmPage.current = filmPageId
    if (showCatalog && filmPageId === undefined && previous !== undefined) {
      contentRef.current?.querySelector<HTMLElement>(`[data-catalog-film-id="${previous}"]`)?.focus({ preventScroll: true })
    }
  }, [showCatalog, filmPageId])
  useEffect(() => { setProfilePage(1) }, [libraryFilter, collectionId, profileQuery, profileKind, profileSort])
  useEffect(() => {
    if (!profile) { setProfileSection('overview'); setLibraryFilter('diary'); setCollectionId('');setSharedCollectionId('') }
  }, [profile])

  const genres = useMemo(() => kind==='cartoon' ? [...new Set([...(catalog?.cartoonOptions ? catalog.genres : Object.keys(cartoonGenreLabels)),...selectedGenres])] : [...new Set([...(catalog?.genres ?? []).filter(item => item !== 'Anime' && !Object.hasOwn(cartoonGenreLabels,item) && (includeAdult || item !== 'Adult')), ...selectedGenres])]
    .sort((a, b) => (genreNames[a] || a).localeCompare(genreNames[b] || b, 'ru')), [kind,catalog, selectedGenres, includeAdult])
  const saved = useMemo(() => profile ? savedFilms(profileCatalog, library.films, library.collections) : [], [profile, profileCatalog, library.films, library.collections])
  const selectedCollection = library.collections.find(collection => collection.id === collectionId)
  const [creatingTape, setCreatingTape] = useState(false)
  const [tapeColor, setTapeColor] = useState<Collection['color']>()
  const [addingToTape, setAddingToTape] = useState<string>()
  const showingCollections = page === 'profile' && profileSection === 'collections'
  const diaryFilter = isDiaryFilter(libraryFilter)
  const showingDiary = page === 'profile' && (profileSection === 'overview' || profileSection === 'library') && diaryFilter && libraryFilter !== 'favorite'
  const byWatchDate = useCallback((a: CatalogSummary, b: CatalogSummary) => (library.films[b.id]?.watchedAt ?? 0) - (library.films[a.id]?.watchedAt ?? 0), [library.films])
  const watchedFilms = useMemo(() => saved.filter(item => library.films[item.id]?.watched).sort(byWatchDate), [saved, library.films, byWatchDate])
  const latestWatched = useMemo(() => watchedFilms.filter(item => library.films[item.id]?.watchedAt), [watchedFilms, library.films])
  const recentFilms = useMemo(() => (latestWatched.length ? latestWatched : watchedFilms).slice(0, 5), [latestWatched, watchedFilms])
  const [favoriteSeed, setFavoriteSeed] = useState(() => Math.random())
  useEffect(() => { if (profile) setFavoriteSeed(Math.random()) }, [profile])
  const favoriteShelf = useMemo(() => {
    const items = saved.filter(item => library.films[item.id]?.favorite)
    // Stable during the current visit; reshuffle on entering the profile.
    const rank = (id: number) => {
      let value = Math.imul(id ^ Math.floor(favoriteSeed * 0xffffffff), 0x45d9f3b)
      value = Math.imul(value ^ (value >>> 16), 0x45d9f3b)
      return (value ^ (value >>> 16)) >>> 0
    }
    return items.sort((a, b) => rank(a.id) - rank(b.id)).slice(0, 12)
  }, [saved, library.films, favoriteSeed])
  const profileBackdrop = useMemo(() => profile ? saved
    .filter(item => library.films[item.id]?.favorite || library.films[item.id]?.rating === 5)
    .sort(byWatchDate).map(item => new Film(item).backdrop).find(Boolean) : undefined, [profile, saved, library.films, byWatchDate])
  const continueFilms = useMemo(() => profile ? saved.flatMap(item => {
    const entry = library.films[item.id]
    const film=new Film(item)
    const episodic=film.mediaType==='tv'
    const resume=resumePresentation(entry,episodic,episodic?catalogEpisodeSnapshot(film.tmdbId,film.imdbId,{seasonCounts:film.seasonCounts,tvmazeId:film.providerTvmazeId}):[])
    if(!resume)return []
    const {target,pendingFrom,seconds,percent,updatedAt}=resume
    const time=seconds?`${Math.floor(seconds/60)}:${String(Math.floor(seconds%60)).padStart(2,'0')}`:''
    const label=[target&&`Сезон ${target.season} · Серия ${target.episode}`,pendingFrom&&`Последняя отметка: С${pendingFrom.season} Э${pendingFrom.episode}`,time].filter(Boolean).join(' · ')
    return [{item,label,percent,updatedAt}]
  }).sort((a, b) => b.updatedAt - a.updatedAt) : [], [profile, saved, library.films])
  const profileFilms = useMemo(() => {
    if (!profile) return []
    const term = profileQuery.trim().toLocaleLowerCase('ru')
    const films = saved.filter(item => {
      const entry = library.films[item.id]
      if (libraryFilter === 'diary') return !!(entry?.watched || entry?.review?.trim() || entry?.rating)
      if (libraryFilter === 'collections') return !!selectedCollection?.films.includes(item.id)
      if (libraryFilter === 'rated') return !!entry?.rating
      if (libraryFilter === 'reviews') return !!entry?.review
      return !!entry?.[libraryFilter]
    }).filter(item => {
      if (showingCollections || profileKind === 'all' && !term) return true
      const film = new Film(item)
      return (profileKind === 'all' || film.kind === profileKind) &&
        (!term || `${film.title} ${film.originalTitle ?? ''} ${film.year || ''}`.toLocaleLowerCase('ru').includes(term))
    })
    if (!showingCollections && profileSort === 'rating') films.sort((a, b) =>
      (library.films[b.id]?.rating ?? 0) - (library.films[a.id]?.rating ?? 0) || byWatchDate(a, b) || a.title.localeCompare(b.title, 'ru'))
    else if (!showingCollections && profileSort === 'title') films.sort((a, b) => a.title.localeCompare(b.title, 'ru'))
    else if (diaryFilter || !showingCollections && profileSort === 'date') films.sort(byWatchDate)
    return films
  }, [profile, saved, library.films, libraryFilter, selectedCollection, showingCollections, profileQuery, profileKind, profileSort, diaryFilter, byWatchDate])
  const effectiveProfilePage = Math.min(profilePage, Math.max(1, Math.ceil(profileFilms.length / CATALOG_PAGE_SIZE)))
  const profileStart = (effectiveProfilePage - 1) * CATALOG_PAGE_SIZE
  const profileItems = useMemo(() => profileFilms.slice(profileStart, profileStart + CATALOG_PAGE_SIZE), [profileFilms, profileStart])
  const profileIds = useMemo(() => [...new Set((profile ? saved : [])
    .filter(item => !library.films[item.id]?.details).map(item => item.id))].join(','), [profile, saved, library.films])
  useEffect(() => {
    if (!profile || !profileIds) return
    const request = new AbortController()
    const ids = profileIds.split(',')
    const pages = Array.from({ length: Math.ceil(ids.length / CATALOG_PAGE_SIZE) }, (_, index) =>
      ids.slice(index * CATALOG_PAGE_SIZE, (index + 1) * CATALOG_PAGE_SIZE).join(','))
    async function fill() {
      const result: CatalogSummary[] = []
      for (let offset = 0; offset < pages.length && !request.signal.aborted; offset += 4) {
        const group = await Promise.all(pages.slice(offset, offset + 4).map(ids => lookupCatalog(ids, request.signal)))
        result.push(...group.flat())
      }
      if (!request.signal.aborted) setProfileCatalog(result)
    }
    void fill().catch(() => {})
    return () => request.abort()
  }, [profile, profileIds])
  const readyPage = catalogCache.current.get(catalogKey)
  const activeCatalog = catalogResultKey === catalogKey ? catalog
    : readyPage && readyPage.expiresAt > Date.now() ? readyPage.result : undefined

  useEffect(() => {
    if (!showCatalog || !activeCatalog || catalogCovered || selectedFilm || !canWarmNow()) return
    const targets = categoryWarmTargets(catalogFilters)
    if (!targets.length) return
    let stopped = false
    let timer: number | undefined
    let idle: number | undefined
    const next = async () => {
      if (stopped || !canWarmNow()) return
      const target = targets.shift()
      if (!target) return
      await warmCategory(target)
      if (!stopped) timer = window.setTimeout(scheduleIdle, 700)
    }
    const scheduleIdle = () => {
      if (stopped || !canWarmNow()) return
      if (typeof window.requestIdleCallback === 'function') idle = window.requestIdleCallback(() => { void next() }, { timeout: 2500 })
      else void next()
    }
    timer = window.setTimeout(scheduleIdle, 1200)
    return () => {
      stopped = true
      window.clearTimeout(timer)
      if (idle !== undefined) window.cancelIdleCallback(idle)
    }
  }, [showCatalog, activeCatalog, catalogCovered, selectedFilm, catalogFilters, canWarmNow, warmCategory])
  const results = useMemo(() => {
    if (profile) return profileItems
    if (!showCatalog) return []
    const previousPages = compactCatalog && pageStack?.key === filterKey && pageStack.through === pageNumber ? pageStack.items : []
    const seenTiles = new Set(previousPages.map(item => item.id))
    return [...previousPages, ...(activeCatalog?.items ?? []).filter(item => !seenTiles.has(item.id))]
  }, [profile, profileItems, showCatalog, compactCatalog, pageStack, filterKey, pageNumber, activeCatalog])
  const total = profile ? profileFilms.length : activeCatalog?.total ?? catalog?.total ?? 0
  const busy = !profile && !activeCatalog && (loading || !error)
  const failed = !profile && !activeCatalog && error
  const currentPage = profile ? effectiveProfilePage : activeCatalog?.page ?? pageNumber
  const prefetchNext = () => {
    if (!activeCatalog || currentPage * CATALOG_PAGE_SIZE >= activeCatalog.total) return
    const filters = { ...catalogFilters, pageNumber: currentPage + 1 }
    const key = catalogCacheKey(filters, excludedKey, personalKey)
    if (pagePrefetch.current === key || (catalogCache.current.get(key)?.expiresAt ?? 0) > Date.now()) return
    pagePrefetch.current = key
    void loadCatalogPage(filters, AbortSignal.timeout(7000), excludedKey ? excludedKey.split(',').map(Number) : [], personalKey ? personalKey.split(',').map(Number) : [])
      .then(result => saveCatalogPage(key, result)).catch(() => {})
      .finally(() => { if (pagePrefetch.current === key) pagePrefetch.current = '' })
  }
  const appendPage = () => {
    if (busy || !activeCatalog || currentPage * CATALOG_PAGE_SIZE >= total) return
    const nextPage = currentPage + 1
    setPageStack({ key: filterKey, through: nextPage, items: results })
    setCatalogFilters({ pageNumber: nextPage })
  }
  const openLibrary = (filter: LibraryFilter, collection = '') => {
    setProfileSection(filter === 'diary' ? 'overview' : filter === 'collections' ? 'collections' : 'library')
    setLibraryFilter(filter)
    setCollectionId(collection)
    if (filter !== 'collections') setSharedCollectionId('')
    // Entering a shelf should never silently keep another shelf's filters.
    setProfileQuery('');setProfileKind('all');setProfilePage(1)
  }
  const openProfileSection = (section: 'achievements' | 'progress' | 'taste') => {
    if (profileSection === section) return
    contentRef.current?.scrollTo({ top: 0 })
    setProfileSection(section)
  }
  const changePage = (number: number) => {
    if (busy || number === currentPage) return
    if (profile) setProfilePage(number)
    else { setPageStack(undefined); setCatalogFilters({ pageNumber: number }) }
    contentRef.current?.scrollTo({ top: 0 })
  }

  return <>
    {menuOpen && page === 'hive' && (
      <div className='workspace-menu' id='workspace-menu' ref={menuRef} data-voroforce-input-ignore>
        <SlidingNavigation compact />
      </div>
    )}
    {randomOpen && page === 'hive' && <Suspense fallback={null}><RandomFilm onClose={() => setRandomOpen(false)} /></Suspense>}
    {searchOpen && page === 'hive' && <Suspense fallback={null}><HiveSearch onClose={() => setSearchOpen(false)} /></Suspense>}
    {showWorkspace && <main className={page === 'together' ? 'workspace-page workspace-together' : 'workspace-page'} data-page={page}
      data-reduce-motion={reduceMotion || undefined}
      inert={catalogCovered} data-film-open={catalogCovered || undefined}
      data-profile-auth={pageNeedsSignIn || undefined} ref={contentRef}
      onScroll={event => {
        const main = event.currentTarget
        const top = main.scrollTop
        if (page === 'catalog') catalogPosition.current = { key: catalogKey, top }
        const scrolled = top > 0
        if (main.hasAttribute('data-scrolled') !== scrolled) main.toggleAttribute('data-scrolled', scrolled)
      }} aria-label={destinations.find(item => item.id === page)?.label}>
      {!reduceMotion && !showCatalog && page !== 'profile' && page !== 'friends' && <Suspense fallback={null}>
        <DrapeBackground className='workspace-drape' wind={0.55} interactionRef={contentRef} paused={!!selectedFilm || catalogCovered}>{null}</DrapeBackground>
      </Suspense>}
      <header className='workspace-header'>
        <CatalogBrand/>
        <SlidingNavigation />
        <WorkspaceSettings />
      </header>
      <div className={pageNeedsSignIn ? 'workspace-profile-auth' : profile ? 'workspace-content workspace-profile-layout' : 'workspace-content'}>
        {pageNeedsSignIn ? (accountReady ? <Suspense fallback={<SectionLoading />}><AccountSignIn /></Suspense> : <p role='status'>Проверяем вход…</p>)
          : page === 'together' ? <Suspense fallback={<SectionLoading />}><Together /></Suspense>
          : page === 'friends' && userId ? <Suspense fallback={<SectionLoading />}><Friends key={userId} /></Suspense> : <>
          {profileUserId ? <>
            <section className='profile-diary-header' aria-labelledby='workspace-profile-title'>
              {profileBackdrop && <img className='profile-header-backdrop' alt='' loading='lazy'
                src={sitePosterUrl(profileBackdrop.startsWith('/') ? `/poster-image/w1280${profileBackdrop}` : profileBackdrop)} />}
              <div>
                <h1 id='workspace-profile-title'>Мой профиль</h1>
                <div className='profile-diary-identity'>
                  <Suspense fallback={<SectionLoading />}><AccountProfile key={profileUserId} userId={profileUserId} transfer={<Suspense fallback={<SectionLoading/>}><LibraryTransfer key={profileUserId}/></Suspense>} actions={<Suspense fallback={null}><ShowcaseSettings key={profileUserId} userId={profileUserId} inline /></Suspense>} /></Suspense>
                  <div className='profile-club-stats' aria-label='Статистика библиотеки'><div><strong>{watchedFilms.length}</strong><span>Просмотрено</span></div><div><strong>{Object.values(library.films).filter(item => item.review?.trim()).length}</strong><span>Рецензии</span></div><div><strong>{library.collections.length}</strong><span>Кассеты</span></div></div>
                </div>
              </div>
              {showcaseTicket && <button className='profile-header-ticket' type='button'
                aria-label={`Открыть альбом: ${achievementTickets[showcaseTicket].title}`}
                onClick={() => openProfileSection('achievements')}>
                <Suspense fallback={null}><TicketArt ticket={showcaseTicket} date={library.ticketDates?.[showcaseTicket]} decorative /></Suspense>
              </button>}
              <RecentProfileFilms films={recentFilms} dated={latestWatched.length > 0} />
            </section>
            <SlidingSelection className='workspace-library-filters profile-diary-tabs profile-primary-tabs' role='group' aria-label='Разделы профиля'>
              <button type='button' aria-pressed={profileSection === 'overview'} onClick={() => openLibrary('diary')}>Обзор</button>
              <button type='button' aria-pressed={profileSection === 'library' || profileSection === 'progress'} onClick={() => {
                if (profileSection !== 'library' && profileSection !== 'progress') openLibrary('watched')
              }}>Библиотека</button>
              <button type='button' aria-pressed={profileSection === 'collections'} onClick={() => openLibrary('collections')}>Коллекции</button>
              <button type='button' className='workspace-profile-extra' aria-pressed={profileSection === 'achievements'} onClick={() => openProfileSection('achievements')}>
                Достижения{readyTickets.length > 0 && <span className='profile-ticket-badge' aria-label={`Готово к печати: ${readyTickets.length}`}>{readyTickets.length}</span>}
              </button>
              <button type='button' className='workspace-profile-extra' aria-pressed={profileSection === 'taste'} onClick={() => openProfileSection('taste')}>Статистика</button>
            </SlidingSelection>
            {(profileSection === 'library' || profileSection === 'progress') && <div className='profile-library-tabs' role='group' aria-label='Разделы библиотеки'>
              {[...diaryFilters.filter(item => item.id !== 'diary'), ...libraryFilters.filter(item => item.id !== 'collections')].map(item => <button type='button' key={item.id} aria-pressed={profileSection === 'library' && libraryFilter === item.id} onClick={() => openLibrary(item.id)}>{item.label}</button>)}
              <button type='button' aria-pressed={profileSection === 'progress'} onClick={() => openProfileSection('progress')}>Прогресс</button>
            </div>}
            {showingDiary && libraryFilter === 'diary' && !!continueFilms.length && <section className='profile-continue' aria-labelledby='profile-continue-title'>
              <h2 id='profile-continue-title'>Продолжить просмотр</h2>
              <ul>{continueFilms.map(({ item, label, percent }) => <li key={item.id}>
                <button type='button' aria-label={`Продолжить просмотр: ${item.title}`} onClick={() => useWorkspace.getState().openFilm(new Film(item), true)}>
                  <DiaryPoster film={new Film(item)} />
                  <span className='profile-continue-copy'><strong>{item.title}</strong><small>{label}</small>
                    {percent !== undefined && <progress aria-label='Просмотрено' value={percent} max={100} />}</span>
                  <Play size={15} aria-hidden='true' />
                </button>
                <button type='button' className='profile-continue-remove'
                  aria-label={`Убрать «${item.title}» из продолжения просмотра`}
                  title='Убрать из продолжения просмотра'
                  onClick={() => library.updateFilm(item.id, { resumeHidden: true })}>
                  <X size={13} aria-hidden='true' />
                </button>
              </li>)}</ul>
            </section>}
            {showingDiary && libraryFilter === 'diary' && favoriteShelf.length > 0 && <section className='profile-favorite-shelf'><div className='profile-favorite-heading'><h2>Любимое</h2><button type='button' className='profile-diary-section-link' onClick={() => openLibrary('favorite')}>Все ({saved.filter(item => library.films[item.id]?.favorite).length}) →</button></div><ul>{favoriteShelf.map(item => <li key={item.id}><button type='button' title={item.title} aria-label={`Открыть: ${item.title}`} onClick={() => useWorkspace.getState().openFilm(new Film(item))}><DiaryPoster film={new Film(item)} /><span>{item.title}</span></button></li>)}</ul></section>}
            {(profileSection === 'library' || profileSection === 'overview') && <div className='profile-library-tools'>
              <label className='workspace-search'><Search size={16} aria-hidden='true' /><input type='search' aria-label='Поиск в библиотеке'
                placeholder='Название или год' value={profileQuery} maxLength={120} onChange={event => setProfileQuery(event.target.value)} /></label>
              <Select value={profileKind} onValueChange={setProfileKind}>
                <SelectTrigger aria-label='Тип тайтла в библиотеке' className='workspace-genre-trigger'><SelectValue /></SelectTrigger>
                <SelectContent className='workspace-genre-menu'>
                  <SelectItem value='all'>Все типы</SelectItem>
                  {Object.entries(kindNames).map(([id, label]) => <SelectItem key={id} value={id}>{label}</SelectItem>)}
                </SelectContent>
              </Select>
              <Select value={profileSort} onValueChange={setProfileSort}>
                <SelectTrigger aria-label='Сортировка библиотеки' className='workspace-genre-trigger'><SelectValue /></SelectTrigger>
                <SelectContent className='workspace-genre-menu'>
                  <SelectItem value='auto'>По умолчанию</SelectItem><SelectItem value='rating'>По моей оценке</SelectItem>
                  <SelectItem value='date'>По дате просмотра</SelectItem><SelectItem value='title'>По названию</SelectItem>
                </SelectContent>
              </Select>
              {libraryFilter === 'watchlist' && <button type='button' className='workspace-primary' disabled={!profileFilms.length} onClick={() => {
                const item = profileFilms[Math.floor(Math.random() * profileFilms.length)]
                if (item) useWorkspace.getState().openFilm(new Film(item))
              }}>{profileQuery || profileKind !== 'all' ? 'Случайный из результатов' : 'Случайный из моего списка'}</button>}
            </div>}
          </> : <>
            <div className='workspace-title-row'><div><span className='workspace-eyebrow catalog-eyebrow'>КИНОТЕКА</span><h1>Каталог</h1></div></div>
            <div className='catalog-control-panel' data-phone-filters={phoneFilters || undefined}><div className='workspace-catalog-tools'>{!unifiedSearch && <SlidingSelection className='workspace-kind-tabs' role='group' aria-label='Тип произведения'>{[['movie', 'Фильмы'], ['tv', 'Сериалы'], ['cartoon', 'Мультфильмы'], ['anime', 'Аниме']].map(([id, label]) => <button key={id} aria-pressed={!query.trim() && kind === id}
                onPointerEnter={event => { if (event.pointerType === 'mouse' && kind !== id && !loading) void warmCategory({ ...catalogFilters, kind: id, pageNumber: 1 }) }}
                onFocus={() => { if (kind !== id && !loading) void warmCategory({ ...catalogFilters, kind: id, pageNumber: 1 }) }}
                onClick={() => setCatalogFilters({ kind: id })}>{label}</button>)}</SlidingSelection>}
              <div className='workspace-search-wrap'>
                <label className='workspace-search'><Search size={16} /><input aria-label='Поиск по названию, актёру или режиссёру'
                  placeholder='Поиск по всем категориям' maxLength={120} value={query} onChange={event => setCatalogFilters({ query: event.target.value })}
                  onKeyDown={event => { if (event.key === 'Enter') rememberSearch(query) }} />
                  {query && <button type='button' onClick={() => setCatalogFilters({ query: '' })} aria-label='Очистить поиск'><X size={14} /></button>}</label>
                {query.trim().length >= 2 && !!activeCatalog?.items.length && <ul className='workspace-search-suggestions' aria-label='Подсказки по поиску'>
                  {activeCatalog.items.slice(0, 5).map(item => <li key={item.id}><button type='button'
                    onClick={() => { rememberSearch(query); useWorkspace.getState().openFilm(new Film(item)) }}>{item.title}{item.release_year ? ` · ${item.release_year}` : ''}</button></li>)}
                </ul>}
              </div>
              <button type='button' className='workspace-genre-trigger workspace-phone-filters' aria-expanded={phoneFilters} onClick={() => setPhoneFilters(open => !open)}>
                <SlidersHorizontal size={15} aria-hidden='true' />Фильтры{phoneFilterCount > 0 && <span className='workspace-filter-count' aria-label={`Активных фильтров: ${phoneFilterCount}`}>{phoneFilterCount}</span>}
              </button>
              <details name='catalog-filter-disclosure' className='workspace-genre-picker' onPointerLeave={event => { if (event.pointerType === 'mouse') event.currentTarget.open = false }} onKeyDown={event => {
                if (event.key !== 'Escape' || !event.currentTarget.open) return
                event.currentTarget.open = false
                event.currentTarget.querySelector('summary')?.focus()
              }}>
                <summary className='workspace-genre-trigger'>{selectedGenres.length ? `Жанры · ${selectedGenres.length}` : 'Все жанры'}<ChevronDown size={14} aria-hidden='true' /></summary>
                <div className='workspace-genre-options' aria-label='Выберите до трёх жанров'>
                  <button type='button' onClick={() => setCatalogFilters({ genre: '', genres: [] })}>Сбросить жанры</button>
                  {genres.map(item => <button type='button' key={item} aria-pressed={selectedGenres.includes(item)}
                    disabled={selectedGenres.length >= 3 && !selectedGenres.includes(item)} onClick={() => setCatalogFilters({
                      genre: '', genres: selectedGenres.includes(item) ? selectedGenres.filter(value => value !== item) : [...selectedGenres, item],
                    })}>{cartoonGenreLabels[item] || genreNames[item] || item}</button>)}
                </div>
              </details>
              <Select value={!sort ? 'default' : sort === 'new' ? 'newest' : sort} onValueChange={value => setCatalogFilters({
                sort: value, seed: value === 'shuffle' ? String(crypto.getRandomValues(new Uint32Array(1))[0]) : '',
              })}>
                <SelectTrigger aria-label='Сортировка' className='workspace-genre-trigger'><SelectValue /></SelectTrigger>
                <SelectContent className='workspace-genre-menu cinema-catalog-menu'>
                  <SelectItem value='default'>Актуальное</SelectItem>
                  <SelectItem value='newest'>Новое</SelectItem>
                  <SelectItem value='popular'>По популярности</SelectItem>
                  <SelectItem value='rating'>По рейтингу</SelectItem>
                  <SelectItem value='oldest'>Сначала старые</SelectItem>
                  <SelectItem value='shuffle'>Вперемешку</SelectItem>
                </SelectContent>
              </Select>
              <details name='catalog-filter-disclosure' className='workspace-catalog-extra' onPointerLeave={event => { if (event.pointerType === 'mouse' && !document.querySelector('[role=listbox]') && !event.currentTarget.querySelector('[aria-expanded=true]')) event.currentTarget.open = false }} onKeyDown={event => {
                if (event.key !== 'Escape' || event.defaultPrevented || !event.currentTarget.open) return
                event.currentTarget.open = false
                event.currentTarget.querySelector('summary')?.focus()
              }}>
                <summary className='workspace-genre-trigger'><SlidersHorizontal size={15} aria-hidden='true' /><span className='workspace-filter-wide'>Фильтры</span><span className='workspace-filter-narrow'>Годы и оценка</span>
                  {extraFilters > 0 && <span className='workspace-filter-count' aria-label={`Активных фильтров: ${extraFilters}`}>{extraFilters}</span>}
                </summary>
                <div className='workspace-catalog-filter-panel'>
                  <Select value={decade || 'all'} onValueChange={value => setCatalogFilters({ decade: value === 'all' ? '' : value })}>
                    <SelectTrigger aria-label='Десятилетие' className='workspace-genre-trigger'><SelectValue /></SelectTrigger>
                    <SelectContent className='workspace-genre-menu cinema-catalog-menu'>
                      <SelectItem value='all'>Все десятилетия</SelectItem>
                      {catalog?.decades?.map(year => <SelectItem key={year} value={String(year)}>{year}–{year + 9}</SelectItem>)}
                    </SelectContent>
                  </Select>
                  <Select value={minRating || 'all'} onValueChange={value => setCatalogFilters({ minRating: value === 'all' ? '' : value })}>
                    <SelectTrigger aria-label='Минимальная оценка' className='workspace-genre-trigger'><SelectValue /></SelectTrigger>
                    <SelectContent className='workspace-genre-menu cinema-catalog-menu'>
                      <SelectItem value='all'>Любая оценка</SelectItem>
                      {[6, 7, 8, 9].map(value => <SelectItem key={value} value={String(value)}>От {value} из 10</SelectItem>)}
                    </SelectContent>
                  </Select>
                  <label><input type='checkbox' checked={Boolean(hideWatched)}
                    onChange={event => setCatalogFilters({ hideWatched: event.target.checked })} />Скрыть просмотренное</label>
                  <label><input type='checkbox' checked={Boolean(includeAdult)}
                    onChange={event => setCatalogFilters({ includeAdult: event.target.checked, ...(includeAdult && {
                      genre: genre === 'Adult' ? '' : genre, genres: (catalogFilters.genres ?? []).filter(item => item !== 'Adult'),
                    }) })} />Показывать 18+</label>
                </div>
              </details>
            </div>
            <div className='workspace-quick-filters' aria-label='Личные фильтры'>
              <button type='button' className='workspace-actor-filter' aria-pressed={personal === 'watchlist'} onClick={() => setCatalogFilters({ personal: personal === 'watchlist' ? undefined : 'watchlist' })}>Хочу посмотреть</button>
              <button type='button' className='workspace-actor-filter' aria-pressed={personal === 'favorite'} onClick={() => setCatalogFilters({ personal: personal === 'favorite' ? undefined : 'favorite' })}>Любимое</button>
              {!unifiedSearch&&kind==='cartoon'&&<>
                <Select value={cartoonChannel||'all'} onValueChange={value=>setCatalogFilters({cartoonChannel:value==='all'?undefined:value})}>
                  <SelectTrigger aria-label='Телеканалы мультфильмов' className='workspace-genre-trigger cartoon-category-trigger'><SelectValue placeholder='Телеканалы' /></SelectTrigger>
                  <SelectContent className='workspace-genre-menu cinema-catalog-menu'><SelectItem value='all'>Все телеканалы</SelectItem>{Object.entries(cartoonChannelLabels).filter(([key])=>key===cartoonChannel||!catalog?.cartoonOptions||!!catalog.cartoonOptions.channels[key]).map(([key,label])=><SelectItem key={key} value={key}>{label}</SelectItem>)}</SelectContent>
                </Select>
                <Select value={cartoonStudio||'all'} onValueChange={value=>setCatalogFilters({cartoonStudio:value==='all'?undefined:value})}>
                  <SelectTrigger aria-label='Студии мультфильмов' className='workspace-genre-trigger cartoon-category-trigger'><SelectValue placeholder='Студии' /></SelectTrigger>
                  <SelectContent className='workspace-genre-menu cinema-catalog-menu'><SelectItem value='all'>Все студии</SelectItem>{Object.entries(cartoonStudioLabels).filter(([key])=>key===cartoonStudio||!catalog?.cartoonOptions||!!catalog.cartoonOptions.studios[key]).map(([key,label])=><SelectItem key={key} value={key}>{label}</SelectItem>)}</SelectContent>
                </Select>
                {(cartoonChannel||cartoonStudio)&&<button type='button' className='workspace-actor-filter' onClick={()=>setCatalogFilters({cartoonChannel:undefined,cartoonStudio:undefined})}>Сбросить подборки <X size={12}/></button>}
              </>}
              {!query && recentSearches.length > 0 && <>
              <span>Недавний поиск:</span>{recentSearches.map(term => <button key={term} type='button' className='workspace-actor-filter' onClick={() => setCatalogFilters({ query: term })}>{term}</button>)}<button type='button' className='workspace-actor-filter' onClick={() => { setRecentSearches([]); try { sessionStorage.removeItem(searchHistoryKey) } catch {} }}>Очистить</button></>}
            </div>
            </div>
            {!!activeCatalog?.correctedQuery && <p className='workspace-results-label'>Результаты по запросу «{activeCatalog.correctedQuery}» <button type='button'
              onClick={() => setCatalogFilters({ query: activeCatalog.correctedQuery })}>Исправить запрос</button></p>}
            {(beforeYear || maxRuntime) && <button type='button' className='workspace-actor-filter' onClick={() => setCatalogFilters({ beforeYear: '', maxRuntime: '' })}>
              {beforeYear ? `До ${beforeYear} года` : `До ${maxRuntime} мин`}<X size={14} aria-hidden='true' />
            </button>}
            {actor && <button className='workspace-actor-filter' onClick={() => setCatalogFilters({ actor: '' })} aria-label={`Сбросить фильтр по актёру ${actor}`}>
              <span>Актёр: {actor}</span><X size={14} />
            </button>}
            {director && <button className='workspace-actor-filter' onClick={() => setCatalogFilters({ director: '' })} aria-label={`Сбросить фильтр по режиссёру ${director}`}>
              <span>Режиссёр: {director}</span><X size={14} />
            </button>}
          </>}
          <div className='workspace-results'>
          {showingDiary ? <div className='profile-diary-body'>
            <section className='profile-diary-main' aria-labelledby='profile-diary-title'>
              <h2 id='profile-diary-title'>Дневник</h2>
              {!profileItems.length && <p className='profile-diary-empty'>{libraryFilter === 'diary' ? 'Отмечайте просмотры, ставьте оценки и пишите рецензии — записи появятся здесь.' : 'В этой подборке пока нет записей.'}</p>}
              {profileItems.map(item => <DiaryRecord key={item.id} data={item} entry={library.films[item.id]} />)}
              <CatalogPagination page={currentPage} total={total} onChange={changePage} />
            </section>
            <aside className='profile-diary-shelf'>
              <Suspense fallback={null}><ProfileCalendar titles={Object.fromEntries(saved.map(item => [item.id, item.title]))} /></Suspense>
              <section className='profile-diary-collections'>
                <button type='button' className='profile-diary-section-link' onClick={() => openLibrary('collections')}>Коллекции <span aria-hidden='true'>›</span></button>
                <div className='profile-collection-shelf profile-diary-personal-shelf'><h3>Мои</h3>{library.collections.length ? <ul className='workspace-vhs-shelf'>
                  {library.collections.map((collection, index) => <li key={collection.id}>
                    <button type='button' className='workspace-vhs' data-color={collection.color} title={collection.name} onClick={() => openLibrary('collections', collection.id)}>
                      {(() => {
                        const id = collection.coverId ?? collection.films[0]
                        const cover = library.films[id]?.details ?? profileCatalog.find(item => item.id === id)
                        const image = cover && posterUrl(new Film(cover))
                        return image ? <img src={image} alt='' loading='lazy' /> : null
                      })()}
                      <span className='workspace-vhs-format' aria-hidden='true'>VHS</span>
                      <strong>{collection.name}</strong>
                      <span className='workspace-vhs-index' aria-hidden='true'>{String(index + 1).padStart(2, '0')}</span>
                    </button>
                  </li>)}
                </ul> : <p>Ваши личные подборки появятся на этой полке.</p>}</div>
                {profileUserId&&<Suspense fallback={null}><SharedCollections key={'diary:'+profileUserId} userId={profileUserId} shelfOnly showDetail={false} onOpen={id=>{setSharedCollectionId(id);openLibrary('collections')}} /></Suspense>}
              </section>
              {!showcaseTicket && <section>
                <button type='button' className='profile-diary-section-link' onClick={() => openProfileSection('achievements')}>Достижения <span aria-hidden='true'>›</span></button>
                <button type='button' className='profile-diary-ticket' onClick={() => openProfileSection('achievements')}>
                  <Ticket size={25} aria-hidden='true' /><span>Альбом достижений</span>
                </button>
              </section>}
            </aside>
          </div> : <>
          {showingCollections && <section className='workspace-collection-library' aria-labelledby='collection-library-title'>
            <h2 id='collection-library-title'>Коллекции</h2>
            <div className='profile-collection-shelves'>
            <section className='profile-collection-shelf' aria-label='Мои коллекции'>
              <h3>Мои коллекции</h3>
              <ul className='workspace-vhs-shelf'>
              {library.collections.map((collection, index) => {
                const coverIds = collection.coverId === undefined ? collection.films : [collection.coverId, ...collection.films]
                const cover = coverIds.map(id => library.films[id]?.details ?? profileCatalog.find(item => item.id === id)).find(details => details && posterUrl(new Film(details)))
                const artwork = cover && posterUrl(new Film(cover))
                const count = `${collection.films.length} ${pluralWorks(collection.films.length)}`
                return <li key={collection.id}>
                  <button type='button' className='workspace-vhs' data-color={collection.color} aria-label={`Открыть коллекцию «${collection.name}», ${count}`}
                    aria-pressed={selectedCollection?.id === collection.id}
                    onClick={() => { setSharedCollectionId('');setCollectionId(collection.id); setAddingToTape(undefined) }}>
                    {!!artwork && <img src={artwork} alt='' loading='lazy' />}
                    <span className='workspace-vhs-format' aria-hidden='true'>VHS</span>
                    <strong>{collection.name}</strong>
                    <span className='workspace-vhs-index' aria-hidden='true'>{String(index + 1).padStart(2, '0')}</span>
                  </button>
                </li>
              })}
                <li><button className='workspace-vhs workspace-vhs-new' type='button' aria-expanded={creatingTape}
                  onClick={() => setCreatingTape(value => !value)}><Plus aria-hidden='true' />Новая коллекция</button></li>
              </ul>
              {creatingTape && <form className='workspace-collection-create' onSubmit={async event => {
                event.preventDefault()
                if(creatingCollectionBusy)return
                if(library.collections.some(c=>c.name.toLocaleLowerCase()===collectionName.trim().toLocaleLowerCase())){setCollectionAccessError('Коллекция с таким названием уже есть');return}
                const id = library.createCollection(collectionName)
                if (!id) return
                if (tapeColor) library.editCollection(id, { name: collectionName.trim(), color: tapeColor })
                setCreatingCollectionBusy(true);setCollectionAccessError('')
                try{if(profileUserId&&collectionAccess.mode!=='private')await saveCollectionAccess(profileUserId,id,collectionAccess)}catch{setCollectionAccessError('Коллекция создана приватной: не удалось сохранить доступ. Измените его в настройках.')}
                finally{setCreatingCollectionBusy(false);setCollectionName('');setTapeColor(undefined);setCollectionAccess(privateAccess);setCreatingTape(false);setCollectionId(id)}
              }}>
                <input aria-label='Название коллекции' placeholder='Название коллекции' maxLength={60} value={collectionName} onChange={event => setCollectionName(event.target.value)} />
                <select aria-label='Цвет корешка' value={tapeColor ?? ''} onChange={event => setTapeColor(collectionColors.find(color => color === event.target.value))}>
                  <option value=''>Цвет по умолчанию</option>
                  {collectionColors.map(color => <option key={color} value={color}>{{ amber: 'Янтарный', plum: 'Сливовый', teal: 'Бирюзовый', ink: 'Графитовый' }[color]}</option>)}
                </select>
                {profileUserId&&<CollectionAccessFields owner={profileUserId} value={collectionAccess} onChange={setCollectionAccess} disabled={creatingCollectionBusy}/>}
                <button type='submit' disabled={!collectionName.trim()||creatingCollectionBusy||(collectionAccess.mode==='selected'&&!collectionAccess.allowed_accounts.length)}>Создать</button>
              </form>}
              {collectionAccessError&&<p role='status'>{collectionAccessError}</p>}
            </section>
            {profileUserId && <Suspense fallback={null}><SharedCollections key={profileUserId} userId={profileUserId}
              showDetail={!selectedCollection} initialId={sharedCollectionId} onOpen={id => {setSharedCollectionId(id);setCollectionId('')}} /></Suspense>}
            {selectedCollection && <section className='profile-collection-cover' aria-label={selectedCollection.name}>
              <div className='profile-collection-cover-heading'><h3>{selectedCollection.name}</h3>
                <button type='button' className='workspace-back' onClick={() => setCollectionId('')}><ArrowLeft size={15} />К коллекциям</button>
              </div>
              {profileUserId && <Suspense fallback={null}><PersonalCollection key={selectedCollection.id} owner={profileUserId}
                showSearch={addingToTape === selectedCollection.id} collection={selectedCollection}
                onDeleted={() => setCollectionId('')} /></Suspense>}
              <div className='workspace-film-grid profile-collection-grid'>
                <button className='profile-collection-add' type='button' aria-expanded={addingToTape === selectedCollection.id}
                  onClick={() => setAddingToTape(value => value === selectedCollection.id ? undefined : selectedCollection.id)}>
                  <Plus aria-hidden='true' />Добавить фильм</button>
                {results.map(item => <PosterTile key={item.id} data={item}
                  onRemove={() => library.setCollectionFilm(selectedCollection.id, item.id, false)} />)}
              </div>
              <CatalogPagination page={currentPage} total={total} onChange={changePage} />
            </section>}
            </div>
          </section>}
          {!showingCollections && (profile && profileSection === 'achievements' ? <Achievements /> : profile && profileSection === 'progress' ? <ViewingProgress /> :
            profile && profileSection === 'taste' ? <ProfileTaste /> : <>
          <div className='workspace-results-label' role='status'>{busy ? catalog ? 'Обновляем…' : 'Загрузка…' : !failed && `${total.toLocaleString('ru')} ${profile ? 'в библиотеке' : pluralWorks(total)}`}</div>
          {busy && !results.length && !profile && <div className='workspace-film-grid' aria-hidden='true'>
            {Array.from({ length: 16 }, (_, index) => <div key={index} className='workspace-poster-skeleton'><span /><i /></div>)}
          </div>}
          {failed && <div className='workspace-empty'><p>Не удалось загрузить подборку.</p><button onClick={() => setRetry(value => value + 1)}>Попробовать ещё раз</button></div>}
          {!results.length && !failed && !busy && <div className='workspace-empty'><FilmIcon size={28} /><h2>{profile ? 'Здесь начинается ваша история' : 'Ничего не нашлось'}</h2><p>{profile ? 'Сохраняйте фильмы, сериалы и аниме из их карточек — они появятся здесь.' : personal ? 'В этой подборке нет произведений с выбранными фильтрами.' : 'Попробуйте другое название или измените фильтры.'}</p>{profile && <button onClick={() => navigate('catalog')}>Выбрать в каталоге</button>}</div>}
          {!failed && <>
            {results.length > 0 && (showCatalog && compactCatalog && results.length > CATALOG_PAGE_SIZE * 2
              ? <WindowedCatalog key={filterKey} items={results} pinnedId={filmPageId ?? previousFilmPage.current}
                  renderTile={(item, index) => <PosterTile key={item.id} data={item} catalogIndex={index} />} />
              : <div className='workspace-film-grid'>
                  {results.map((item, index) => <PosterTile key={item.id} data={item}
                    catalogIndex={profile ? undefined : index} showReview={profile && libraryFilter === 'reviews'} />)}
                </div>)}
            {showCatalog && compactCatalog ? <div className='workspace-catalog-mobile-pages'>
              {currentPage * CATALOG_PAGE_SIZE < total && <button type='button' disabled={busy} onClick={appendPage}>
                {busy ? 'Загружаем…' : `Показать ещё ${Math.min(CATALOG_PAGE_SIZE, total - currentPage * CATALOG_PAGE_SIZE)}`}
              </button>}
              {results.length > 0 && <button type='button' onClick={() => contentRef.current?.scrollTo({ top: 0 })}>Наверх</button>}
            </div> : <CatalogPagination page={currentPage} total={total} onChange={changePage} prefetchNext={showCatalog ? prefetchNext : undefined} />}
          </>}
          </>)}
          </>}
          {library.error && <p role='alert' className='workspace-error'>{library.error}</p>}
          </div>
        </>}
      </div>
    </main>}
  </>
}

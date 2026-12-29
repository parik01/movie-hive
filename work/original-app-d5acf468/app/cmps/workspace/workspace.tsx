import { CatalogBrand } from './catalog-brand'
import { cartoonGenreLabels, cartoonChannelLabels, cartoonStudioLabels } from '../views/film/view/cartoon-filters'
import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ChevronDown, Film as FilmIcon, Search, SlidersHorizontal, Sparkles, X } from 'lucide-react'
import { useAccount } from '@/store/account-state'
import { useLibrary } from '@/store/library'
import { destinations, useWorkspace } from '@/store/workspace'
import { Film } from '@/vf/utils/films'
import { catalogThemes, isTheme } from '../views/film/view/catalog-themes'
import { CATALOG_PAGE_SIZE, loadCatalogPage, type CatalogFilters, type CatalogPage, type CatalogSummary } from '../views/film/view/local-catalog'
import { usePersonName } from '@/utils/person-name'
import { genreNames, posterUrl } from '@/utils/film-presentation'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select'
import { reduceMotionEnabled } from '@/utils/settings'
import { loadAccountProfile, loadFriends, loadProfile, loadTogether, SectionNavigation } from './section-navigation'
import { SlidingSelection } from './sliding-selection'
import { WorkspaceSettings } from './workspace-settings'
import { WindowedCatalog } from './windowed-catalog'
import { CATALOG_CACHE_TTL, CATALOG_CACHE_LIMIT, canWarmCategories, canWarmConnection, categoryWarmTargets, catalogPosterAttributes } from './catalog-prefetch'
import { CatalogPagination, pluralWorks, PosterTile } from './poster-tile'
import './workspace.css'

const DrapeBackground = lazy(() => import('./drape-background'))
const Friends = lazy(() => loadFriends().then(module => ({ default: module.Friends })))
const Together = lazy(() => loadTogether().then(module => ({ default: module.Together })))
const ProfilePage = lazy(() => loadProfile().then(module => ({ default: module.ProfilePage })))
const PersonHeader = lazy(() => import('./person-header').then(module => ({ default: module.PersonHeader })))
const CatalogShowcase = lazy(() => import('./catalog-showcase').then(module => ({ default: module.CatalogShowcase })))
const TonightPicker = lazy(() => import('./tonight-picker').then(module => ({ default: module.TonightPicker })))
const AccountSignIn = lazy(() => loadAccountProfile().then(module => ({ default: module.AccountSignIn })))
const HiveSearch = lazy(() => import('./hive-search').then(module => ({ default: module.HiveSearch })))
const RandomFilm = lazy(() => import('./random-film').then(module => ({ default: module.RandomFilm })))


function SectionLoading() {
  return <p className='workspace-section-loading' role='status'>Открываем раздел…</p>
}


function catalogCacheKey(filters: CatalogFilters, excluded: string, personal = '') {
  return JSON.stringify([filters.query, filters.kind, filters.genre, filters.actor, filters.director, filters.pageNumber,
    filters.sort || 'default', filters.decade || '', filters.minRating || '', !!filters.hideWatched, excluded,
    filters.genres?.join('|') ?? '', !!filters.includeAdult, filters.beforeYear || '', filters.maxRuntime || '', filters.seed || '', filters.personal || '', personal,filters.cartoonChannel||'',filters.cartoonStudio||'',!!filters.cartoonChildhood,filters.theme||''])
}

const searchIdeas = ['Кристофер Нолан', 'Гарри Поттер', 'Киану Ривз']
const noFilters: Partial<CatalogFilters> = { query: '', genre: '', genres: [], actor: '', director: '', decade: '', minRating: '', hideWatched: false, beforeYear: '', maxRuntime: '', personal: undefined, cartoonChannel: undefined, cartoonStudio: undefined, sort: 'default', seed: '' }

export function Workspace() {
  const [reduceMotion] = useState(reduceMotionEnabled)
  const { page, filmPageId, menuOpen, setMenuOpen, catalogFilters, setCatalogFilters, randomOpen, setRandomOpen, searchOpen, setSearchOpen, selectedFilm } = useWorkspace()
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
  const pageNeedsSignIn = (page === 'profile' || page === 'friends') && (!accountReady || !userId)
  const [catalog, setCatalog] = useState<CatalogPage>()
  const [catalogResultKey, setCatalogResultKey] = useState('')
  const [compactCatalog, setCompactCatalog] = useState(() => matchMedia('(max-width: 660px)').matches)
  const [pageStack, setPageStack] = useState<{ key: string; through: number; items: CatalogSummary[] }>()
  const pagePrefetch = useRef('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(false)
  const [retry, setRetry] = useState(0)
  const { query, kind, genre, actor, director, pageNumber, sort, decade, minRating, hideWatched, includeAdult, beforeYear, maxRuntime } = catalogFilters
  const { cartoonChannel, cartoonStudio }=catalogFilters
  const extraFilters = [decade, minRating, hideWatched, includeAdult].filter(Boolean).length
  const personName = usePersonName()
  const [tonight, setTonight] = useState(false)
  const [phoneFilters, setPhoneFilters] = useState(false)
  const contentRef = useRef<HTMLDivElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const catalogCache = useRef(new Map<string, { result: CatalogPage; expiresAt: number }>())
  const categoryWarm = useRef<{ key: string; controller: AbortController; promise: Promise<void> } | undefined>(undefined)
  const excludedKey = useMemo(() => hideWatched ? Object.keys(library.films).filter(id => library.films[id].watched).join(',') : '', [hideWatched, library.films])
  const personal = catalogFilters.personal
  const personSearch = !!(actor.trim() || director.trim())
  const unifiedSearch = personSearch || (!!query.trim() && !personal)
  const theme = catalogFilters.theme && isTheme(catalogFilters.theme) ? catalogThemes[catalogFilters.theme] : undefined
  const personalKey = useMemo(() => theme ? theme.ids.join(',') : personal ? Object.keys(library.films).filter(id => library.films[id]?.[personal] && (!hideWatched || !library.films[id].watched)).map(Number).sort((a,b)=>a-b).join(',') : '', [theme, personal, hideWatched, library.films])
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
  const genres = useMemo(() => kind==='cartoon' ? [...new Set([...(catalog?.cartoonOptions ? catalog.genres : Object.keys(cartoonGenreLabels)),...selectedGenres])] : [...new Set([...(catalog?.genres ?? []).filter(item => item !== 'Anime' && !Object.hasOwn(cartoonGenreLabels,item) && (includeAdult || item !== 'Adult')), ...selectedGenres])]
    .sort((a, b) => (genreNames[a] || a).localeCompare(genreNames[b] || b, 'ru')), [kind,catalog, selectedGenres, includeAdult])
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
    if (!showCatalog) return []
    const previousPages = compactCatalog && pageStack?.key === filterKey && pageStack.through === pageNumber ? pageStack.items : []
    const seenTiles = new Set(previousPages.map(item => item.id))
    return [...previousPages, ...(activeCatalog?.items ?? []).filter(item => !seenTiles.has(item.id))]
  }, [showCatalog, compactCatalog, pageStack, filterKey, pageNumber, activeCatalog])
  const total = activeCatalog?.total ?? catalog?.total ?? 0
  const busy = !activeCatalog && (loading || !error)
  const failed = !activeCatalog && error
  const currentPage = activeCatalog?.page ?? pageNumber
  const showcaseVisible = showCatalog && pageNumber === 1 && !unifiedSearch && !personal && !theme && !phoneFilterCount && !beforeYear && !maxRuntime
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
  const changePage = (number: number) => {
    if (busy || number === currentPage) return
    setPageStack(undefined)
    setCatalogFilters({ pageNumber: number })
    contentRef.current?.scrollTo({ top: 0 })
  }

  return <>
    {menuOpen && page === 'hive' && (
      <div className='workspace-menu' id='workspace-menu' ref={menuRef} data-voroforce-input-ignore>
        <SectionNavigation compact />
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
        <SectionNavigation />
        <WorkspaceSettings />
      </header>
      <div className={pageNeedsSignIn ? 'workspace-profile-auth' : profileUserId ? 'workspace-content workspace-profile-layout' : 'workspace-content'}>
        {pageNeedsSignIn ? (accountReady ? <Suspense fallback={<SectionLoading />}><AccountSignIn /></Suspense> : <p role='status'>Проверяем вход…</p>)
          : page === 'together' ? <Suspense fallback={<SectionLoading />}><Together /></Suspense>
          : page === 'friends' && userId ? <Suspense fallback={<SectionLoading />}><Friends key={userId} /></Suspense>
          : profileUserId ? <Suspense fallback={<SectionLoading />}><ProfilePage key={profileUserId} userId={profileUserId} onScrollTop={() => contentRef.current?.scrollTo({ top: 0 })} /></Suspense> : <>
            <div className='workspace-title-row'><div><span className='workspace-eyebrow catalog-eyebrow'>КИНОТЕКА</span><h1>Каталог</h1></div>
              <button type='button' className='catalog-tonight-trigger' onClick={() => setTonight(true)}><Sparkles size={16} aria-hidden='true' />Подобрать на вечер</button></div>
            {tonight && <Suspense fallback={null}><TonightPicker onClose={() => setTonight(false)} /></Suspense>}
            <div className='catalog-control-panel' data-phone-filters={phoneFilters || undefined}><div className='workspace-catalog-tools'>{!unifiedSearch && <SlidingSelection className='workspace-kind-tabs' role='group' aria-label='Тип произведения'>{[['movie', 'Фильмы'], ['tv', 'Сериалы'], ['cartoon', 'Мультфильмы'], ['anime', 'Аниме']].map(([id, label]) => <button key={id} aria-pressed={!query.trim() && !theme && kind === id}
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
              onClick={() => setCatalogFilters({ query: activeCatalog.correctedQuery })}>Подставить в поиск</button></p>}
            {(beforeYear || maxRuntime) && <button type='button' className='workspace-actor-filter' onClick={() => setCatalogFilters({ beforeYear: '', maxRuntime: '' })}>
              {beforeYear ? `До ${beforeYear} года` : `До ${maxRuntime} мин`}<X size={14} aria-hidden='true' />
            </button>}
            {theme && <section className='catalog-theme-header' aria-label='Подборка'><p>Подборка</p><h2>{theme.title}</h2><p>{theme.description}</p>
              <button type='button' className='workspace-actor-filter' onClick={() => setCatalogFilters({ theme: undefined })}>Вернуться в каталог<X size={14} aria-hidden='true' /></button></section>}
            {(actor || director) && <Suspense fallback={null}><PersonHeader key={actor || director} actor={actor} director={director} items={activeCatalog?.items} total={activeCatalog?.total} /></Suspense>}
            {actor && <button className='workspace-actor-filter' onClick={() => setCatalogFilters({ actor: '' })} aria-label={`Сбросить фильтр по актёру ${personName(actor)}`}>
              <span>Актёр: {personName(actor)}</span><X size={14} />
            </button>}
            {director && <button className='workspace-actor-filter' onClick={() => setCatalogFilters({ director: '' })} aria-label={`Сбросить фильтр по режиссёру ${personName(director)}`}>
              <span>Режиссёр: {personName(director)}</span><X size={14} />
            </button>}
          {showcaseVisible && <Suspense fallback={<div className='catalog-hero' aria-hidden='true' />}><CatalogShowcase kind={kind} /></Suspense>}
          <div className='workspace-results'>
          <div className='workspace-results-label' role='status'>{busy ? catalog ? 'Обновляем…' : 'Загрузка…' : !failed && `${total.toLocaleString('ru')} ${pluralWorks(total)}`}</div>
          {busy && !results.length && <div className='workspace-film-grid' aria-hidden='true'>
            {Array.from({ length: 16 }, (_, index) => <div key={index} className='workspace-poster-skeleton'><span /><i /></div>)}
          </div>}
          {failed && <div className='workspace-empty'><p>Не удалось загрузить подборку.</p><button onClick={() => setRetry(value => value + 1)}>Попробовать ещё раз</button></div>}
          {!results.length && !failed && !busy && <div className='workspace-empty'><FilmIcon size={28} aria-hidden='true' /><h2>Ничего не нашлось</h2>
            <p>{personal ? 'В этой подборке нет произведений с выбранными фильтрами.' : query.trim() ? `По запросу «${query.trim().slice(0, 60)}» ничего нет. Можно искать по названию, актёру или режиссёру.` : 'Таких произведений в каталоге нет. Попробуйте убрать часть фильтров.'}</p>
            {query.trim() && <div className='workspace-empty-ideas'><span>Например:</span>{searchIdeas.map(idea => <button type='button' key={idea} onClick={() => setCatalogFilters({ query: idea })}>{idea}</button>)}</div>}
            <button type='button' onClick={() => setCatalogFilters(noFilters)}>Сбросить поиск и фильтры</button></div>}
          {!failed && <>
            {results.length > 0 && (showCatalog && compactCatalog && results.length > CATALOG_PAGE_SIZE * 2
              ? <WindowedCatalog key={filterKey} items={results} pinnedId={filmPageId ?? previousFilmPage.current}
                  renderTile={(item, index) => <PosterTile key={item.id} data={item} catalogIndex={index} showKind={unifiedSearch || !!theme} />} />
              : <div className='workspace-film-grid'>
                  {results.map((item, index) => <PosterTile key={item.id} data={item}
                    catalogIndex={index} showKind={unifiedSearch || !!theme} />)}
                </div>)}
            {showCatalog && compactCatalog ? <div className='workspace-catalog-mobile-pages'>
              {currentPage * CATALOG_PAGE_SIZE < total && <button type='button' disabled={busy} onClick={appendPage}>
                {busy ? 'Загружаем…' : `Показать ещё ${Math.min(CATALOG_PAGE_SIZE, total - currentPage * CATALOG_PAGE_SIZE)}`}
              </button>}
              {results.length > 0 && <button type='button' onClick={() => contentRef.current?.scrollTo({ top: 0 })}>Наверх</button>}
            </div> : <CatalogPagination page={currentPage} total={total} onChange={changePage} prefetchNext={showCatalog ? prefetchNext : undefined} />}
          </>}
          {library.error && <p role='alert' className='workspace-error'>{library.error}</p>}
          </div>
        </>}
      </div>
    </main>}
  </>
}

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, ArrowUpRight, Bookmark, CheckCheck, Film as FilmIcon, Heart, Search, Star, Users, X } from 'lucide-react'
import { useShallowState } from '@/store'
import { useLibrary } from '@/store/library'
import { destinations, pageFromHash, useWorkspace } from '@/store/workspace'
import { Film } from '@/vf/utils/films'
import { CATALOG_PAGE_SIZE, loadCatalogPage, lookupCatalog, type CatalogPage, type CatalogSummary } from '../views/film/view/local-catalog'
import { genreNames, kindNames, posterUrl } from '@/utils/film-presentation'
import { savedFilms } from '@/utils/workspace-films'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select'
import DrapeBackground from './drape-background'
import { Together } from './together'
import { RandomFilm } from './random-film'
import { Achievements, ViewingProgress } from './profile-milestones'
import { SlidingSelection } from './sliding-selection'
import { WatchlistGallery } from './watchlist-gallery'
import './workspace.css'

function SlidingNavigation({ compact = false }: { compact?: boolean }) {
  const { page, navigate } = useWorkspace()
  return <nav aria-label='Разделы сайта' className='workspace-tab-scroll'>
    <SlidingSelection className='workspace-tabs'>
      {destinations.map(item => <a key={item.id} href={`#${item.id}`}
        aria-current={page === item.id ? 'page' : undefined}
        onClick={event => { event.preventDefault(); navigate(item.id) }}>
        {item.label}{item.soon && !compact && <small>Скоро</small>}
      </a>)}
    </SlidingSelection>
  </nav>
}

type LibraryFilter = 'all' | 'watchlist' | 'watched' | 'favorite' | 'rated' | 'reviews' | 'collections'
const libraryFilters: { id: LibraryFilter; label: string }[] = [
  { id: 'all', label: 'Вся библиотека' }, { id: 'watchlist', label: 'Хочу посмотреть' },
  { id: 'watched', label: 'Просмотрено' }, { id: 'favorite', label: 'Любимое' },
  { id: 'rated', label: 'Оценки' }, { id: 'reviews', label: 'Мнения' }, { id: 'collections', label: 'Коллекции' },
]
const pluralWorks = (count: number) => ({ one: 'произведение', few: 'произведения', many: 'произведений', other: 'произведения', zero: 'произведений', two: 'произведения' })[new Intl.PluralRules('ru').select(count)]

function PosterTile({ data, showReview = false }: { data: CatalogSummary; showReview?: boolean }) {
  const openFilm = useWorkspace(state => state.openFilm)
  const entry = useLibrary(state => state.films[data.id])
  const [broken, setBroken] = useState(false)
  const film = useMemo(() => new Film(data), [data])
  return <article className='workspace-film-tile'>
    <button onClick={() => openFilm(film)} aria-label={`Открыть: ${film.title}`}>
      <div className='workspace-tile-poster'>
        {!broken && posterUrl(film) ? <img loading='lazy' decoding='async' src={posterUrl(film)} alt='' onError={() => setBroken(true)} /> : <FilmIcon size={28} />}
        {!!entry?.rating && <span className='workspace-personal-rating'><Star size={10} fill='currentColor' />{entry.rating.toLocaleString('ru')}</span>}
        {(entry?.favorite || entry?.watched || entry?.watchlist) && <span className='workspace-tile-flags'>
          {entry.favorite && <Heart size={12} fill='currentColor' />}{entry.watched && <CheckCheck size={14} />}{entry.watchlist && <Bookmark size={12} />}
        </span>}
      </div>
      <h3>{film.title}</h3>
      <p>{film.year || '—'} <span>·</span> {kindNames[film.kind]}{Number.isFinite(film.rating) && <><span>·</span><Star size={10} />{(film.rating / 10).toLocaleString('ru', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}</>}</p>
    </button>
    {showReview && entry?.review && <p className='workspace-review-excerpt'>{entry.review}</p>}
  </article>
}

function CatalogPagination({ page, total, onChange }: { page: number; total: number; onChange: (page: number) => void }) {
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
    <button disabled={page >= last} onClick={() => onChange(page + 1)}>Далее</button>
  </nav>
}

export function Workspace() {
  const { page, menuOpen, setMenuOpen, navigate, catalogFilters, setCatalogFilters } = useWorkspace()
  const { engine, mediaReady } = useShallowState(state => ({ engine: state.voroforce, mediaReady: state.voroforceMediaPreloaded }))
  const library = useLibrary()
  const [catalog, setCatalog] = useState<CatalogPage>()
  const [profileCatalog, setProfileCatalog] = useState<CatalogSummary[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(false)
  const [retry, setRetry] = useState(0)
  const [profilePage, setProfilePage] = useState(1)
  const [randomOpen, setRandomOpen] = useState(false)
  const [profileSection, setProfileSection] = useState<'library' | 'achievements' | 'progress'>('library')
  const { query, kind, genre, actor, pageNumber } = catalogFilters
  const [libraryFilter, setLibraryFilter] = useState<LibraryFilter>('all')
  const [collectionId, setCollectionId] = useState('')
  const contentRef = useRef<HTMLDivElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)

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
    if (page !== 'catalog') return
    const request = new AbortController()
    setLoading(true)
    setError(false)
    const timeout = window.setTimeout(() => {
      loadCatalogPage(catalogFilters, request.signal)
        .then(result => { if (!request.signal.aborted) setCatalog(result) })
        .catch(() => { if (!request.signal.aborted) setError(true) })
        .finally(() => { if (!request.signal.aborted) setLoading(false) })
    }, query ? 160 : 0)
    return () => { window.clearTimeout(timeout); request.abort() }
  }, [page, catalogFilters, query, retry])
  useEffect(() => {
    const onHashChange = () => useWorkspace.getState().navigate(pageFromHash(location.hash))
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [])
  useLayoutEffect(() => {
    document.documentElement.dataset.workspacePage = page
    const field = document.getElementById('voroforce')
    if (field) field.inert = page !== 'hive'
    if (contentRef.current) contentRef.current.scrollTop = 0
  }, [page])
  useEffect(() => {
    if (!engine || !mediaReady || page === 'hive') return
    const wasRunning = engine.ticker.running
    engine.ticker.freeze()
    const keepPaused = () => { requestAnimationFrame(() => { if (useWorkspace.getState().page !== 'hive') engine.ticker.freeze() }) }
    document.addEventListener('visibilitychange', keepPaused)
    return () => { document.removeEventListener('visibilitychange', keepPaused); if (wasRunning) engine.ticker.unfreeze() }
  }, [engine, mediaReady, page])
  useEffect(() => { setProfilePage(1) }, [libraryFilter, collectionId])

  const genres = useMemo(() => [...new Set([...(catalog?.genres ?? []), ...(genre ? [genre] : [])])]
    .sort((a, b) => (genreNames[a] || a).localeCompare(genreNames[b] || b, 'ru')), [catalog, genre])
  const saved = useMemo(() => savedFilms(profileCatalog, library.films, library.collections), [profileCatalog, library.films, library.collections])
  const profileFilms = saved.filter(item => {
    const entry = library.films[item.id]
    if (libraryFilter === 'collections') return library.collections.some(collection => (!collectionId || collection.id === collectionId) && collection.films.includes(item.id))
    if (libraryFilter === 'rated') return !!entry?.rating
    if (libraryFilter === 'reviews') return !!entry?.review
    return libraryFilter === 'all' || !!entry?.[libraryFilter]
  })
  const profile = page === 'profile'
  const gallery = profile && (libraryFilter === 'watched' || libraryFilter === 'favorite')
  const effectiveProfilePage = Math.min(profilePage, Math.max(1, Math.ceil(profileFilms.length / CATALOG_PAGE_SIZE)))
  const profileStart = (effectiveProfilePage - 1) * CATALOG_PAGE_SIZE
  const profileItems = profileFilms.slice(profileStart, profileStart + CATALOG_PAGE_SIZE)
  const watchlistGallery = profile && libraryFilter === 'watchlist' && effectiveProfilePage === 1 ? profileItems.slice(0, 5) : []
  const profileIds = profileItems.filter(item => !library.films[item.id]?.details).map(item => item.id).join(',')
  useEffect(() => {
    if (!profile || !profileIds) return
    const request = new AbortController()
    lookupCatalog(profileIds, request.signal)
      .then(result => { if (!request.signal.aborted) setProfileCatalog(result) })
      .catch(() => {})
    return () => request.abort()
  }, [profile, profileIds])
  const results = profile ? profileItems : catalog?.items ?? []
  const total = profile ? profileFilms.length : catalog?.total ?? 0
  const busy = !profile && loading
  const failed = !profile && error
  const currentPage = profile ? effectiveProfilePage : catalog?.page ?? pageNumber
  const changePage = (number: number) => {
    if (busy || number === currentPage) return
    if (profile) setProfilePage(number)
    else setCatalogFilters({ pageNumber: number })
    contentRef.current?.scrollTo({ top: 0 })
  }

  return <>
    {menuOpen && page === 'hive' && (
      <div className='workspace-menu' id='workspace-menu' ref={menuRef} data-voroforce-input-ignore>
        <SlidingNavigation compact />
        <button className='workspace-random-trigger' onClick={() => { setMenuOpen(false); setRandomOpen(true) }}>Случайный фильм</button>
      </div>
    )}
    {randomOpen && page === 'hive' && <RandomFilm onClose={() => setRandomOpen(false)} />}
    {page !== 'hive' && <main className={page === 'together' ? 'workspace-page workspace-together' : 'workspace-page'} data-page={page} ref={contentRef}
      onScroll={event => {
        const main = event.currentTarget
        main.toggleAttribute('data-scrolled', main.scrollTop > 0)
      }} aria-label={destinations.find(item => item.id === page)?.label}>
      <DrapeBackground className='workspace-drape' wind={0.55} interactionRef={contentRef}>{null}</DrapeBackground>
      <header className='workspace-header'>
        <a href='#hive' className='workspace-brand' onClick={event => { event.preventDefault(); navigate('hive') }}>Что смотреть<br /><strong>будем?</strong></a>
        <SlidingNavigation />
      </header>
      <div className={profile ? 'workspace-content workspace-profile-layout' : 'workspace-content'}>
        {page === 'together' ? <Together /> : page === 'friends' ? <section className='workspace-coming'>
          <div className='workspace-coming-symbol'><Users size={34} /></div>
          <span className='workspace-eyebrow'>СКОРО</span>
          <h1>Кино становится поводом для разговора.</h1>
          <p>Здесь будут друзья, их просмотренные фильмы, оценки и мнения. Можно будет заглянуть в профиль друг друга и найти общее.</p>
          <button className='workspace-primary' onClick={() => navigate('catalog')}>Пока заглянуть в каталог <ArrowUpRight size={16} /></button>
          <button className='workspace-back' onClick={() => navigate('hive')}><ArrowLeft size={14} />Вернуться к улью</button>
        </section> : <>
          {profile ? <>
            <aside className='workspace-profile-sidebar' aria-labelledby='workspace-profile-title'>
              <div className='workspace-profile-avatar' aria-hidden='true'>Я</div>
              <h1 id='workspace-profile-title'>Мой профиль</h1>
              <SlidingSelection className='workspace-library-filters' role='group' aria-label='Разделы профиля'>
                {libraryFilters.map(item => <button key={item.id} aria-pressed={profileSection === 'library' && libraryFilter === item.id} onClick={() => {
                  setProfileSection('library'); setLibraryFilter(item.id); setCollectionId('')
                }}>{item.label}</button>)}
                <button className='workspace-profile-extra' aria-pressed={profileSection === 'achievements'} onClick={() => setProfileSection('achievements')}>Достижения</button>
                <button className='workspace-profile-extra' aria-pressed={profileSection === 'progress'} onClick={() => setProfileSection('progress')}>Прогресс</button>
              </SlidingSelection>
            </aside>
            <div className='workspace-stats'>{[
              ['Просмотрено', Object.values(library.films).filter(item => item.watched).length],
              ['Оценок', Object.values(library.films).filter(item => item.rating).length],
              ['Любимых', Object.values(library.films).filter(item => item.favorite).length],
              ['Коллекций', library.collections.length],
            ].map(([label, count]) => <div key={label}><strong>{count}</strong><span>{label}</span></div>)}</div>
            {profileSection === 'library' && libraryFilter === 'collections' && <SlidingSelection className='workspace-collection-filter' role='group' aria-label='Коллекции'>
              {library.collections.length ? library.collections.map(collection => <button key={collection.id} aria-pressed={collectionId === collection.id} onClick={() => setCollectionId(current => current === collection.id ? '' : collection.id)}>{collection.name}<span>{collection.films.length}</span></button>) : <p>Создайте первую коллекцию из карточки фильма.</p>}
            </SlidingSelection>}
          </> : <>
            <div className='workspace-title-row'><div><span className='workspace-eyebrow'>ИСТОРИИ НА ЛЮБОЙ ВЕЧЕР</span><h1>Каталог</h1></div>{catalog && <span className='workspace-catalog-count'>{catalog.allTotal.toLocaleString('ru')} в подборке</span>}</div>
            <div className='workspace-catalog-tools'><SlidingSelection className='workspace-kind-tabs' role='group' aria-label='Тип произведения'>{[['all', 'Всё'], ['movie', 'Фильмы'], ['tv', 'Сериалы'], ['anime', 'Аниме']].map(([id, label]) => <button key={id} aria-pressed={kind === id} onClick={() => setCatalogFilters({ kind: id })}>{label}</button>)}</SlidingSelection>
              <label className='workspace-search'><Search size={16} /><input aria-label='Поиск по названию или актёру' placeholder='Фильм, сериал или актёр' value={query} onChange={event => setCatalogFilters({ query: event.target.value })} />{query && <button onClick={() => setCatalogFilters({ query: '' })} aria-label='Очистить поиск'><X size={14} /></button>}</label>
              <Select value={genre || '__all'} onValueChange={value => setCatalogFilters({ genre: value === '__all' ? '' : value })}>
                <SelectTrigger aria-label='Жанр' className='workspace-genre-trigger'><SelectValue /></SelectTrigger>
                <SelectContent className='workspace-genre-menu' sideOffset={6} data-voroforce-input-ignore>
                  <SelectItem className='workspace-genre-option' value='__all'>Все жанры</SelectItem>
                  {genres.map(item => <SelectItem className='workspace-genre-option' key={item} value={item}>{genreNames[item] || item}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            {actor && <button className='workspace-actor-filter' onClick={() => setCatalogFilters({ actor: '' })} aria-label={`Сбросить фильтр по актёру ${actor}`}>
              <span>Актёр: {actor}</span><X size={14} />
            </button>}
          </>}
          <div className='workspace-results'>
          {profile && profileSection === 'achievements' ? <Achievements /> : profile && profileSection === 'progress' ? <ViewingProgress /> : <>
          <div className='workspace-results-label' role='status'>{busy ? catalog ? 'Обновляем…' : 'Загрузка…' : !failed && `${total.toLocaleString('ru')} ${profile ? 'в библиотеке' : pluralWorks(total)}`}</div>
          {failed && <div className='workspace-empty'><p>Не удалось загрузить подборку.</p><button onClick={() => setRetry(value => value + 1)}>Попробовать ещё раз</button></div>}
          {!results.length && !failed && !busy && <div className='workspace-empty'><FilmIcon size={28} /><h2>{profile ? 'Здесь начинается ваша история' : 'Ничего не нашлось'}</h2><p>{profile ? 'Сохраняйте фильмы, сериалы и аниме из их карточек — они появятся здесь.' : 'Попробуйте другое название или измените фильтры.'}</p>{profile && <button onClick={() => navigate('catalog')}>Выбрать в каталоге</button>}</div>}
          {!failed && <>
            {watchlistGallery.length > 0 && <WatchlistGallery items={watchlistGallery} />}
            {results.length > watchlistGallery.length && <div className={gallery ? 'workspace-film-grid workspace-poster-wall' : 'workspace-film-grid'}>
              {results.slice(watchlistGallery.length).map(item => <PosterTile key={item.id} data={item} showReview={profile && libraryFilter === 'reviews'} />)}
            </div>}
            <CatalogPagination page={currentPage} total={total} onChange={changePage} />
          </>}
          </>}
          {library.error && <p role='alert' className='workspace-error'>{library.error}</p>}
          </div>
        </>}
      </div>
    </main>}
  </>
}

import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { BellRing, Film as FilmIcon, Play, Search, Star, Ticket, X } from 'lucide-react'
import { achievementTickets, readyAchievementTickets } from '@/store/achievement-tickets'
import { selectShowcaseTicket, useLibrary, type FilmEntry } from '@/store/library'
import { useEpisodeNews } from '@/store/new-episodes'
import { useWorkspace } from '@/store/workspace'
import { kindNames, posterUrl } from '@/utils/film-presentation'
import { sitePosterUrl } from '@/utils/poster-delivery'
import { savedFilms } from '@/utils/workspace-films'
import { Film } from '@/vf/utils/films'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select'
import { resumePresentation } from '../views/film/view/episode-resume'
import { CATALOG_PAGE_SIZE, catalogEpisodeSnapshot, lookupCatalog, type CatalogSummary } from '../views/film/view/local-catalog'
import { AccountProfile } from './account-profile'
import { CatalogPagination, DiaryPoster, pluralWorks, PosterTile } from './poster-tile'
import { ProfileCollections } from './profile-collections'
import { SlidingSelection } from './sliding-selection'
import './profile-milestones.css'
import './profile-page.css'

const SharedCollections = lazy(() => import('./shared-collections').then(module => ({ default: module.SharedCollections })))
const ShowcaseSettings = lazy(() => import('./profile-showcase').then(module => ({ default: module.ShowcaseSettings })))
const Achievements = lazy(() => import('./profile-milestones').then(module => ({ default: module.Achievements })))
const ViewingProgress = lazy(() => import('./profile-milestones').then(module => ({ default: module.ViewingProgress })))
const TicketArt = lazy(() => import('./first-session-ticket').then(module => ({ default: module.TicketArt })))
const ProfileCalendar = lazy(() => import('./profile-calendar').then(module => ({ default: module.ProfileCalendar })))
const ProfileTaste = lazy(() => import('./profile-taste').then(module => ({ default: module.ProfileTaste })))
const LibraryTransfer = lazy(() => import('./library-transfer').then(module => ({ default: module.LibraryTransfer })))

type Section = 'overview' | 'library' | 'collections' | 'achievements' | 'progress' | 'taste'
type LibraryFilter = 'watched' | 'favorite' | 'rated' | 'reviews' | 'watchlist'
type Films = Record<string, FilmEntry>
const libraryFilters: { id: LibraryFilter; label: string }[] = [
  { id: 'watched', label: 'Просмотрено' }, { id: 'favorite', label: 'Любимое' }, { id: 'rated', label: 'Оценки' },
  { id: 'reviews', label: 'Рецензии' }, { id: 'watchlist', label: 'Хочу посмотреть' },
]
const DIARY_PREVIEW = 8
const openFilm = (item: CatalogSummary, resume?: boolean) => useWorkspace.getState().openFilm(new Film(item), resume)
const watchedAt = (films: Films, item: CatalogSummary) => films[item.id]?.watchedAt ?? 0
const matchesShelf = (entry: FilmEntry | undefined, filter: LibraryFilter) =>
  !!(filter === 'rated' ? entry?.rating : filter === 'reviews' ? entry?.review?.trim() : entry?.[filter])
const monthName = (time: number) => {
  const text = new Date(time).toLocaleDateString('ru', { month: 'long', year: 'numeric' }).replace(' г.', '')
  return text[0].toUpperCase() + text.slice(1)
}
function Loading() { return <p className='workspace-section-loading' role='status'>Открываем раздел…</p> }

/** Saved entries keep their own details; only older records without them are looked up. */
function useSavedFilms() {
  const films = useLibrary(state => state.films)
  const collections = useLibrary(state => state.collections)
  const [catalog, setCatalog] = useState<CatalogSummary[]>([])
  const saved = useMemo(() => savedFilms(catalog, films, collections), [catalog, films, collections])
  const missing = useMemo(() => [...new Set(saved.filter(item => !films[item.id]?.details).map(item => item.id))].join(','), [saved, films])
  useEffect(() => {
    if (!missing) return
    const request = new AbortController()
    const ids = missing.split(',')
    const pages = Array.from({ length: Math.ceil(ids.length / CATALOG_PAGE_SIZE) }, (_, index) =>
      ids.slice(index * CATALOG_PAGE_SIZE, (index + 1) * CATALOG_PAGE_SIZE).join(','))
    void (async () => {
      const result: CatalogSummary[] = []
      for (let offset = 0; offset < pages.length && !request.signal.aborted; offset += 4)
        result.push(...(await Promise.all(pages.slice(offset, offset + 4).map(page => lookupCatalog(page, request.signal)))).flat())
      if (!request.signal.aborted) setCatalog(result)
    })().catch(() => {})
    return () => request.abort()
  }, [missing])
  return saved
}

function DiaryRecord({ item, entry }: { item: CatalogSummary; entry?: FilmEntry }) {
  const film = new Film(item)
  const date = entry?.watched && entry.watchedAt ? new Date(entry.watchedAt) : undefined
  const review = entry?.review?.trim()
  return <article className='profile-diary-record' data-review={review ? true : undefined}>
    <button type='button' className='profile-poster-link' aria-label={`Открыть: ${film.title}`} onClick={() => openFilm(item)}><DiaryPoster film={film} /></button>
    <div className='profile-diary-text'>
      <h3><button type='button' onClick={() => openFilm(item)}>{film.title}</button></h3>
      <div className='profile-diary-meta'>
        {date ? <time dateTime={date.toISOString()}>{date.toLocaleDateString('ru', { day: 'numeric', month: 'long' })}</time> : entry?.watched && <span>Просмотрено</span>}
        <span>{film.year || '—'} · {kindNames[film.kind]}</span>
      </div>
      {review && <p>{review}</p>}
    </div>
    {!!entry?.rating && <span className='profile-diary-rating' aria-label={`Моя оценка: ${entry.rating.toLocaleString('ru')} из 5`}><Star size={15} fill='currentColor' aria-hidden='true' />{entry.rating.toLocaleString('ru')}</span>}
  </article>
}

function Diary({ items, films }: { items: CatalogSummary[]; films: Films }) {
  const months = useMemo(() => {
    const groups = new Map<string, CatalogSummary[]>()
    for (const item of items) {
      const time = films[item.id]?.watched ? watchedAt(films, item) : 0
      const key = time ? monthName(time) : 'Без даты'
      groups.set(key, [...(groups.get(key) ?? []), item])
    }
    return [...groups]
  }, [items, films])
  return <>{months.map(([month, records]) => <section className='profile-diary-month' key={month} aria-label={month}>
    <h3>{month}</h3>
    {records.map(item => <DiaryRecord key={item.id} item={item} entry={films[item.id]} />)}
  </section>)}</>
}

function ContinueShelf({ saved, films }: { saved: CatalogSummary[]; films: Films }) {
  const items = useMemo(() => saved.flatMap(item => {
    const film = new Film(item)
    const episodic = film.mediaType === 'tv'
    const resume = resumePresentation(films[item.id], episodic, episodic ? catalogEpisodeSnapshot(film.tmdbId, film.imdbId, { seasonCounts: film.seasonCounts, tvmazeId: film.providerTvmazeId }) : [])
    if (!resume) return []
    const { target, pendingFrom, seconds, percent, updatedAt } = resume
    const time = seconds ? `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}` : ''
    const label = [target && `Сезон ${target.season} · Серия ${target.episode}`, pendingFrom && `Последняя отметка: С${pendingFrom.season} Э${pendingFrom.episode}`, time].filter(Boolean).join(' · ')
    return [{ item, label, percent, updatedAt }]
  }).sort((a, b) => b.updatedAt - a.updatedAt), [saved, films])
  if (!items.length) return null
  return <section className='profile-continue' aria-labelledby='profile-continue-title'>
    <h2 id='profile-continue-title'>Продолжить просмотр</h2>
    <ul>{items.map(({ item, label, percent }) => <li key={item.id}>
      <button type='button' aria-label={`Продолжить просмотр: ${item.title}`} onClick={() => openFilm(item, true)}>
        <DiaryPoster film={new Film(item)} />
        <span className='profile-continue-copy'><strong>{item.title}</strong><small>{label}</small>
          {percent !== undefined && <progress aria-label='Просмотрено' value={percent} max={100} />}</span>
        <Play size={15} aria-hidden='true' />
      </button>
      <button type='button' className='profile-continue-remove' aria-label={`Убрать «${item.title}» из продолжения просмотра`}
        title='Убрать из продолжения просмотра' onClick={() => useLibrary.getState().updateFilm(item.id, { resumeHidden: true })}><X size={13} aria-hidden='true' /></button>
    </li>)}</ul>
  </section>
}

function EpisodeNewsShelf() {
  const items = useEpisodeNews(state => state.items)
  const markSeen = useEpisodeNews(state => state.markSeen)
  useEffect(() => { if (items.length) markSeen() }, [items, markSeen])
  if (!items.length) return null
  const day = (value: string) => new Date(value + 'T12:00').toLocaleDateString('ru', { day: 'numeric', month: 'long' })
  return <section className='profile-news' aria-labelledby='profile-news-title'>
    <h2 id='profile-news-title'><BellRing size={18} aria-hidden='true' />Новые серии</h2>
    <ul>{items.map(({ id, details, title, fresh, next }) => <li key={id} data-fresh={fresh.length > 0 || undefined}>
      <button type='button' onClick={() => openFilm(details as unknown as CatalogSummary)}>
        <DiaryPoster film={new Film(details)} />
        <span><strong>{title}</strong>
          {fresh.length > 0 && <small>{fresh.length === 1 ? `Вышла ${fresh[0].season} сезон, ${fresh[0].episode} серия` : `Вышло серий: ${fresh.length}, с ${day(fresh[0].airdate)}`}</small>}
          {next && <small>{fresh.length ? 'Следующая' : `${next.season} сезон, ${next.episode} серия`} · {day(next.airdate)}</small>}
        </span>
      </button>
    </li>)}</ul>
  </section>
}

function FavoriteShelf({ saved, films, onAll }: { saved: CatalogSummary[]; films: Films; onAll: () => void }) {
  // Stable during one visit, different on the next one.
  const [seed] = useState(() => Math.floor(Math.random() * 0xffffffff))
  const favorites = useMemo(() => {
    const rank = (id: number) => {
      let value = Math.imul(id ^ seed, 0x45d9f3b)
      value = Math.imul(value ^ (value >>> 16), 0x45d9f3b)
      return (value ^ (value >>> 16)) >>> 0
    }
    return saved.filter(item => films[item.id]?.favorite).sort((a, b) => rank(a.id) - rank(b.id))
  }, [saved, films, seed])
  if (!favorites.length) return null
  return <section className='profile-favorite-shelf' aria-labelledby='profile-favorite-title'>
    <div className='profile-favorite-heading'><h2 id='profile-favorite-title'>Любимое</h2>
      <button type='button' className='profile-text-link' onClick={onAll}>Все ({favorites.length}) →</button></div>
    <ul>{favorites.slice(0, 12).map(item => <li key={item.id}><button type='button' title={item.title} aria-label={`Открыть: ${item.title}`} onClick={() => openFilm(item)}>
      <DiaryPoster film={new Film(item)} /><span>{item.title}</span></button></li>)}</ul>
  </section>
}

function CollectionShelf({ userId, saved, films, onOpen, onOpenShared }: {
  userId: string; saved: CatalogSummary[]; films: Films; onOpen: (id?: string) => void; onOpenShared: (id: string) => void
}) {
  const collections = useLibrary(state => state.collections)
  return <section className='profile-diary-collections'>
    <button type='button' className='profile-diary-section-link' onClick={() => onOpen()}>Коллекции <span aria-hidden='true'>›</span></button>
    <div className='profile-collection-shelf profile-diary-personal-shelf'><h3>Мои</h3>{collections.length ? <ul className='workspace-vhs-shelf'>
      {collections.map((collection, index) => {
        const id = collection.coverId ?? collection.films[0]
        const cover = films[id]?.details ?? saved.find(item => item.id === id)
        const image = cover && posterUrl(new Film(cover))
        return <li key={collection.id}><button type='button' className='workspace-vhs' data-color={collection.color} title={collection.name} onClick={() => onOpen(collection.id)}>
          {image && <img src={image} alt='' loading='lazy' />}
          <span className='workspace-vhs-format' aria-hidden='true'>VHS</span><strong>{collection.name}</strong>
          <span className='workspace-vhs-index' aria-hidden='true'>{String(index + 1).padStart(2, '0')}</span>
        </button></li>
      })}
    </ul> : <p>Ваши личные подборки появятся на этой полке.</p>}</div>
    <Suspense fallback={null}><SharedCollections userId={userId} shelfOnly showDetail={false} onOpen={onOpenShared} /></Suspense>
  </section>
}

function ProfileLibrary({ saved, films, filter, onScrollTop }: { saved: CatalogSummary[]; films: Films; filter: LibraryFilter; onScrollTop: () => void }) {
  const [query, setQuery] = useState('')
  const [kind, setKind] = useState('all')
  const [sort, setSort] = useState('auto')
  const [page, setPage] = useState(1)
  const items = useMemo(() => {
    const term = query.trim().toLocaleLowerCase('ru')
    const result = saved.filter(item => {
      if (!matchesShelf(films[item.id], filter)) return false
      if (kind === 'all' && !term) return true
      const film = new Film(item)
      return (kind === 'all' || film.kind === kind) && (!term || `${film.title} ${film.originalTitle ?? ''} ${film.year || ''}`.toLocaleLowerCase('ru').includes(term))
    })
    const byDate = (a: CatalogSummary, b: CatalogSummary) => watchedAt(films, b) - watchedAt(films, a)
    const byRating = (a: CatalogSummary, b: CatalogSummary) => (films[b.id]?.rating ?? 0) - (films[a.id]?.rating ?? 0) || byDate(a, b)
    if (sort === 'title') return result.sort((a, b) => a.title.localeCompare(b.title, 'ru'))
    if (sort === 'rating' || sort === 'auto' && filter === 'rated') return result.sort(byRating)
    return sort === 'date' || filter !== 'watchlist' ? result.sort(byDate) : result
  }, [saved, films, filter, query, kind, sort])
  const current = Math.min(page, Math.max(1, Math.ceil(items.length / CATALOG_PAGE_SIZE)))
  const shown = items.slice((current - 1) * CATALOG_PAGE_SIZE, current * CATALOG_PAGE_SIZE)
  const filtered = !!query.trim() || kind !== 'all'
  return <>
    <div className='profile-library-tools'>
      <label className='workspace-search'><Search size={16} aria-hidden='true' /><input type='search' aria-label='Поиск в библиотеке'
        placeholder='Название или год' value={query} maxLength={120} onChange={event => { setQuery(event.target.value); setPage(1) }} /></label>
      <Select value={kind} onValueChange={value => { setKind(value); setPage(1) }}>
        <SelectTrigger aria-label='Тип тайтла в библиотеке' className='workspace-genre-trigger'><SelectValue /></SelectTrigger>
        <SelectContent className='workspace-genre-menu'>
          <SelectItem value='all'>Все типы</SelectItem>
          {Object.entries(kindNames).map(([id, label]) => <SelectItem key={id} value={id}>{label}</SelectItem>)}
        </SelectContent>
      </Select>
      <Select value={sort} onValueChange={value => { setSort(value); setPage(1) }}>
        <SelectTrigger aria-label='Сортировка библиотеки' className='workspace-genre-trigger'><SelectValue /></SelectTrigger>
        <SelectContent className='workspace-genre-menu'>
          <SelectItem value='auto'>По умолчанию</SelectItem><SelectItem value='rating'>По моей оценке</SelectItem>
          <SelectItem value='date'>По дате просмотра</SelectItem><SelectItem value='title'>По названию</SelectItem>
        </SelectContent>
      </Select>
      {filter === 'watchlist' && <button type='button' className='workspace-primary' disabled={!items.length}
        onClick={() => openFilm(items[Math.floor(Math.random() * items.length)])}>{filtered ? 'Случайный из результатов' : 'Случайный из моего списка'}</button>}
    </div>
    {items.length > 0 && <p className='workspace-results-label' role='status'>{items.length.toLocaleString('ru')} {pluralWorks(items.length)}</p>}
    {!items.length ? <div className='workspace-empty'><FilmIcon size={28} aria-hidden='true' /><h2>{filtered ? 'Ничего не нашлось' : 'Здесь пока пусто'}</h2>
      <p>{filtered ? 'Измените запрос или выберите другой тип.' : 'Отмечайте фильмы, сериалы и аниме в их карточках, и они появятся здесь.'}</p>
      <button type='button' onClick={() => filtered ? (setQuery(''), setKind('all')) : useWorkspace.getState().navigate('catalog')}>{filtered ? 'Сбросить' : 'Выбрать в каталоге'}</button></div>
      : filter === 'reviews' ? <div className='profile-diary-main'>{shown.map(item => <DiaryRecord key={item.id} item={item} entry={films[item.id]} />)}</div>
        : <div className='workspace-film-grid'>{shown.map(item => <PosterTile key={item.id} data={item} />)}</div>}
    <CatalogPagination page={current} total={items.length} onChange={number => { setPage(number); onScrollTop() }} />
  </>
}

export function ProfilePage({ userId, onScrollTop }: { userId: string; onScrollTop: () => void }) {
  const library = useLibrary()
  const { films } = library
  const saved = useSavedFilms()
  const [section, setSection] = useState<Section>('overview')
  const [filter, setFilter] = useState<LibraryFilter>('watched')
  const [target, setTarget] = useState({ own: '', shared: '' })
  const [wholeDiary, setWholeDiary] = useState(false)
  const [diaryPage, setDiaryPage] = useState(1)
  const tabs = useRef<HTMLDivElement>(null)
  const ready = useMemo(() => readyAchievementTickets(library), [films, library.collections, library.togetherResults, library.earnedTickets])
  const ticket = selectShowcaseTicket(library)
  const byDate = useCallback((a: CatalogSummary, b: CatalogSummary) => watchedAt(films, b) - watchedAt(films, a), [films])
  const watched = useMemo(() => saved.filter(item => films[item.id]?.watched).sort(byDate), [saved, films, byDate])
  const diary = useMemo(() => saved.filter(item => films[item.id]?.watched || matchesShelf(films[item.id], 'rated') || matchesShelf(films[item.id], 'reviews')).sort(byDate), [saved, films, byDate])
  const ratings = Object.values(films).flatMap(entry => entry.rating ? [entry.rating] : [])
  const average = ratings.length ? ratings.reduce((sum, value) => sum + value, 0) / ratings.length : 0
  const backdrop = useMemo(() => saved.filter(item => films[item.id]?.favorite || films[item.id]?.rating === 5)
    .sort(byDate).map(item => new Film(item).backdrop).find(Boolean), [saved, films, byDate])
  const dated = watched.some(item => watchedAt(films, item))
  const open = (next: Section, shelf?: LibraryFilter) => {
    if (shelf) setFilter(shelf)
    if (next !== 'collections') setTarget({ own: '', shared: '' })
    setSection(next)
    requestAnimationFrame(() => tabs.current?.querySelector('[aria-pressed=true]')?.scrollIntoView({ block: 'nearest', inline: 'center' }))
  }
  const jump = (next: Section, shelf?: LibraryFilter) => {
    open(next, shelf)
    requestAnimationFrame(() => tabs.current?.scrollIntoView({ block: 'start' }))
  }
  const stats: [string, string, () => void][] = [
    ['Просмотрено', watched.length.toLocaleString('ru'), () => jump('library', 'watched')],
    ['Средний балл', average ? average.toLocaleString('ru', { maximumFractionDigits: 1 }) : '—', () => jump('library', 'rated')],
    ['Рецензии', saved.filter(item => matchesShelf(films[item.id], 'reviews')).length.toLocaleString('ru'), () => jump('library', 'reviews')],
    ['В планах', saved.filter(item => films[item.id]?.watchlist).length.toLocaleString('ru'), () => jump('library', 'watchlist')],
  ]
  const lastDiaryPage = Math.max(1, Math.ceil(diary.length / CATALOG_PAGE_SIZE))
  const diaryStart = (Math.min(diaryPage, lastDiaryPage) - 1) * CATALOG_PAGE_SIZE
  const diaryItems = wholeDiary ? diary.slice(diaryStart, diaryStart + CATALOG_PAGE_SIZE) : diary.slice(0, DIARY_PREVIEW)

  return <>
    <section className='profile-diary-header' aria-labelledby='workspace-profile-title'>
      {backdrop && <img className='profile-header-backdrop' alt='' src={sitePosterUrl(backdrop.startsWith('/') ? `/poster-image/w1280${backdrop}` : backdrop)} />}
      <div className='profile-diary-identity'>
        <h1 id='workspace-profile-title'>Мой профиль</h1>
        <AccountProfile userId={userId} transfer={<Suspense fallback={<Loading />}><LibraryTransfer /></Suspense>}
          actions={<Suspense fallback={null}><ShowcaseSettings userId={userId} inline /></Suspense>} />
        <div className='profile-club-stats' aria-label='Статистика библиотеки'>{stats.map(([label, value, onClick]) =>
          <button type='button' key={label} onClick={onClick}><strong>{value}</strong><span>{label}</span></button>)}</div>
      </div>
      {ticket && <button className='profile-header-ticket' type='button' aria-label={`Открыть альбом: ${achievementTickets[ticket].title}`} onClick={() => jump('achievements')}>
        <Suspense fallback={null}><TicketArt ticket={ticket} date={library.ticketDates?.[ticket]} decorative /></Suspense>
      </button>}
      <section className='profile-recent' aria-labelledby='profile-recent-title'>
        <h2 id='profile-recent-title'>{dated ? 'Последние просмотры' : 'Из просмотренного'}</h2>
        {watched.length ? <ul>{watched.slice(0, 5).map(item => <li key={item.id}>
          <button type='button' onClick={() => openFilm(item)} title={item.title} aria-label={`Открыть: ${item.title}`}><DiaryPoster film={new Film(item)} /></button>
        </li>)}</ul> : <p>Отметьте фильм просмотренным, чтобы он появился здесь.</p>}
      </section>
    </section>
    <div ref={tabs} className='profile-tabs-anchor'>
      <SlidingSelection className='workspace-library-filters profile-diary-tabs profile-primary-tabs' role='group' aria-label='Разделы профиля'>
        <button type='button' aria-pressed={section === 'overview'} onClick={() => { setWholeDiary(false); open('overview') }}>Обзор</button>
        <button type='button' aria-pressed={section === 'library' || section === 'progress'} onClick={() => { if (section !== 'library' && section !== 'progress') open('library') }}>Библиотека</button>
        <button type='button' aria-pressed={section === 'collections'} onClick={() => open('collections')}>Коллекции</button>
        <button type='button' aria-pressed={section === 'achievements'} onClick={() => open('achievements')}>
          Достижения{ready.length > 0 && <span className='profile-ticket-badge' aria-label={`Готово к печати: ${ready.length}`}>{ready.length}</span>}</button>
        <button type='button' aria-pressed={section === 'taste'} onClick={() => open('taste')}>Статистика</button>
      </SlidingSelection>
    </div>
    {(section === 'library' || section === 'progress') && <div className='profile-library-tabs' role='group' aria-label='Разделы библиотеки'>
      {libraryFilters.map(item => <button type='button' key={item.id} aria-pressed={section === 'library' && filter === item.id} onClick={() => open('library', item.id)}>{item.label}</button>)}
      <button type='button' aria-pressed={section === 'progress'} onClick={() => open('progress')}>Прогресс</button>
    </div>}
    <div className='profile-section'>
      {section === 'overview' && <>
        <ContinueShelf saved={saved} films={films} />
        <EpisodeNewsShelf />
        <FavoriteShelf saved={saved} films={films} onAll={() => jump('library', 'favorite')} />
        <div className='profile-diary-body'>
          <section className='profile-diary-main' aria-labelledby='profile-diary-title'>
            <div className='profile-favorite-heading'><h2 id='profile-diary-title'>Дневник</h2>
              {diary.length > DIARY_PREVIEW && <button type='button' className='profile-text-link' onClick={() => { setWholeDiary(value => !value); setDiaryPage(1) }}>{wholeDiary ? 'Свернуть' : `Все записи (${diary.length}) →`}</button>}</div>
            {!diary.length && <p className='profile-diary-empty'>Отмечайте просмотры, ставьте оценки и пишите рецензии: записи появятся здесь.</p>}
            <Diary items={diaryItems} films={films} />
            {wholeDiary && <CatalogPagination page={Math.min(diaryPage, lastDiaryPage)} total={diary.length} onChange={number => { setDiaryPage(number); onScrollTop() }} />}
          </section>
          <aside className='profile-diary-shelf'>
            <Suspense fallback={null}><ProfileCalendar titles={Object.fromEntries(saved.map(item => [item.id, item.title]))} /></Suspense>
            <CollectionShelf userId={userId} saved={saved} films={films}
              onOpen={id => { setTarget({ own: id ?? '', shared: '' }); setSection('collections') }}
              onOpenShared={id => { setTarget({ own: '', shared: id }); setSection('collections') }} />
            {!ticket && <section>
              <button type='button' className='profile-diary-section-link' onClick={() => jump('achievements')}>Достижения <span aria-hidden='true'>›</span></button>
              <button type='button' className='profile-diary-ticket' onClick={() => jump('achievements')}><Ticket size={25} aria-hidden='true' /><span>Альбом достижений</span></button>
            </section>}
          </aside>
        </div>
      </>}
      {section === 'library' && <ProfileLibrary key={filter} saved={saved} films={films} filter={filter} onScrollTop={onScrollTop} />}
      {section === 'collections' && <ProfileCollections userId={userId} saved={saved} initialId={target.own} initialSharedId={target.shared} onScrollTop={onScrollTop} />}
      {(section === 'achievements' || section === 'progress' || section === 'taste') && <Suspense fallback={<Loading />}>
        {section === 'achievements' ? <Achievements /> : section === 'progress' ? <ViewingProgress /> : <ProfileTaste />}</Suspense>}
    </div>
  </>
}

import { useEffect, useMemo, useState } from 'react'
import { Bookmark, Clock, EyeOff, Star } from 'lucide-react'
import { useLibrary, type FilmEntry } from '@/store/library'
import { useEpisodeNews } from '@/store/new-episodes'
import { useWorkspace } from '@/store/workspace'
import { genreNames, posterUrl, snapshotFilm } from '@/utils/film-presentation'
import { sitePosterUrl } from '@/utils/poster-delivery'
import { savedFilms } from '@/utils/workspace-films'
import { Film } from '@/vf/utils/films'
import config from '@/config'
import { catalogThemes, type ThemeId } from '../views/film/view/catalog-themes'
import { loadSimilarShelf, lookupCatalog, type CatalogSummary } from '../views/film/view/local-catalog'
import { ContinueShelf } from './continue-shelf'
import { DiaryPoster } from './poster-tile'
import './catalog-showcase.css'

type Feature = CatalogSummary & { overview?: string; backdrop_path?: string; runtime?: number | string }
const heroLabels: Record<string, string> = { movie: 'Фильм дня', tv: 'Сериал дня', cartoon: 'Мультфильм дня', anime: 'Аниме дня' }
const HIDDEN_KEY = 'movie-hive-showcase-hidden'
const openFilm = (item: CatalogSummary) => useWorkspace.getState().openFilm(new Film(item))
const dayNumber = () => Math.floor((Date.now() - new Date().getTimezoneOffset() * 60_000) / 86_400_000)

// Kept between visits to the catalog, so returning from a film does not move the page.
const features = new Map<string, Feature>()
const similar = new Map<number, CatalogSummary[]>()

/** One liked title a day, so the shelf changes without jumping on every visit. */
export function likedTitle(films: Record<string, FilmEntry>, kind: string, day: number) {
  const liked = Object.values(films).filter(entry => entry.details && !(entry.rating && entry.rating < 4) && (entry.favorite || (entry.rating ?? 0) >= 4))
    .map(entry => ({ film: new Film(entry.details!), at: entry.watchedAt ?? 0 }))
    .filter(({ film }) => film.kind === kind && !!film.genres?.length)
    .sort((a, b) => b.at - a.at || a.film.tmdbId - b.film.tmdbId).slice(0, 10)
  return liked.length ? liked[day % liked.length].film : undefined
}

function Hero({ kind }: { kind: string }) {
  const key = `${kind}:${dayNumber()}`
  const [state, setState] = useState<{ key: string; item?: Feature }>(() => ({ key, item: features.get(key) }))
  const planned = useLibrary(library => !!(state.item && library.films[state.item.id]?.watchlist))
  useEffect(() => {
    const saved = features.get(key)
    if (saved) { setState({ key, item: saved }); return }
    const request = new AbortController()
    const films = useLibrary.getState().films
    fetch('/api/catalog/tonight', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.any([request.signal, AbortSignal.timeout(12_000)]),
      body: JSON.stringify({ kind, seed: dayNumber(), excluded: Object.keys(films).filter(id => films[id].watched).map(Number) }),
    }).then(async response => {
      const items: unknown = await response.json()
      if (!response.ok || !Array.isArray(items)) throw new Error('Feature unavailable')
      const item = (items as Feature[]).find(item => item.backdrop_path && item.overview) ?? (items as Feature[]).find(item => item.backdrop_path) ?? (items as Feature[])[0]
      if (item) features.set(key, item)
      if (!request.signal.aborted) setState({ key, item })
    }).catch(() => { if (!request.signal.aborted) setState({ key: 'failed' }) })
    return () => request.abort()
  }, [key, kind])
  if (state.key !== 'failed' && (state.key !== key || !state.item)) return <div className='catalog-hero' aria-hidden='true' />
  const item = state.item
  if (!item) return null
  const film = new Film(item)
  const poster = posterUrl(film)
  const backdrop = film.backdrop.startsWith('/') && !film.backdrop.startsWith('//') ? config.backdropBaseUrl + film.backdrop : film.backdrop.startsWith('https://') ? sitePosterUrl(film.backdrop) : ''
  const plan = () => {
    const library = useLibrary.getState()
    library.updateFilm(item.id, { watchlist: !planned, details: library.films[item.id]?.details ?? snapshotFilm(film) })
  }
  return <article className='catalog-hero' aria-label={`${heroLabels[kind] ?? heroLabels.movie}: ${film.title}`}>
    {(backdrop || poster) && <img className='catalog-hero-image' data-poster={!backdrop || undefined} src={backdrop || poster} alt='' decoding='async' onError={event => { event.currentTarget.hidden = true }} />}
    {!backdrop && poster && <img className='catalog-hero-poster' src={poster} alt='' width={200} height={300} onError={event => { event.currentTarget.hidden = true }} />}
    <div className='catalog-hero-copy'>
      <p className='catalog-hero-label'>{heroLabels[kind] ?? heroLabels.movie}</p>
      <h2>{film.title}</h2>
      <p className='catalog-hero-meta'>{film.year}{Number.isFinite(film.rating) && <span><Star size={13} fill='currentColor' aria-hidden='true' />{(film.rating / 10).toLocaleString('ru', { maximumFractionDigits: 1 })}</span>}
        {Number(item.runtime) > 0 && <span><Clock size={13} aria-hidden='true' />{item.runtime} мин</span>}
        {film.genres?.slice(0, 2).map(genre => <span key={genre}>{genreNames[genre] ?? genre}</span>)}</p>
      {item.overview && <p className='catalog-hero-text'>{item.overview}</p>}
      <div className='catalog-hero-actions'>
        <button type='button' className='workspace-primary' onClick={() => openFilm(item)}>Подробнее</button>
        <button type='button' className='catalog-hero-plan' aria-pressed={planned} onClick={plan}><Bookmark size={16} aria-hidden='true' fill={planned ? 'currentColor' : 'none'} />Хочу посмотреть</button>
      </div>
    </div>
  </article>
}

function NewEpisodes() {
  const items = useEpisodeNews(state => state.items).filter(item => item.fresh.length).slice(0, 6)
  if (!items.length) return null
  return <section className='catalog-shelf' aria-labelledby='catalog-news-title'>
    <h2 id='catalog-news-title'>Новые серии</h2>
    <ul className='catalog-news'>{items.map(item => <li key={item.id}><button type='button' onClick={() => openFilm({ ...item.details, id: item.id, title: item.title } as CatalogSummary)}>
      <DiaryPoster film={new Film(item.details)} />
      <span><strong>{item.title}</strong><small>Сезон {item.fresh.at(-1)!.season} · Серия {item.fresh.at(-1)!.episode}{item.fresh.length > 1 && ` · всего новых: ${item.fresh.length}`}</small></span>
    </button></li>)}</ul>
  </section>
}

function BecauseYouLiked({ kind }: { kind: string }) {
  const films = useLibrary(state => state.films)
  const source = useMemo(() => likedTitle(films, kind, dayNumber()), [films, kind])
  const id = source?.tmdbId
  const [items, setItems] = useState<CatalogSummary[] | undefined>(() => id === undefined ? undefined : similar.get(id))
  useEffect(() => {
    if (!source) { setItems(undefined); return }
    const saved = similar.get(source.tmdbId)
    setItems(saved)
    if (saved) return
    const request = new AbortController()
    const seen = new Set(Object.entries(useLibrary.getState().films).filter(([, entry]) => entry.watched).map(([key]) => Number(key)))
    loadSimilarShelf(source, seen, AbortSignal.any([request.signal, AbortSignal.timeout(12_000)])).then(result => {
      similar.set(source.tmdbId, result)
      if (!request.signal.aborted) setItems(result)
    }).catch(() => { if (!request.signal.aborted) setItems([]) })
    return () => request.abort()
  }, [id])
  if (!source || items && items.length < 3) return null
  return <section className='catalog-shelf' aria-labelledby='catalog-liked-title'>
    <h2 id='catalog-liked-title'>Потому что вам понравилось «{source.title}»</h2>
    <ul className='catalog-liked'>{items ? items.map(item => <li key={item.id}><button type='button' onClick={() => openFilm(item)}>
      <DiaryPoster film={new Film(item)} /><span>{item.title}</span></button></li>)
      : Array.from({ length: 6 }, (_, index) => <li key={index} aria-hidden='true'><span className='profile-diary-poster' /><span>&nbsp;</span></li>)}</ul>
  </section>
}

let covers: Map<number, CatalogSummary> | undefined
const themeEntries = Object.entries(catalogThemes) as [ThemeId, (typeof catalogThemes)[ThemeId]][]
function Themes() {
  const [posters, setPosters] = useState(covers)
  useEffect(() => {
    if (covers) return
    const request = new AbortController()
    lookupCatalog(themeEntries.flatMap(([, theme]) => theme.ids.slice(0, 3)).join(','), AbortSignal.any([request.signal, AbortSignal.timeout(12_000)]), false)
      .then(items => { covers = new Map(items.map(item => [item.id, item])); if (!request.signal.aborted) setPosters(covers) }).catch(() => {})
    return () => request.abort()
  }, [])
  return <section className='catalog-shelf' aria-labelledby='catalog-themes-title'>
    <h2 id='catalog-themes-title'>Подборки</h2>
    <ul className='catalog-themes'>{themeEntries.map(([id, theme]) => <li key={id}><button type='button' onClick={() => useWorkspace.getState().setCatalogFilters({ theme: id })}>
      <span className='catalog-theme-covers' aria-hidden='true'>{theme.ids.slice(0, 3).map(film => {
        const item = posters?.get(film)
        const source = item && posterUrl(new Film(item))
        return <span key={film}>{source && <img src={source} alt='' loading='lazy' decoding='async' />}</span>
      })}</span>
      <strong>{theme.title}</strong><small>{theme.description}</small>
    </button></li>)}</ul>
  </section>
}

/** Shown above the plain catalog only; any search or filter replaces it with results. */
export function CatalogShowcase({ kind }: { kind: string }) {
  const films = useLibrary(state => state.films)
  const saved = useMemo(() => savedFilms([], films, []).filter(item => films[item.id]?.details), [films])
  const [hidden, setHidden] = useState(() => { try { return localStorage.getItem(HIDDEN_KEY) === '1' } catch { return false } })
  const toggle = () => {
    try { if (hidden) localStorage.removeItem(HIDDEN_KEY); else localStorage.setItem(HIDDEN_KEY, '1') } catch { /* Lasts until reload. */ }
    setHidden(!hidden)
  }
  if (hidden) return <button type='button' className='catalog-showcase-toggle' onClick={toggle}>Показать витрину</button>
  return <div className='catalog-showcase'>
    <Hero kind={kind} />
    <ContinueShelf saved={saved} films={films} limit={8} />
    <NewEpisodes />
    <BecauseYouLiked kind={kind} />
    <Themes />
    <div className='catalog-showcase-end'><h2>Весь каталог</h2><button type='button' className='catalog-showcase-toggle' onClick={toggle}><EyeOff size={14} aria-hidden='true' />Скрыть витрину</button></div>
  </div>
}

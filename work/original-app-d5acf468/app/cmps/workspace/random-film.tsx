import * as Dialog from '@radix-ui/react-dialog'
import { Bookmark, Check, Clapperboard, Film as FilmIcon, LoaderCircle, Play, RotateCw, Shuffle, Star, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { reduceMotionEnabled } from '@/utils/settings'
import { useLibrary } from '@/store/library'
import { useWorkspace } from '@/store/workspace'
import { genreNames, kindNames, posterUrl, snapshotFilm } from '@/utils/film-presentation'
import { Film } from '@/vf/utils/films'
import {
  drawCatalogFilm,
  loadCatalogDetails,
  loadCatalogPage,
  loadRandomFilmGenres,
  type CatalogSummary,
} from '../views/film/view/local-catalog'
import { sweepHive } from './hive-search-motion'
import { SlidingSelection } from './sliding-selection'
import '../views/film/view/film-card.css'
import './random-film.css'

type Mode = 'all' | 'genre' | 'similar'
type Stage = 'idle' | 'spinning' | 'revealed'

const modes: { id: Mode; label: string }[] = [
  { id: 'all', label: 'Полный рандом' },
  { id: 'genre', label: 'По жанру' },
  { id: 'similar', label: 'Похожие' },
]

const MODERN_DECADES = [2020, 2010, 2000, 1990, 1980, 1970, 1960, 1950]

const REEL_LENGTH = 23
const WINNER_INDEX = 18
const SPIN_DURATION_MS = 1580
const LAND_PAUSE_MS = 380

const ratingLabel = (value: number) => value.toLocaleString('ru-RU', { maximumFractionDigits: 1 })

function buildReelStrip(pool: CatalogSummary[], winner: CatalogSummary): CatalogSummary[] {
  const candidates = pool.filter(item => item.id !== winner.id)
  const shuffled = [...candidates]
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]]
  }
  const strip: CatalogSummary[] = []
  let cursor = 0
  for (let i = 0; i < REEL_LENGTH; i++) {
    if (i === WINNER_INDEX) {
      strip.push(winner)
    } else if (shuffled.length > 0) {
      strip.push(shuffled[cursor % shuffled.length])
      cursor++
    } else {
      strip.push(winner)
    }
  }
  return strip
}

function ReelPoster({ item, highlight = false }: { item: CatalogSummary; highlight?: boolean }) {
  const [broken, setBroken] = useState(false)
  const src = useMemo(() => posterUrl(new Film(item)), [item])
  return <div className={`random-reel-frame${highlight ? ' is-winner' : ''}`}>
    {src && !broken
      ? <img src={src} alt='' loading='eager' decoding='async' onError={() => setBroken(true)} />
      : <div className='random-reel-fallback' aria-hidden='true'>
        <FilmIcon size={18} />
        <span>{item.title}</span>
      </div>}
  </div>
}

export function RandomFilm({ onClose }: { onClose: () => void }) {
  const openFilm = useWorkspace(state => state.openFilm)
  const libraryFilms = useLibrary(state => state.films)
  const updateLibraryFilm = useLibrary(state => state.updateFilm)

  const [mode, setMode] = useState<Mode>('all')
  const [genre, setGenre] = useState('')
  const [query, setQuery] = useState('')
  const [options, setOptions] = useState<CatalogSummary[]>([])
  const [genres, setGenres] = useState<string[]>([])
  const [references, setReferences] = useState<CatalogSummary[]>([])

  const [reelPool, setReelPool] = useState<CatalogSummary[]>([])
  const [reelStrip, setReelStrip] = useState<CatalogSummary[]>([])
  const [reelActive, setReelActive] = useState(false)
  const [reelLanded, setReelLanded] = useState(false)
  const [stage, setStage] = useState<Stage>('idle')

  const [result, setResult] = useState<Film>()
  const [resultRuntime, setResultRuntime] = useState<number>()
  const [resultPosterBroken, setResultPosterBroken] = useState(false)

  const [pending, setPending] = useState(false)
  const [message, setMessage] = useState('')
  const [searchError, setSearchError] = useState(false)
  const [searching, setSearching] = useState(false)
  const [searched, setSearched] = useState(false)

  const seen = useRef<number[]>([])
  const currentDraw = useRef<AbortController | null>(null)
  const timers = useRef<number[]>([])
  const frames = useRef<number[]>([])

  function clearMotionTimers() {
    for (const id of timers.current) window.clearTimeout(id)
    for (const id of frames.current) cancelAnimationFrame(id)
    timers.current = []
    frames.current = []
  }

  useEffect(() => () => {
    currentDraw.current?.abort()
    clearMotionTimers()
  }, [])

  // Preload reel posters from modern decades so ancient films never flash on the strip
  useEffect(() => {
    const controller = new AbortController()
    const seed = String(crypto.getRandomValues(new Uint32Array(1))[0])
    const previewDecade = MODERN_DECADES[Math.floor(Math.random() * MODERN_DECADES.length)]
    void loadCatalogPage({
      query: '',
      kind: 'movie',
      genre: mode === 'genre' ? genre : '',
      actor: '',
      director: '',
      pageNumber: 1,
      sort: 'shuffle',
      decade: String(previewDecade),
      seed,
    }, controller.signal)
      .then(page => {
        if (!controller.signal.aborted && page.items.length) {
          setReelPool(page.items.slice(0, 24))
        }
      })
      .catch(() => {})
    return () => controller.abort()
  }, [mode, genre])

  // Load genres or reference movie search options
  useEffect(() => {
    if (mode === 'all') return
    const controller = new AbortController()
    const search = mode === 'similar' ? query.trim() : ''
    setSearching(true)
    setSearched(false)
    setSearchError(false)
    const timer = window.setTimeout(async () => {
      try {
        if (mode === 'genre') {
          const values = await loadRandomFilmGenres(controller.signal)
          if (!controller.signal.aborted) setGenres(values)
          return
        }
        const page = await loadCatalogPage({ query: search, kind: 'movie', genre: '', actor: '', director: '', pageNumber: 1 }, controller.signal)
        if (controller.signal.aborted) return
        setOptions(page.items.slice(0, 8))
        setSearched(true)
      } catch {
        if (!controller.signal.aborted) setSearchError(true)
      } finally {
        if (!controller.signal.aborted) setSearching(false)
      }
    }, search ? 180 : 0)
    return () => { window.clearTimeout(timer); controller.abort() }
  }, [mode, query])

  function resetResult() {
    clearMotionTimers()
    currentDraw.current?.abort()
    currentDraw.current = null
    setPending(false)
    setStage('idle')
    setReelActive(false)
    setReelLanded(false)
    setResult(undefined)
    setResultRuntime(undefined)
    setResultPosterBroken(false)
    setMessage('')
    seen.current = []
  }

  const ready = mode === 'all' || (mode === 'genre' && !!genre) || (mode === 'similar' && references.length > 0)

  async function enrichFilm(base: Film, signal: AbortSignal) {
    try {
      const details = await loadCatalogDetails(base.tmdbId, signal)
      if (signal.aborted || !details.film) return { film: base, runtime: undefined }
      const merged = new Film({ ...snapshotFilm(base), ...details.film })
      const runtime = Number(details.film.runtime)
      return { film: merged, runtime: Number.isFinite(runtime) && runtime > 0 ? runtime : undefined }
    } catch {
      return { film: base, runtime: undefined }
    }
  }

  async function draw() {
    if (!ready || currentDraw.current) return
    clearMotionTimers()
    const controller = new AbortController()
    currentDraw.current = controller
    setPending(true)
    setMessage('')
    setResultPosterBroken(false)

    try {
      if (!reduceMotionEnabled()) void sweepHive(controller.signal).catch(() => {})

      const picked = await drawCatalogFilm(mode === 'genre' ? genre : '', mode === 'similar' ? references.map(item => item.id) : [], seen.current, controller.signal)
      if (controller.signal.aborted) return
      if (!picked) {
        setMessage(seen.current.length ? 'Все подходящие варианты уже показаны. Можно запустить заново.' : 'В каталоге пока нет подходящих фильмов.')
        seen.current = []
        setPending(false)
        currentDraw.current = null
        return
      }

      seen.current.push(picked.id)
      const baseFilm = new Film(picked)
      const detailsPromise = enrichFilm(baseFilm, controller.signal)

      const reducedMotion = reduceMotionEnabled() || window.matchMedia('(prefers-reduced-motion: reduce)').matches
      if (reducedMotion) {
        const enriched = await detailsPromise
        if (controller.signal.aborted) return
        setResult(enriched.film)
        setResultRuntime(enriched.runtime)
        setStage('revealed')
        setPending(false)
        currentDraw.current = null
        return
      }

      const strip = buildReelStrip(reelPool, picked)
      setReelStrip(strip)
      setReelActive(false)
      setReelLanded(false)
      setStage('spinning')

      const f1 = requestAnimationFrame(() => {
        const f2 = requestAnimationFrame(() => {
          if (!controller.signal.aborted) setReelActive(true)
        })
        frames.current.push(f2)
      })
      frames.current.push(f1)

      await new Promise<void>(resolve => {
        const t = window.setTimeout(resolve, SPIN_DURATION_MS)
        timers.current.push(t)
      })
      if (controller.signal.aborted) return

      setReelLanded(true)

      const [enriched] = await Promise.all([
        detailsPromise,
        new Promise<void>(resolve => {
          const t = window.setTimeout(resolve, LAND_PAUSE_MS)
          timers.current.push(t)
        }),
      ])
      if (controller.signal.aborted) return

      setResult(enriched.film)
      setResultRuntime(enriched.runtime)
      setStage('revealed')
    } catch {
      if (!controller.signal.aborted) {
        setStage(result ? 'revealed' : 'idle')
        setMessage('Не удалось подобрать фильм. Попробуйте ещё раз.')
      }
    } finally {
      if (!controller.signal.aborted) {
        currentDraw.current = null
        setPending(false)
      }
    }
  }

  function openResult() {
    if (!result || pending) return
    openFilm(result)
    onClose()
  }

  const resultEntry = result ? libraryFilms[result.tmdbId] : undefined
  const isWatchlisted = !!resultEntry?.watchlist
  const resultPoster = result ? posterUrl(result) : ''
  const resultScore = result && Number.isFinite(result.rating) && result.rating > 0 ? ratingLabel(result.rating / 10) : ''
  const idlePreviewStrip = useMemo(() => reelPool.slice(0, 9), [reelPool])

  const modeSummary = mode === 'all'
    ? 'Из всей фильмотеки, включая классику'
    : mode === 'genre'
      ? (genre ? `Жанр: ${genreNames[genre] ?? genre}` : 'Выберите жанр выше')
      : (references.length ? `Похожее на: ${references.map(item => item.title).join(', ')}` : 'Выберите 1–2 фильма для ориентира')

  return <Dialog.Root open onOpenChange={open => { if (!open) onClose() }}>
    <Dialog.Portal>
      <Dialog.Overlay className='film-card-overlay random-film-overlay' />
      <Dialog.Content className='film-card-dialog random-film-dialog' data-voroforce-input-ignore
        onPointerMove={event => event.stopPropagation()} onWheel={event => event.stopPropagation()}
        onCloseAutoFocus={event => {
          event.preventDefault()
          if (!useWorkspace.getState().selectedFilm) document.querySelector<HTMLButtonElement>('.workspace-menu-trigger')?.focus()
        }}>
        <Dialog.Close className='film-card-close' aria-label='Закрыть случайный выбор'><X size={18} /></Dialog.Close>

        <header className='random-film-header'>
          <Dialog.Title>Случайный сеанс</Dialog.Title>
          <Dialog.Description className='random-film-subtitle'>
            Покрути киноплёнку — подберём фильм на вечер
          </Dialog.Description>
        </header>

        <div className='random-film-controls'>
          <SlidingSelection className='random-film-modes' role='group' aria-label='Способ подбора'>
            {modes.map(item => <button key={item.id} type='button' disabled={pending} aria-pressed={mode === item.id} onClick={() => {
              if (mode !== item.id) { setMode(item.id); resetResult() }
            }}>{item.label}</button>)}
          </SlidingSelection>

          {mode === 'genre' && <section className='random-film-genres' aria-labelledby='random-film-genres-title'>
            <div className='random-film-genres-head'>
              <h3 id='random-film-genres-title'>Жанр</h3>
              {genre && <span className='random-film-selected-label'>Выбрано: {genreNames[genre] ?? genre}</span>}
            </div>
            <div className='random-film-genre-grid' role='group' aria-labelledby='random-film-genres-title'>
              {[...genres].sort((a, b) => (genreNames[a] ?? a).localeCompare(genreNames[b] ?? b, 'ru')).map(value => {
                const selected = genre === value
                return <button key={value} type='button' disabled={pending} aria-pressed={selected} onClick={() => {
                  setGenre(selected ? '' : value)
                  resetResult()
                }}>
                  {selected && <Check size={13} aria-hidden='true' />}
                  <span>{genreNames[value] ?? value}</span>
                </button>
              })}
              {searching && <p role='status' className='random-film-note'>Загружаем жанры…</p>}
            </div>
          </section>}

          {mode === 'similar' && <div className='random-film-search'>
            <input className='workspace-search' disabled={pending} aria-label='Найти фильм по названию' placeholder='Название фильма для ориентира (1–2 шт.)' value={query}
              onChange={event => { setOptions([]); setSearched(false); setQuery(event.target.value) }} />
            {references.length > 0 && <div className='random-film-refs' aria-label='Выбранные фильмы' role='group'>
              {references.map(item => <button key={item.id} type='button' disabled={pending} aria-label={`Убрать: ${item.title}`}
                onClick={() => { setReferences(references.filter(reference => reference.id !== item.id)); resetResult() }}>
                {item.title} <span aria-hidden='true'>×</span>
              </button>)}
            </div>}
            {references.length < 2 && <div className='random-film-options' aria-label={query ? 'Результаты поиска' : 'Фильмы для подбора'}>
              {!searching && options.filter(item => !references.some(reference => reference.id === item.id)).map(item =>
                <button key={item.id} type='button' disabled={pending} onClick={() => { setReferences([...references, item]); resetResult() }}>
                  <span>{item.title}</span>
                  {item.release_year ? <small>{item.release_year}</small> : null}
                </button>)}
              {searched && options.length === 0 && <p className='random-film-note'>Фильмы не найдены.</p>}
            </div>}
          </div>}

          {mode !== 'all' && searchError && <p role='status' className='random-film-note'>Не удалось загрузить данные каталога.</p>}
        </div>

        <section className={`random-film-stage is-${stage}`} aria-live='polite'>
          {stage === 'idle' && <div className='random-reel-idle'>
            <div className='random-reel-viewport is-ambient' aria-hidden='true'>
              <div className='random-reel-sprockets top' />
              <div className='random-reel-preview-strip'>
                {idlePreviewStrip.map(item => <ReelPoster key={item.id} item={item} />)}
              </div>
              <div className='random-reel-sprockets bottom' />
              <div className='random-reel-scrim' />
            </div>
            <div className='random-reel-idle-overlay'>
              <Clapperboard size={24} className='random-reel-idle-icon' aria-hidden='true' />
              <p className='random-reel-idle-caption'>{modeSummary}</p>
              <button type='button' className='workspace-primary random-film-cta' disabled={!ready || pending} onClick={() => void draw()}>
                <Shuffle size={17} aria-hidden='true' />
                <span>Запустить киноплёнку</span>
              </button>
            </div>
          </div>}

          {stage === 'spinning' && <div className='random-reel-spinning'>
            <div className='random-reel-viewport'>
              <div className='random-reel-sprockets top' />
              <div className={`random-reel-gate${reelLanded ? ' is-locked' : ''}`} aria-hidden='true' />
              <div className={`random-reel-track${reelActive ? ' is-rolling' : ''}`}>
                {reelStrip.map((item, idx) => (
                  <ReelPoster key={`${item.id}-${idx}`} item={item} highlight={reelLanded && idx === WINNER_INDEX} />
                ))}
              </div>
              <div className='random-reel-sprockets bottom' />
            </div>
            <p className='random-reel-status'>
              {reelLanded ? 'Кадр пойман — открываем билет…' : <>
                <LoaderCircle size={15} className='random-spin-icon' aria-hidden='true' />
                <span>Крутим киноплёнку…</span>
              </>}
            </p>
          </div>}

          {stage === 'revealed' && result && <article className='random-ticket'>
            <button type='button' className='random-ticket-poster' onClick={openResult} aria-label={`Открыть карточку: ${result.title}`}>
              {resultPoster && !resultPosterBroken
                ? <img src={resultPoster} alt={`Постер: ${result.title}`} decoding='async' onError={() => setResultPosterBroken(true)} />
                : <div className='random-ticket-poster-fallback' aria-hidden='true'>
                  <FilmIcon size={28} />
                  <span>{result.title}</span>
                  {result.year ? <small>{result.year}</small> : null}
                </div>}
            </button>

            <div className='random-ticket-body'>
              <div className='random-ticket-meta'>
                <span>{kindNames[result.kind]}</span>
                {result.year ? <><span aria-hidden='true'>·</span><span>{result.year}</span></> : null}
                {resultScore ? <><span aria-hidden='true'>·</span><span className='random-ticket-score'><Star size={12} fill='currentColor' aria-hidden='true' />{resultScore}</span></> : null}
                {resultRuntime ? <><span aria-hidden='true'>·</span><span>{resultRuntime} мин</span></> : null}
              </div>

              <h3 className='random-ticket-title'>{result.title}</h3>
              {result.originalTitle && result.originalTitle.toLocaleLowerCase() !== result.title.toLocaleLowerCase() && (
                <p className='random-ticket-original'>{result.originalTitle}</p>
              )}

              {!!result.genres?.length && (
                <p className='random-ticket-genres'>
                  {result.genres.map(value => genreNames[value] ?? value).join(' · ')}
                </p>
              )}

              <p className='random-ticket-overview'>
                {result.overview || 'Откройте карточку, чтобы посмотреть актёров, похожие фильмы и запустить плеер.'}
              </p>

              <div className='random-ticket-actions'>
                <button type='button' className='workspace-primary random-film-cta' onClick={openResult}>
                  <Play size={16} aria-hidden='true' />
                  <span>Открыть фильм</span>
                </button>
                <button
                  type='button'
                  className='random-ticket-secondary'
                  aria-pressed={isWatchlisted}
                  onClick={() => updateLibraryFilm(result.tmdbId, { watchlist: !isWatchlisted, details: snapshotFilm(result) })}
                >
                  {isWatchlisted ? <Check size={15} aria-hidden='true' /> : <Bookmark size={15} aria-hidden='true' />}
                  <span>{isWatchlisted ? 'В списке' : 'В список'}</span>
                </button>
                <button type='button' className='random-ticket-secondary' disabled={!ready || pending} onClick={() => void draw()}>
                  <RotateCw size={15} aria-hidden='true' />
                  <span>Крутить ещё</span>
                </button>
              </div>
            </div>
          </article>}
        </section>

        {message && <p role='status' className='random-film-note'>{message}</p>}
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>
}

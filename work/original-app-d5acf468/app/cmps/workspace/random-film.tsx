import * as Dialog from '@radix-ui/react-dialog'
import { LoaderCircle, Shuffle, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useWorkspace } from '@/store/workspace'
import { genreNames, posterUrl } from '@/utils/film-presentation'
import { Film } from '@/vf/utils/films'
import { drawCatalogFilm, loadCatalogPage, loadRandomFilmGenres, type CatalogSummary } from '../views/film/view/local-catalog'
import { sweepHive } from './hive-search-motion'
import { SlidingSelection } from './sliding-selection'
import './random-film.css'
import '../views/film/view/film-card.css'

type Mode = 'all' | 'genre' | 'similar'
const modes: { id: Mode; label: string }[] = [
  { id: 'all', label: 'Полный рандом' },
  { id: 'genre', label: 'По жанру' },
  { id: 'similar', label: 'Похожие' },
]

export function RandomFilm({ onClose }: { onClose: () => void }) {
  const openFilm = useWorkspace(state => state.openFilm)
  const [mode, setMode] = useState<Mode>('all')
  const [genre, setGenre] = useState('')
  const [query, setQuery] = useState('')
  const [options, setOptions] = useState<CatalogSummary[]>([])
  const [genres, setGenres] = useState<string[]>([])
  const [references, setReferences] = useState<CatalogSummary[]>([])
  const [result, setResult] = useState<Film>()
  const [pending, setPending] = useState(false)
  const [sweeping, setSweeping] = useState(false)
  const [message, setMessage] = useState('')
  const [searchError, setSearchError] = useState(false)
  const [searching, setSearching] = useState(false)
  const [searched, setSearched] = useState(false)
  const seen = useRef<number[]>([])
  const currentDraw = useRef<AbortController>(null)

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

  useEffect(() => () => currentDraw.current?.abort(), [])

  function resetResult() {
    setResult(undefined)
    setMessage('')
    seen.current = []
  }

  const ready = mode === 'all' || (mode === 'genre' && !!genre) || (mode === 'similar' && references.length > 0)
  async function draw() {
    if (!ready || currentDraw.current) return
    const controller = new AbortController()
    currentDraw.current = controller
    setPending(true)
    setMessage('')
    try {
      setSweeping(true)
      const motion = sweepHive(controller.signal).then(() => { if (!controller.signal.aborted) setSweeping(false) })
      const [film] = await Promise.all([
        drawCatalogFilm(mode === 'genre' ? genre : '',
          mode === 'similar' ? references.map(item => item.id) : [], seen.current, controller.signal)
          .catch(async error => { await motion; throw error }),
        motion,
      ])
      if (controller.signal.aborted) return
      if (!film) {
        setMessage(seen.current.length ? 'Все подходящие варианты уже показаны. Можно начать заново.' : 'В каталоге пока нет подходящих фильмов.')
        seen.current = []
        return
      }
      seen.current.push(film.id)
      setResult(new Film(film))
    } catch {
      if (!controller.signal.aborted) setMessage('Не удалось подобрать фильм. Попробуйте ещё раз.')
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

  return <Dialog.Root open onOpenChange={open => { if (!open) onClose() }}>
    <Dialog.Portal>
      <Dialog.Overlay className='film-card-overlay random-film-overlay' data-sweeping={sweeping} />
      <Dialog.Content className='film-card-dialog random-film-dialog' data-sweeping={sweeping} data-voroforce-input-ignore
        onPointerMove={event => event.stopPropagation()} onWheel={event => event.stopPropagation()}
        onCloseAutoFocus={event => {
          event.preventDefault()
          if (!useWorkspace.getState().selectedFilm) document.querySelector<HTMLButtonElement>('.workspace-menu-trigger')?.focus()
        }}>
        <Dialog.Close className='film-card-close' aria-label='Закрыть случайный выбор'><X size={18} /></Dialog.Close>
        <Dialog.Title>Случайный фильм</Dialog.Title>
        <Dialog.Description className='sr-only'>Выберите способ подбора фильма.</Dialog.Description>
        <SlidingSelection className='random-film-modes' role='group' aria-label='Способ подбора'>
          {modes.map(item => <button key={item.id} disabled={pending} aria-pressed={mode === item.id} onClick={() => {
            if (mode !== item.id) { setMode(item.id); resetResult() }
          }}>{item.label}</button>)}
        </SlidingSelection>
        {mode === 'genre' && <section className='random-film-genres'>
          <h3 id='random-film-genres-title'>Жанры</h3>
          <SlidingSelection className='random-film-modes' role='group' aria-labelledby='random-film-genres-title'>
            {[...genres].sort((a, b) => (genreNames[a] ?? a).localeCompare(genreNames[b] ?? b, 'ru')).map(value =>
              <button key={value} disabled={pending} aria-pressed={genre === value} onClick={() => {
                if (genre !== value) { setGenre(value); resetResult() }
              }}>{genreNames[value] ?? value}</button>)}
            {searching && <p role='status'>Загружаем жанры…</p>}
          </SlidingSelection>
        </section>}
        {mode === 'similar' && <div className='random-film-search'>
          <p>Выбери один или два фильма для подбора.</p>
          <input className='workspace-search' disabled={pending} aria-label='Найти фильм по названию' placeholder='Найти фильм по названию' value={query}
            onChange={event => { setOptions([]); setSearched(false); setQuery(event.target.value) }} />
          <div className='random-film-modes' aria-label='Выбранные фильмы' role='group'>
            {references.map(item => <button key={item.id} disabled={pending} aria-label={`Убрать: ${item.title}`}
              onClick={() => { setReferences(references.filter(reference => reference.id !== item.id)); resetResult() }}>{item.title} ×</button>)}
          </div>
          {references.length < 2 && <div className='random-film-options' aria-label={query ? 'Результаты поиска' : 'Фильмы для подбора'}>
            {!searching && options.filter(item => !references.some(reference => reference.id === item.id)).map(item =>
              <button key={item.id} disabled={pending} onClick={() => { setReferences([...references, item]); resetResult() }}>{item.title}</button>)}
            {searched && options.length === 0 && <p>Фильмы не найдены.</p>}
          </div>}
        </div>}
        {mode !== 'all' && searchError && <p role='status'>Не удалось загрузить данные каталога.</p>}
        {result && <div aria-live='polite'>
          <button type='button' className='random-film-result' disabled={pending} aria-label={`Открыть карточку: ${result.title}`} onClick={openResult}>
            {posterUrl(result) && <img src={posterUrl(result)} alt='' decoding='async' />}
            <span className='random-film-result-title'>{result.title}</span>
            <span className='random-film-result-meta'>{[result.year || '', ...(result.genres ?? []).map(value => genreNames[value] ?? value)].filter(Boolean).join(' · ')}</span>
          </button>
        </div>}
        <div className='random-film-actions'>
          <button type='button' className='workspace-primary random-film-draw' disabled={!ready || pending} onClick={() => void draw()}
            title={result ? 'Ещё раз' : 'Выбрать фильм'} aria-label={pending ? 'Подбираем фильм' : result ? 'Выбрать ещё раз' : 'Выбрать фильм'}>
            {pending ? <LoaderCircle size={19} aria-hidden='true' /> : <Shuffle size={19} aria-hidden='true' />}
          </button>
          {result && <button className='vote-leave' disabled={pending} onClick={openResult}>Открыть карточку</button>}
        </div>
        {message && <p role='status'>{message}</p>}
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>
}

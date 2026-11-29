import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { ArrowLeft, Film as FilmIcon, Play, RotateCcw } from 'lucide-react'
import type { RoomSettings } from '../../../choice-games'
import { useAccount } from '@/store/account-state'
import { useLibrary } from '@/store/library'
import { useWorkspace } from '@/store/workspace'
import { genreNames, kindNames, posterUrl } from '@/utils/film-presentation'
import { Film } from '@/vf/utils/films'
import { loadCatalogPage, type CatalogSummary } from '../views/film/view/local-catalog'

const DECK_SIZE = 10

function shuffled<T>(items: T[]): T[] {
  const copy = [...items]
  for (let index = copy.length - 1; index > 0; index--) {
    const swap = Math.floor(Math.random() * (index + 1))
    ;[copy[index], copy[swap]] = [copy[swap], copy[index]]
  }
  return copy
}

export function LocalVoteSession({ settings, onExit, onBack }: {
  settings: RoomSettings
  onExit: () => void
  onBack: () => void
}) {
  const openFilm = useWorkspace(state => state.openFilm)
  const owner = useAccount(state => state.userId)
  const recordGame = useLibrary(state => state.recordGame)

  const [round, setRound] = useState(1)
  const [deck, setDeck] = useState<CatalogSummary[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [seat, setSeat] = useState<1 | 2>(1)
  const [curtain, setCurtain] = useState(false)
  const [index, setIndex] = useState(0)
  const [firstLikes, setFirstLikes] = useState<number[]>([])
  const [matches, setMatches] = useState<CatalogSummary[]>([])
  const [done, setDone] = useState(false)
  const [selected, setSelected] = useState<CatalogSummary>()

  const swipeStart = useRef<number>(undefined)
  const swipeTarget = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    setError('')
    setSeat(1)
    setCurtain(false)
    setIndex(0)
    setFirstLikes([])
    setMatches([])
    setDone(false)
    setSelected(undefined)

    const seed = String(crypto.getRandomValues(new Uint32Array(1))[0])
    const maxRuntime = settings.duration === 'short' ? '100' : ''
    const watchedIds = settings.watched !== 'off'
      ? new Set(Object.entries(useLibrary.getState().films).flatMap(([id, entry]) => entry.watched ? [Number(id)] : []))
      : undefined

    void loadCatalogPage({
      query: '',
      kind: settings.kind,
      genre: '',
      actor: '',
      director: '',
      pageNumber: 1,
      sort: 'shuffle',
      seed,
      minRating: '6',
      maxRuntime,
    }, controller.signal, watchedIds ? [...watchedIds].slice(0,10000) : [])
      .then(page => {
        if (controller.signal.aborted) return
        const pool = page.items.filter(item => !watchedIds?.has(item.id))
        const picked = shuffled(pool).slice(0, DECK_SIZE)
        if (!picked.length) {
          setError('По этим фильтрам не нашлось фильмов. Попробуйте изменить настройки.')
          return
        }
        setDeck(picked)
      })
      .catch(() => {
        if (!controller.signal.aborted) setError('Не удалось собрать подборку для игры. Попробуйте ещё раз.')
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })

    return () => controller.abort()
  }, [round, settings.kind, settings.watched, settings.duration])

  const currentFilm = !loading && !done && !curtain ? deck[index] : undefined

  useEffect(() => {
    if (currentFilm && !matchMedia('(pointer: coarse)').matches) {
      swipeTarget.current?.focus({ preventScroll: true })
    }
  }, [currentFilm?.id, seat])

  const finishWithMatch = (matched: CatalogSummary[]) => {
    setMatches(matched)
    setDone(true)
  }

  const chooseWinner = (film: CatalogSummary) => {
    setSelected(film)
    recordGame({ id: 'vote', date: Date.now(), firstTry: matches.length === 1 }, owner)
  }

  const vote = (choice: 'yes' | 'skip') => {
    if (!currentFilm || loading || done || curtain) return

    if (seat === 1) {
      const nextLikes = choice === 'yes' ? [...firstLikes, currentFilm.id] : firstLikes
      setFirstLikes(nextLikes)
      if (index + 1 >= deck.length) {
        if (!nextLikes.length) {
          finishWithMatch([])
          return
        }
        setSeat(2)
        setIndex(0)
        setCurtain(true)
      } else {
        setIndex(index + 1)
      }
      return
    }

    const likedByFirst = firstLikes.includes(currentFilm.id)
    const nextMatches = choice === 'yes' && likedByFirst ? [...matches, currentFilm] : matches
    setMatches(nextMatches)
    if (index + 1 >= deck.length) {
      finishWithMatch(nextMatches)
      return
    }
    setIndex(index + 1)
  }

  const swipe = (event: PointerEvent<HTMLDivElement>) => {
    const start = swipeStart.current
    swipeStart.current = undefined
    if (!currentFilm || start === undefined || Math.abs(event.clientX - start) < 48) return
    vote(event.clientX > start ? 'yes' : 'skip')
  }

  const winner = selected
  const filmObj = currentFilm ? new Film(currentFilm) : null
  const currentPoster = filmObj ? posterUrl(filmObj) : ''

  return (
    <section
      className='choice-game'
      onKeyDown={event => {
        if (!currentFilm || event.repeat || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return
        if ((event.target as HTMLElement).closest('input,select,textarea')) return
        event.preventDefault()
        vote(event.key === 'ArrowRight' ? 'yes' : 'skip')
      }}
    >
      <button type='button' className='together-back' onClick={onBack}>
        <ArrowLeft size={15} aria-hidden='true' />К списку игр
      </button>
      <h1>Кино на двоих</h1>
      {settings.watched !== 'off' && <p>Исключаем просмотренное в текущем профиле. Выбор обоих игроков остаётся независимым.</p>}
      <div className='choice-room-bar'>
        <p className='choice-room-code'>На одном экране · Игрок {seat} из 2</p>
        <button type='button' className='workspace-muted-action' onClick={onExit}>
          Изменить настройки
        </button>
      </div>

      {loading ? (
        <p role='status'>Собираем подборку фильмов…</p>
      ) : error ? (
        <>
          <p role='alert'>{error}</p>
          <button type='button' className='workspace-primary' onClick={() => setRound(value => value + 1)}>
            Попробовать ещё раз
          </button>
        </>
      ) : curtain ? (
        <div className='choice-curtain'>
          <h2>Передайте устройство игроку 2</h2>
          <p>
            Игрок 1 закончил выбор. Теперь игрок 2 оценивает всю подборку, не зная ответов первого. В конце откроются общие варианты.
          </p>
          <button type='button' className='workspace-primary' onClick={() => setCurtain(false)}>
            Я игрок 2 — начать
          </button>
        </div>
      ) : done ? (
        !winner && matches.length ? (
          <div className='choice-final-stage'>
            <span className='choice-stage-label'>ФИНАЛ · {matches.length} совпадений</span>
            <h2>Ваш общий шорт-лист</h2>
            <p>Вы оба выбрали эти тайтлы. Обсудите варианты и решите, что посмотреть.</p>
            <div className='choice-candidates' data-count={matches.length}>
              {matches.map(film=><button type='button' className='choice-film' key={film.id} onClick={()=>chooseWinner(film)}>
                <span className='choice-poster'>{posterUrl(new Film(film))?<img src={posterUrl(new Film(film))} alt=''/>:<FilmIcon aria-hidden='true'/>}</span>
                <strong>{film.title}</strong><span>Выбрать</span>
              </button>)}
            </div>
            {matches.length>1&&<button type='button' className='workspace-muted-action' onClick={()=>chooseWinner(matches[Math.floor(Math.random()*matches.length)])}>Довериться случайности</button>}
            <button type='button' className='workspace-muted-action' onClick={()=>setRound(value=>value+1)}>Новая подборка</button>
          </div>
        ) : winner ? (
          <>
            <p role='status'>Ваш финальный выбор</p>
            <button type='button' className='choice-film choice-winner' onClick={() => openFilm(new Film(winner))}>
              <span className='choice-poster'>
                {posterUrl(new Film(winner)) ? <img src={posterUrl(new Film(winner))} alt='' /> : <FilmIcon aria-hidden='true' />}
              </span>
              <strong>{winner.title}</strong>
              <span>Открыть карточку</span>
            </button>
            <div className='choice-winner-actions'>
              <button type='button' className='workspace-primary' onClick={() => openFilm(new Film(winner), true)}>
                <Play size={17} aria-hidden='true' /> Смотреть
              </button>
              <button type='button' className='workspace-muted-action' onClick={() => setRound(value => value + 1)}>
                <RotateCcw size={15} aria-hidden='true' /> Ещё раунд
              </button>
              <button type='button' className='workspace-muted-action' onClick={() => useWorkspace.getState().openInvite(new Film(winner))}>
                Позвать друга
              </button>
            </div>
          </>
        ) : (
          <div className='choice-curtain'>
            <h2>В этой пачке совпадений не нашлось</h2>
            <p>Попробуйте новую случайную подборку из 10 фильмов — у каждого будет новый набор.</p>
            <button type='button' className='workspace-primary' onClick={() => setRound(value => value + 1)}>
              <RotateCcw size={16} aria-hidden='true' /> Новая пачка фильмов
            </button>
          </div>
        )
      ) : filmObj ? (
        <>
          <div className='choice-local-progress'>
            <span>Ход игрока {seat} · карточка {index + 1} из {deck.length}</span>
            <span>Свайп или клавиши ← / →</span>
          </div>
          <progress className='choice-stage-progress' max={deck.length} value={index+1} aria-label='Прогресс просмотра карточек'/>
          <div
            key={`${seat}:${index}`}
            className='choice-swiper'
            tabIndex={0}
            ref={swipeTarget}
            onPointerDown={event => {
              if (event.pointerType === 'touch' || event.pointerType === 'pen') {
                swipeStart.current = event.clientX
                event.currentTarget.setPointerCapture(event.pointerId)
              }
            }}
            onPointerUp={swipe}
            onPointerCancel={() => { swipeStart.current = undefined }}
          >
            <span className='choice-poster'>
              {currentPoster ? <img src={currentPoster} alt='' decoding='async' /> : <FilmIcon aria-hidden='true' />}
            </span>
            <strong>{filmObj.title}</strong>
            <span className='choice-swiper-meta'>
              {[filmObj.year || '', kindNames[filmObj.kind], ...(filmObj.genres ?? []).slice(0, 2).map(genre => genreNames[genre] ?? genre)]
                .filter(Boolean)
                .join(' · ')}
            </span>
          </div>
          <div className='choice-options choice-vote-actions'>
            <button type='button' className='choice-vote-skip' onClick={() => vote('skip')}>
              Пропустить ←
            </button>
            <button type='button' className='choice-vote-yes' onClick={() => vote('yes')}>
              Смотрим →
            </button>
          </div>
        </>
      ) : null}
    </section>
  )
}

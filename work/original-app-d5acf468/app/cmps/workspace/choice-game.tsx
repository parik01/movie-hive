import { useEffect, useState } from 'react'
import { ArrowLeft, Check, Dices, Film as FilmIcon } from 'lucide-react'
import { chainSteps, choiceGames, genres, moods, vetoes, type ChoiceMode, type ChoiceState } from '../../../choice-games'
import { useLibrary } from '@/store/library'
import { useWorkspace } from '@/store/workspace'
import { Film } from '@/vf/utils/films'
import { posterUrl } from '@/utils/film-presentation'
import { loadCatalogPage, type CatalogSummary } from '../views/film/view/local-catalog'
import './choice-game.css'

async function roomRequest(player: string, code: string, action?: string, data?: object, signal?: AbortSignal) {
  const query = new URLSearchParams({ code, action: action ?? '' })
  const response = await fetch(`/api/choice-room?${query}`, {
    method: action ? 'POST' : 'GET', signal,
    headers: { 'X-Room-Player': player, 'Content-Type': 'application/json' },
    body: action ? JSON.stringify(data ?? {}) : undefined,
  })
  if (!response.headers.get('Content-Type')?.includes('application/json')) throw new Error('Сервер игры недоступен.')
  const state = await response.json()
  if (!response.ok) throw new Error(state.error ?? 'Комната недоступна.')
  return state as ChoiceState
}

function usePlayer() {
  const key = 'choice-room-player'
  const player = sessionStorage.getItem(key) ?? crypto.randomUUID()
  sessionStorage.setItem(key, player)
  return player
}

function FilmTile({ film, description }: { film: CatalogSummary; description?: string }) {
  const [broken, setBroken] = useState(false)
  const poster = posterUrl(new Film(film))
  return <>
    <span className='choice-poster'>
      {poster && !broken ? <img src={poster} alt='' loading='lazy' onError={() => setBroken(true)} />
        : <><FilmIcon aria-hidden='true' /><span>Без постера</span></>}
    </span>
    <strong>{film.title}</strong>
    {description && <span className='choice-plot'>{description}</span>}
  </>
}

type Send = (action: string, values?: object) => void

function Setup({ mode, send, busy, questions }: { mode: ChoiceMode; send: Send; busy: boolean; questions: ChoiceState['vetoQuestions'] }) {
  const [picked, setPicked] = useState<string[]>([])
  const [mood, setMood] = useState('')
  const [query, setQuery] = useState('')
  const [nominations, setNominations] = useState<CatalogSummary[]>([])
  const [results, setResults] = useState<CatalogSummary[]>([])
  const [searchError, setSearchError] = useState(false)
  useEffect(() => {
    if (mode !== 'envelopes' || query.trim().length < 2) return
    const controller = new AbortController()
    const timer = setTimeout(() => {
      loadCatalogPage({ query: query.trim(), kind: 'movie', genre: '', actor: '', director: '', pageNumber: 1 }, controller.signal)
        .then(page => setResults(page.items.slice(0, 10)))
        .catch(() => { if (!controller.signal.aborted) setSearchError(true) })
    }, 250)
    return () => { clearTimeout(timer); controller.abort() }
  }, [mode, query])

  if (mode === 'envelopes') return <>
    <h2>Предложите три фильма</h2>
    <label className='choice-label'>Найти в каталоге
      <input value={query} disabled={busy || nominations.length >= 3} onChange={event => {
        setSearchError(false); setResults([]); setQuery(event.target.value)
      }} placeholder='Название фильма' />
    </label>
    {searchError && <p role='alert'>Поиск недоступен. Повторите запрос.</p>}
    <ul className='choice-search'>
      {results.filter(film => !nominations.some(item => item.id === film.id)).map(film => <li key={film.id}>
        <button type='button' disabled={busy || nominations.length >= 3} onClick={() => {
          setNominations([...nominations, film]); setQuery(''); setResults([])
        }}>{film.title} {film.release_year ? `(${film.release_year})` : ''}</button>
      </li>)}
    </ul>
    <div className='choice-options'>
      {nominations.map(film => <button type='button' disabled={busy} key={film.id} onClick={() => setNominations(nominations.filter(item => item.id !== film.id))}
        aria-label={`Убрать ${film.title}`}>{film.title} ×</button>)}
    </div>
    <button className='workspace-primary' disabled={busy || nominations.length !== 3} onClick={() => send('submit', { ids: nominations.map(film => film.id) })}>
      Подтвердить · {nominations.length} из 3
    </button>
  </>

  const isVeto = mode === 'veto'
  return <form className='choice-form' onSubmit={event => {
    event.preventDefault()
    const watched = Object.entries(useLibrary.getState().films).flatMap(([id, item]) => item.watched ? [Number(id)] : [])
    send('submit', { vetoes: isVeto ? picked : [], genres: isVeto ? [] : picked, mood, watched: isVeto ? watched : [] })
  }}>
    <h2>{isVeto ? 'На какие вопросы ответите «да»?' : 'Какого кино хочется?'}</h2>
    {isVeto && <p>Выберите до трёх запретов или сразу подтвердите выбор.</p>}
    {!isVeto && <h3>Жанр</h3>}
    <div className='choice-options' role='group' aria-label={isVeto ? 'Запреты' : 'Жанры'}>
      {!isVeto && <button type='button' aria-pressed={!picked.length} disabled={busy} onClick={() => setPicked([])}>
        {!picked.length && <Check size={15} aria-hidden='true' />}Любой
      </button>}
      {(isVeto ? questions?.flatMap(question => vetoes.filter(([key]) => key === question)) ?? [] : genres).map(([key, label]) => <button type='button' key={key} aria-pressed={picked.includes(key)}
        disabled={busy || (picked.length >= 3 && !picked.includes(key))}
        onClick={() => setPicked(picked.includes(key) ? picked.filter(item => item !== key) : [...picked, key])}>
        {picked.includes(key) && <Check size={15} aria-hidden='true' />}{label}
      </button>)}
    </div>
    {!isVeto && <>
      <h3>Настроение</h3>
      <div className='choice-options' role='group' aria-label='Настроение'>
        {[['', 'Любое'], ...moods].map(([key, label]) => <button type='button' key={key} aria-pressed={mood === key}
          disabled={busy} onClick={() => setMood(key)}>
          {mood === key && <Check size={15} aria-hidden='true' />}{label}
        </button>)}
      </div>
    </>}
    <button className='workspace-primary' disabled={busy}>Подтвердить</button>
  </form>
}

export function ChoiceGame({ mode, onBack }: { mode: ChoiceMode; onBack: () => void }) {
  const [player] = useState(usePlayer)
  const [room, setRoom] = useState<ChoiceState>()
  const [joinCode, setJoinCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [offline, setOffline] = useState(false)
  const openFilm = useWorkspace(state => state.openFilm)
  const code = room?.code

  useEffect(() => {
    if (!code || busy) return
    const controller = new AbortController()
    let timer: ReturnType<typeof setTimeout>
    async function poll() {
      try {
        const next = await roomRequest(player, code!, undefined, undefined, controller.signal)
        if (!controller.signal.aborted) { setRoom(next); setOffline(false) }
      } catch {
        if (!controller.signal.aborted) setOffline(true)
      } finally {
        if (!controller.signal.aborted) timer = setTimeout(poll, 1100)
      }
    }
    timer = setTimeout(poll, 750)
    return () => { clearTimeout(timer); controller.abort() }
  }, [code, busy, player])

  const send: Send = async (action, values = {}) => {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const next = await roomRequest(player, code ?? (action === 'join' ? joinCode.trim().toUpperCase() : ''), action, { mode, revision: room?.revision, ...values })
      setRoom(next)
      setOffline(false)
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Комната недоступна.') }
    finally { setBusy(false) }
  }

  const locked = busy || offline
  const step = room && chainSteps[room.step]
  const winner = room?.winner

  return <section className='choice-game'>
    <button type='button' className='together-back' onClick={onBack}><ArrowLeft size={15} />К списку игр</button>
    <h1>{choiceGames[mode].title}</h1>
    {!room ? <>
      <p>{choiceGames[mode].description}</p>
      <div className='choice-lobby'>
        <button className='workspace-primary' disabled={busy} onClick={() => send('create')}>Создать комнату</button>
        <button className='workspace-muted-action' type='button' disabled={busy} onClick={() => send('practice')}>Попробовать одному</button>
        <form onSubmit={event => { event.preventDefault(); send('join') }}>
          <label className='choice-label'>Код комнаты<input value={joinCode} maxLength={8} onChange={event => setJoinCode(event.target.value.toUpperCase())} placeholder='8 символов' /></label>
          <button type='submit' disabled={busy || !/^[0-9A-F]{8}$/.test(joinCode)}>Войти</button>
        </form>
      </div>
    </> : <>
      <p className='choice-room-code'>{room.practice ? 'Пробная игра · автоматический напарник' : <>Код комнаты <strong>{room.code}</strong> · {room.players} из 2 игроков</>}</p>
      {room.players < 2 ? <p role='status'>Отправьте код второму игроку. Он сможет войти через меню этой игры.</p> : <>
        {room.notice && <p role='status'>{room.notice}</p>}
        {!!room.roll && <p role='status'>На кубике выпало {room.roll}. Выбран вариант {room.roll <= 3 ? 1 : 2}.</p>}
        {!!room.matches?.length && <p>Совпали пожелания · {room.matches.join(' · ')}</p>}
        {room.phase === 'done' && winner && <>
          <button className='choice-film choice-winner' onClick={() => openFilm(new Film(winner))}>
            <FilmTile film={winner} /><span>Открыть карточку</span>
          </button>
          <button type='button' className='workspace-muted-action' onClick={() => useWorkspace.getState().openInvite(new Film(winner))}>Позвать друга</button>
        </>}
        {room.phase === 'setup' && (room.submitted ? <p role='status'>Выбор принят. Ждём второго игрока.</p> :
          <Setup key={room.revision} mode={mode} send={send} busy={locked} questions={room.vetoQuestions} />)}
        {room.phase === 'relax' && <button className='workspace-primary' disabled={locked} onClick={() => send('relax')}>
          {mode === 'chain' ? 'Убрать последнее условие' : 'Изменить условия'}
        </button>}
        {mode === 'chain' && room.filters.length > 0 && <ul className='choice-chain'>
          {room.filters.map((value, i) => <li key={i}>{chainSteps[i][0]} · {chainSteps[i][1].find(([key]) => key === value)?.[1] ?? 'Без ограничения'}</li>)}
        </ul>}
        {mode === 'chain' && room.phase === 'turn' && step && <>
          <h2>{step[0]}</h2>
          <p role='status'>Ход {room.step + 1} из {chainSteps.length} · {room.mine ? 'Ваш ход' : 'Ход второго игрока'}</p>
          <div className='choice-options'>{[['', 'Без ограничения'], ...step[1]].map(([value, label]) => <button key={value} disabled={locked || !room.mine}
            onClick={() => send('turn', { value })}>{label}</button>)}</div>
        </>}
        {mode === 'elimination' && room.phase === 'turn' && <p role='status'>{room.mine ? 'Вычеркните один фильм' : 'Ход второго игрока'}</p>}
        {room.phase === 'vote' && <p role='status'>{room.submitted ? 'Выбор принят. Ждём второго игрока.' : mode === 'veto' ? 'Примите фильм или используйте вето.' : 'Выберите один вариант. Совпадение определит фильм.'}</p>}
        {room.phase === 'showdown' && <p role='status'>Остались два выбранных сюжета. Кубик решит, что смотреть.</p>}
        {room.options.length > 0 && <div className='choice-candidates' data-count={room.options.length} data-game={mode} data-phase={room.phase}>
          {room.options.map(option => <button key={option.film?.id ?? option.key} className={option.film ? 'choice-film' : mode === 'envelopes' ? 'choice-secret choice-reel' : 'choice-secret'}
            disabled={locked || room.phase === 'showdown' || (room.phase === 'turn' ? !room.mine : room.submitted)} onClick={() => send(room.phase === 'turn' ? 'turn' : 'pick', { key: option.key })}>
            {option.film ? <FilmTile film={option.film} description={mode === 'elimination' ? option.description ?? 'Описание на русском пока недоступно.' : undefined} />
              : mode === 'envelopes' ? <><span className='choice-reel-disc' aria-hidden='true' />Кинобобина {option.key + 1}</>
              : <><strong>Сюжет {option.key + 1}</strong><span>{option.description}</span></>}
            {room.phase === 'turn' && <span>Вычеркнуть</span>}
          </button>)}
        </div>}
        {room.phase === 'showdown' && <button className='workspace-primary' disabled={locked} onClick={() => send('roll')}><Dices size={17} aria-hidden='true' /> Бросить кубик</button>}
        {room.phase === 'vote' && room.canVeto && <button className='workspace-muted-action' disabled={locked} onClick={() => send('veto')}>Отклонить фильм · одно вето</button>}
      </>}
    </>}
    {offline && <p role='status'>Связь с комнатой потеряна. Пробуем подключиться снова.</p>}
    {error && <p role='alert'>{error}</p>}
  </section>
}

import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { ArrowLeft, Check, Dices, Disc3, Film as FilmIcon, Play } from 'lucide-react'
import { chainSteps, choiceGames, defaultRoomSettings, genres, groupGames, moods, reactions, sharedScreenGames, vetoes,
  type ChoiceMode, type ChoiceState, type RoomSettings } from '../../../choice-games'
import { useLibrary } from '@/store/library'
import { useAccount } from '@/store/account-state'
import { useWorkspace } from '@/store/workspace'
import { Film } from '@/vf/utils/films'
import { posterUrl } from '@/utils/film-presentation'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/cmps/ui/select'
import { loadCatalogPage, lookupCatalog, type CatalogSummary } from '../views/film/view/local-catalog'
import { LocalVoteSession } from './local-vote-session'
import { hasLocalRoom,localChoiceRequest } from './local-choice-room'
import './choice-game.css'

class RoomError extends Error {
  constructor(message: string, readonly status: number) { super(message) }
}

async function roomRequest(player: string, code: string, action?: string, data?: object, signal?: AbortSignal, token?: string) {
  if(action==='practice'||(action==='create'&&(data as {local?:boolean})?.local===true)||hasLocalRoom(code))return localChoiceRequest(player,code,action,data,signal)
  const query = new URLSearchParams({ code, action: action ?? '' })
  const response = await fetch(`/api/choice-room?${query}`, {
    method: action ? 'POST' : 'GET', signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(12_000)]) : AbortSignal.timeout(12_000),
    headers: { 'X-Room-Player': player, 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
    body: action ? JSON.stringify(data ?? {}) : undefined,
  })
  if (!response.headers.get('Content-Type')?.includes('application/json')) throw new Error('Сервер игры недоступен.')
  const state = await response.json()
  if (!response.ok) throw new RoomError(state.error ?? 'Комната недоступна.', response.status)
  return state as ChoiceState
}

function getPlayerId() {
  const key = 'choice-room-player'
  try {const player=sessionStorage.getItem(key)??crypto.randomUUID();sessionStorage.setItem(key,player);return player} catch {return crypto.randomUUID()}
}

function roomUrl(mode: ChoiceMode, code: string) {
  return `/together?${new URLSearchParams({ game: mode, room: code })}`
}

export async function inviteSettings(code: string): Promise<{ mode: ChoiceMode; settings: RoomSettings }> {
  const response = await fetch(`/api/choice-room?${new URLSearchParams({ code, info: '1' })}`, {
    headers: { 'X-Room-Player': getPlayerId() }, signal: AbortSignal.timeout(8000),
  })
  if (response.status===404) throw new RoomError('Комната закрыта или срок приглашения истёк.',404)
  if (!response.ok || !response.headers.get('Content-Type')?.includes('application/json')) throw new RoomError('Не удалось проверить комнату. Проверьте связь и повторите.',response.status)
  return await response.json()
}

function localPreferences(settings: RoomSettings, mode: ChoiceMode) {
  const { films, collections } = useLibrary.getState()
  const entries = Object.entries(films)
  const extras = mode === 'vote' ? {
    taste: [...new Map([...collections.flatMap(collection => collection.films.map(id => [id, 1] as const)),
      ...entries.flatMap(([id, entry]) => {
        const weight = entry.favorite ? 5 : (entry.rating ?? 0) >= 4 ? entry.rating! : entry.watchlist ? 2 : 0
        return weight ? [[Number(id), weight] as const] : []
      })])].sort((a, b) => b[1] - a[1]).slice(0, 256),
  } : {}
  return { ...extras, ...((settings.watched !== 'off' || mode === 'veto') && {
    watched: entries.flatMap(([id, entry]) => entry.watched ? [Number(id)] : []).slice(0, 10_000),
  }) }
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

function GameSelect({ label, value, options, onChange, disabled }: {
  label: string; value: string; options: readonly (readonly [string, string])[]; onChange: (value: string) => void; disabled: boolean
}) {
  return <div className='choice-setting'><span>{label}</span>
    <Select value={value || '__all'} onValueChange={value => onChange(value === '__all' ? '' : value)} disabled={disabled}>
      <SelectTrigger className='workspace-genre-trigger' aria-label={label}><SelectValue /></SelectTrigger>
      <SelectContent className='workspace-genre-menu cinema-game-menu'>
        {options.map(([value, name]) => <SelectItem value={value || '__all'} key={value}>{name}</SelectItem>)}
      </SelectContent>
    </Select>
  </div>
}

function TournamentBracket({ bracket }: { bracket: NonNullable<ChoiceState['bracket']> }) {
  const columns = [
    { name: 'Четвертьфинал', items: bracket.entrants, size: 8 },
    { name: 'Полуфинал', items: bracket.winners.slice(0, 4), size: 4 },
    { name: 'Финал', items: bracket.winners.slice(4, 6), size: 2 },
    { name: 'Победитель', items: bracket.winners.slice(6), size: 1 },
  ]
  return <section className='choice-bracket' aria-label='Сетка турнира'>
    <h2>{columns[bracket.round - 1].name} · Пара {bracket.match}</h2>
    <div className='choice-bracket-columns'>{columns.map(({ name, items, size }) => <div key={name}>
      <h3>{name}</h3>
      <ol>{Array.from({ length: size }, (_, index) => <li key={index}>{items[index]?.title ?? '—'}</li>)}</ol>
    </div>)}</div>
  </section>
}

function Setup({ mode, send, busy, questions, settings, local }: {
  mode: ChoiceMode; send: Send; busy: boolean; questions: ChoiceState['vetoQuestions']; settings: RoomSettings; local: boolean
}) {
  const [picked, setPicked] = useState<string[]>([])
  const [mood, setMood] = useState('')
  const [query, setQuery] = useState('')
  const [nominations, setNominations] = useState<CatalogSummary[]>([])
  const [results, setResults] = useState<CatalogSummary[]>([])
  const [searchError, setSearchError] = useState(false)
  const [saved, setSaved] = useState<CatalogSummary[]>()
  const nominate = mode === 'envelopes' || mode === 'tournament' && settings.tournamentSource === 'nominations'
  const limit = mode === 'tournament' ? 4 : 3
  const compatible = (item: CatalogSummary) => settings.kind === 'all' || new Film(item).kind === settings.kind
  useEffect(() => {
    if (!nominate || query.trim().length < 2) return
    const controller = new AbortController()
    const timer = setTimeout(() => {
      loadCatalogPage({ query: query.trim(), kind: settings.kind, genre: '', actor: '', director: '', pageNumber: 1 }, controller.signal)
        .then(page => { if (!controller.signal.aborted) setResults(page.items.slice(0, 10)) })
        .catch(() => { if (!controller.signal.aborted) setSearchError(true) })
    }, 250)
    return () => { clearTimeout(timer); controller.abort() }
  }, [nominate, query, settings.kind])

  const openSaved = async () => {
    if (saved) { setSaved(undefined); return }
    const entries = Object.entries(useLibrary.getState().films).filter(([, entry]) => entry.watchlist).slice(0, 48)
    const known = entries.flatMap(([id, entry]) => entry.details?.title ? [{ ...entry.details, id: Number(id), title: String(entry.details.title) }] : [])
    const missing = entries.filter(([, entry]) => !entry.details?.title).map(([id]) => id)
    try {
      const fetched = missing.length ? await lookupCatalog(missing.join(','), AbortSignal.timeout(7000)) : []
      setSaved([...known, ...fetched].filter(compatible))
    } catch { setSaved(known.filter(compatible)) }
  }

  if (mode === 'shelves' || mode === 'tournament' && settings.tournamentSource === 'shelves') {
    const favorites = mode === 'shelves' && settings.shelfMode === 'favorites'
    return <>
      <p>{favorites ? 'Напарник увидит только предложенные любимые тайтлы, которые он ещё не смотрел.' :
        'В комнате появятся только совпавшие тайтлы. Полные списки останутся скрытыми.'}</p>
      <button className='workspace-primary' disabled={busy} onClick={() => {
        const entries = Object.entries(useLibrary.getState().films)
        send('submit', { consent: true, ids: entries.filter(([, entry]) => favorites ? entry.favorite || entry.rating === 5 : entry.watchlist).map(([id]) => Number(id)).slice(0, 10_000),
          watched: favorites ? entries.filter(([, entry]) => entry.watched).map(([id]) => Number(id)).slice(0, 10_000) : [] })
      }}>{favorites ? 'Предложить любимые' : 'Сравнить «Хочу посмотреть»'}</button>
    </>
  }

  if (nominate) return <>
    <h2>{mode === 'tournament' ? 'Предложите четыре тайтла' : 'Предложите три тайтла'}</h2>
    <label className='choice-label'>Найти в каталоге
      <input value={query} disabled={busy || nominations.length >= limit} onChange={event => {
        setSearchError(false); setResults([]); setQuery(event.target.value)
      }} placeholder='Название фильма' />
    </label>
    {!local && <button type='button' className='workspace-muted-action' aria-expanded={!!saved} onClick={() => void openSaved()}>Мой список «Хочу посмотреть»</button>}
    {saved && !saved.length && <p>В списке пока нет подходящих тайтлов</p>}
    {searchError && <p role='alert'>Поиск недоступен. Повторите запрос.</p>}
    <ul className='choice-search'>
      {(query.trim() ? results : saved ?? []).filter(film => !nominations.some(item => item.id === film.id)).map(film => <li key={film.id}>
        <button type='button' disabled={busy || nominations.length >= limit} onClick={() => {
          setNominations([...nominations, film]); setQuery(''); setResults([])
        }}>{film.title} {film.release_year ? `(${film.release_year})` : ''}</button>
      </li>)}
    </ul>
    <div className='choice-options'>
      {nominations.map(film => <button type='button' disabled={busy} key={film.id} onClick={() => setNominations(nominations.filter(item => item.id !== film.id))}
        aria-label={`Убрать ${film.title}`}>{film.title} ×</button>)}
    </div>
    <button className='workspace-primary' disabled={busy || nominations.length !== limit} onClick={() => send('submit', { ids: nominations.map(film => film.id) })}>
      Подтвердить · {nominations.length} из {limit}
    </button>
  </>

  const isVeto = mode === 'veto'
  return <form className='choice-form' onSubmit={event => {
    event.preventDefault()
    const watched = Object.entries(useLibrary.getState().films).flatMap(([id, item]) => item.watched ? [Number(id)] : []).slice(0, 10_000)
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

export function ChoiceGame({ mode, inviteCode = '', onBack }: { mode: ChoiceMode; inviteCode?: string; onBack: () => void }) {
  const [player] = useState(getPlayerId)
  const [room, setRoom] = useState<ChoiceState>()
  const [revealed, setRevealed] = useState('')
  const joinCode = inviteCode
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [offline, setOffline] = useState(false)
  const [inviteStatus, setInviteStatus] = useState('')
  const [settings, setSettings] = useState(defaultRoomSettings)
  const [format,setFormat]=useState<'solo'|'local'|'online'|undefined>(inviteCode||mode==='shelves'?'online':undefined)
  const [restoreAttempt,setRestoreAttempt]=useState(0)
  const [pollAttempt,setPollAttempt]=useState(0)
  const [curtain, setCurtain] = useState(false)
  const [localVote, setLocalVote] = useState(false)
  const [restoring, setRestoring] = useState(!!inviteCode)
  const pending = useRef(false)
  const swipeStart = useRef<number>(undefined)
  const swipeTarget = useRef<HTMLDivElement>(null)
  const [invitePreferences, setInvitePreferences] = useState<RoomSettings>()
  const openFilm = useWorkspace(state => state.openFilm)
  const owner = useAccount(state => state.userId)
  const accountReady=useAccount(state=>state.ready)
  const resultOwner=useRef<{id:string|null}|undefined>(undefined)
  const storedResultOwner=useRef<{id:string|null}|undefined>(undefined)
  useEffect(()=>{
    try{const saved=JSON.parse(sessionStorage.getItem('movie-hive-active-room')??'null');if(saved?.code===inviteCode&&('ownerId' in saved))storedResultOwner.current={id:saved.ownerId}}
    catch{}
  },[inviteCode])
  useEffect(()=>{if(accountReady&&!resultOwner.current)resultOwner.current=storedResultOwner.current??{id:owner}},[owner,accountReady])
  const recordGame = useLibrary(state => state.recordGame)
  const code = room?.code

  useEffect(() => {
    if (!inviteCode) return
    const controller = new AbortController()
    setRestoring(true);setError('');setInvitePreferences(undefined)
    roomRequest(player, inviteCode, undefined, undefined, controller.signal)
      .then(next => {
        if (controller.signal.aborted) return
        setRoom(next);setSettings(next.settings);setOffline(false)
        if(!next.local&&!next.practice)try{sessionStorage.setItem('movie-hive-active-room',JSON.stringify({mode,code:next.code,...(resultOwner.current&&{ownerId:resultOwner.current.id})}))}catch{}
        setCurtain(next.local && next.phase !== 'done')
      })
      .catch(async error => {
        if (controller.signal.aborted) return
        if (error instanceof RoomError && error.status === 404) {
          try {
            const invite = await inviteSettings(inviteCode)
            if (!controller.signal.aborted && invite.mode === mode) {setInvitePreferences(invite.settings); setSettings(invite.settings);setFormat('online')}
          } catch (error) { if (!controller.signal.aborted) {setError(error instanceof Error?error.message:'Не удалось проверить комнату. Попробуйте ещё раз.');if(error instanceof RoomError&&error.status===404)try{const saved=JSON.parse(sessionStorage.getItem('movie-hive-active-room')??'null');if(saved?.code===inviteCode)sessionStorage.removeItem('movie-hive-active-room')}catch{}} }
        } else setError('Не удалось восстановить комнату. Попробуйте войти по коду.')
      })
      .finally(() => { if (!controller.signal.aborted) setRestoring(false) })
    return () => controller.abort()
  }, [inviteCode, mode, player, restoreAttempt])

  useEffect(() => {
    if (room?.result && accountReady && resultOwner.current?.id===owner && !room.local && !room.practice) recordGame(room.result, owner)
  }, [room?.result?.id, recordGame, owner, accountReady])

  useEffect(() => {
    if (!code || busy || room?.local || room?.practice) return
    const controller = new AbortController()
    let timer: ReturnType<typeof setTimeout>
    let inFlight = false
    let failures = 0
    async function poll() {
      if (controller.signal.aborted || document.hidden || navigator.onLine === false || inFlight) return
      clearTimeout(timer)
      inFlight = true
      try {
        const next = await roomRequest(player, code!, undefined, undefined, controller.signal)
        if (!controller.signal.aborted) {
          failures = 0
          setRoom(current => !current || next.revision >= current.revision ? next : current)
          setOffline(false)
        }
      } catch (error) {
        if (controller.signal.aborted) return
        failures++
        if (error instanceof RoomError && error.status === 404) {
          setRoom(undefined)
          try { sessionStorage.removeItem('movie-hive-active-room') } catch {}
          setError('Комната закрыта или срок её действия истёк.')
        } else setOffline(true)
      } finally {
        inFlight = false
        if (!controller.signal.aborted && !document.hidden && navigator.onLine)
          timer = setTimeout(poll, failures ? Math.min(15_000, 1100 * 2 ** Math.min(failures, 4)) : room?.phase === 'done' ? 5000 : room?.phase === 'setup' && room.submitted ? 2500 : 1100)
      }
    }
    const wake = () => { clearTimeout(timer); if(navigator.onLine===false){setOffline(true);return} void poll() }
    document.addEventListener('visibilitychange', wake)
    window.addEventListener('online', wake)
    window.addEventListener('offline', wake)
    timer = setTimeout(poll, 750)
    return () => {
      clearTimeout(timer); controller.abort()
      document.removeEventListener('visibilitychange', wake)
      window.removeEventListener('online', wake)
      window.removeEventListener('offline', wake)
    }
  }, [code, busy, player, room?.local, room?.phase, room?.submitted,pollAttempt])

  const send: Send = async (action, values = {}) => {
    if (pending.current) return
    pending.current = true
    setBusy(true)
    setError('')
    try {
      const starting = action === 'create' || action === 'practice' || action === 'join'
      const requestedCode = joinCode.trim().toUpperCase()
      const invite = action === 'join' ? await inviteSettings(requestedCode) : undefined
      if (invite && invite.mode !== mode) throw new Error('Этот код относится к другой игре.')
      const activeSettings = invite?.settings ?? settings
      if(starting)resultOwner.current={id:owner}
      const needsAccount = starting && (mode === 'shelves' || mode === 'tournament' && activeSettings.tournamentSource === 'shelves')
      const token = needsAccount && owner ? (await (await import('@/store/account')).accountClient?.auth.getSession())?.data.session?.access_token : undefined
      const next = await roomRequest(player, code ?? (action === 'join' ? requestedCode : ''), action, {
        mode, revision: room?.revision, seat: room?.seat, settings: activeSettings,
        ...(starting && localPreferences(activeSettings, mode)), ...values,
      }, AbortSignal.timeout(10000), token)
      if (action === 'leave') { try { sessionStorage.removeItem('movie-hive-active-room') } catch {}; onBack(); return }
      setRoom(next);setSettings(next.settings)
      if (starting && !next.local && !next.practice) {
        history.replaceState(history.state, '', roomUrl(mode, next.code))
        try { sessionStorage.setItem('movie-hive-active-room', JSON.stringify({ mode, code: next.code, ownerId: owner })) } catch {}
      }
      if (next.local && next.phase !== 'done' && (next.seat !== room?.seat || action === 'restart')) setCurtain(true)
      setOffline(false)
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Комната недоступна.') }
    finally { pending.current = false; setBusy(false) }
  }

  const locked = busy || offline || curtain
  const step = room && chainSteps[room.step]
  const winner = room?.winner
  const revealKey = room?.phase==='done'&&winner ? room.code+':'+room.revision+':'+winner.id : ''
  const isRevealed = !!revealKey&&revealed===revealKey
  const canVote = mode === 'vote' && room?.phase === 'vote' && !room.voteFinal && !room.submitted && !locked
  const stage = !room ? '' : room.phase==='done' ? 'Финал' : room.phase==='setup' ? 'Подготовка' : room.phase==='showdown' ? 'Решающий бросок' : room.phase==='relax' ? 'Новые условия' : mode==='tournament'&&room.bracket ? ['','Четвертьфинал','Полуфинал','Финал'][room.bracket.round] : mode==='vote'&&room.voteFinal ? 'Финальное голосование' : mode==='vote' ? 'Скрытое голосование' : room.phase==='turn' ? 'По очереди' : room.options.length===2 ? 'Два финалиста' : 'Отбор кандидатов'
  const progress = room?.phase==='done'?100:mode==='chain'&&room?.phase==='turn'?Math.round(room.step/chainSteps.length*100):mode==='elimination'&&room?.phase==='turn'?Math.max(0,Math.round((8-room.options.length)/7*100)):mode==='vote'&&room?.voteRound?Math.min(100,room.voteRound/5*100):mode==='tournament'&&room?.bracket?Math.round(room.bracket.winners.length/7*100):undefined
  const swipe = (event: PointerEvent<HTMLDivElement>) => {
    const start = swipeStart.current
    swipeStart.current = undefined
    if (!canVote || start === undefined || Math.abs(event.clientX - start) < 48) return
    send('vote', { value: event.clientX > start ? 'yes' : 'skip' })
  }
  const setOption = <Key extends keyof RoomSettings,>(key: Key, value: RoomSettings[Key]) => setSettings(old => ({ ...old, [key]: value }))
  const userNeeded = mode === 'shelves' || mode === 'tournament' && settings.tournamentSource === 'shelves'
  useEffect(() => {
    if (mode === 'vote' && room?.phase === 'vote' && !matchMedia('(pointer: coarse)').matches) swipeTarget.current?.focus({ preventScroll: true })
  }, [mode, room?.phase, room?.options[0]?.film?.id])

  if (mode === 'vote' && localVote) return <LocalVoteSession settings={settings} onExit={() => setLocalVote(false)} onBack={onBack} />

  return <section className='choice-game' onKeyDown={event => {
    if (!canVote || event.repeat || !['ArrowLeft', 'ArrowRight'].includes(event.key) || (event.target as HTMLElement).closest('input,select,textarea')) return
    event.preventDefault()
    send('vote', { value: event.key === 'ArrowRight' ? 'yes' : 'skip' })
  }}>
    <button type='button' className='together-back' onClick={onBack}><ArrowLeft size={15} />К списку игр</button>
    <h1>{choiceGames[mode].title}</h1>
    {restoring ? <p role='status'>Восстанавливаем комнату…</p> : !room ? <>
      <p>{choiceGames[mode].description}</p>
      {inviteCode ? <div className='choice-invite-lobby'>
        <h2>Комната {inviteCode}</h2>
        {invitePreferences ? <>
          <p>Приглашение в игру «{choiceGames[mode].title}» · {invitePreferences.size} игрока.</p>
          {invitePreferences.watched!=='off'&&<small>Ваши отметки «Просмотрено» будут использованы только для отбора тайтлов.</small>}
          {(mode==='shelves'||mode==='tournament'&&invitePreferences.tournamentSource==='shelves')&&!owner&&<p>Для сравнения списков нужно войти в профиль.</p>}
          <button type='button' className='workspace-primary' disabled={busy||(mode==='shelves'||mode==='tournament'&&invitePreferences.tournamentSource==='shelves')&&!owner} onClick={()=>send('join')}>Войти в комнату</button>
        </>:<button type='button' className='workspace-primary' disabled={busy} onClick={()=>setRestoreAttempt(n=>n+1)}>Повторить подключение</button>}
      </div> : <div className='choice-lobby choice-lobby-new'>
        <fieldset className='choice-format-picker' disabled={busy}>
          <legend>Как будем играть?</legend>
          <div className='choice-format-options'>
            {([
              ['solo','Один','Автоматический напарник'],
              ['local','На одном экране','Два игрока по очереди'],
              ['online','Онлайн','Приглашение по ссылке или коду'],
            ] as const).filter(([id])=>id==='online'||mode!=='shelves'&&(id==='solo'||sharedScreenGames.includes(mode))).map(([id,title,description])=>
              <button type='button' key={id} aria-pressed={format===id} onClick={()=>{
                setFormat(id);setError('')
                setSettings(old=>({...old,...(id!=='online'&&{size:2,watched:old.watched==='everyone'?'any':old.watched,tournamentSource:old.tournamentSource==='shelves'?'genre':old.tournamentSource})}))
              }}><strong>{title}</strong><small>{description}</small></button>)}
          </div>
          {format&&<p className='choice-format-note'>{format==='solo'?'Игра с автоматическим напарником.':format==='local'?'Два игрока передают друг другу устройство.':'Каждый играет со своего устройства по приглашению.'}</p>}
        </fieldset>
        {!format?<p className='choice-lobby-hint'>Выберите формат, чтобы настроить игру.</p>:<>
        <fieldset className='choice-lobby-settings' disabled={busy}>
          <legend>Настройки игры</legend>
          {format==='online'&&groupGames.includes(mode) && <GameSelect label='Игроки' disabled={busy} value={String(settings.size)}
            options={['2','3','4','5','6'].map(value=>[value,value] as const)} onChange={value=>setOption('size',Number(value))}/>}
          <GameSelect label='Тайтлы' disabled={busy} value={settings.kind}
            options={[[ 'movie','Фильмы'],['tv','Сериалы'],['cartoon','Мультфильмы'],['anime','Аниме'],['all','Всё']]} onChange={value=>setOption('kind',value as RoomSettings['kind'])}/>
          {mode!=='shelves'&&!(mode==='tournament'&&settings.tournamentSource==='shelves')&&<>
            <GameSelect label='Просмотры' disabled={busy} value={settings.watched}
              options={format==='online'?[['off','Любые'],['any','Никто не смотрел'],['everyone','Хотя бы один не смотрел']]:[['off','Любые'],['any','Не смотрел в моём профиле']]} onChange={value=>setOption('watched',value as RoomSettings['watched'])}/>
            {format!=='online'&&settings.watched!=='off'&&<small>Учитывается библиотека этого устройства и аккаунта, не история второго человека.</small>}
          </>}
          <GameSelect label='Длительность' disabled={busy} value={settings.duration}
            options={[[ 'any','Любая'],['short','До 90 минут'],['evening','95–135 минут']]} onChange={value=>setOption('duration',value as RoomSettings['duration'])}/>
          {settings.duration!=='any'&&<small>Только тайтлы с известной длительностью. Для сериалов — на серию.</small>}
          {mode==='blind'&&<label><input type='checkbox' checked={settings.blindFrames} onChange={event=>setOption('blindFrames',event.target.checked)}/> Показывать кадры</label>}
          {mode==='shelves'&&<GameSelect label='Сравнить' disabled={busy} value={settings.shelfMode}
            options={[[ 'watchlist','Хочу посмотреть'],['favorites','Любимые и 5/5']]} onChange={value=>setOption('shelfMode',value as RoomSettings['shelfMode'])}/>}
          {mode==='tournament'&&<>
            <GameSelect label='Источник' disabled={busy} value={settings.tournamentSource}
              options={format==='online'?[['genre','Из каталога'],['nominations','Наши тайтлы'],['shelves','Общее «Хочу посмотреть»']]:[['genre','Из каталога'],['nominations','Наши тайтлы']]}
              onChange={value=>setSettings(old=>({...old,tournamentSource:value as RoomSettings['tournamentSource'],...(value==='shelves'&&{watched:'off'})}))}/>
            {settings.tournamentSource==='genre'&&<GameSelect label='Жанр' disabled={busy} value={settings.tournamentGenre} options={[['','Любой'],...genres]} onChange={value=>setOption('tournamentGenre',value)}/>}
          </>}
        </fieldset>
        <div className='choice-lobby-start'>
          {userNeeded&&!owner&&<p>Войдите в профиль, чтобы использовать личные списки.</p>}
          <button className='workspace-primary' disabled={busy||userNeeded&&!owner} type='button' onClick={()=>{
            if(format==='solo')send('practice')
            else if(format==='local')send('create',{local:true})
            else send('create')
          }}>{busy?'Подготавливаем…':format==='online'?'Создать комнату':'Начать игру'}</button>
          {format==='local'&&mode==='vote'&&settings.duration==='any'&&<button type='button' className='workspace-muted-action' disabled={busy} onClick={()=>setLocalVote(true)}>Быстрый выбор вдвоём без комнаты</button>}
          <small>{format==='online'?'После создания получите код и ссылку для друзей.':'Интернет нужен только для подбора тайтлов.'}</small>
        </div></>}
      </div>}
    </> : <>
      <p className='choice-room-code'>{room.local ? 'На одном экране' : room.practice ? 'Пробная игра · автоматический напарник' :
        <>Код комнаты <strong>{room.code}</strong> · {room.players} из {room.settings.size} игроков</>}</p>
      {!room.practice && !room.local && <button type='button' className='workspace-muted-action' disabled={busy} onClick={() => send('leave')}>Выйти из комнаты</button>}
      {room.previousWinner && <button type='button' className='workspace-muted-action' onClick={() => openFilm(new Film(room.previousWinner!))}>Прошлый выбор · {room.previousWinner.title}</button>}
      {room.players < room.settings.size ? <>
        <p role='status'>Отправьте приглашение остальным игрокам.</p>
        {!room.practice && !room.local && <button type='button' className='workspace-muted-action' onClick={async () => {
          try {
            await navigator.clipboard.writeText(new URL(roomUrl(mode, room.code), location.origin).href)
            setInviteStatus('Ссылка скопирована')
          } catch { setInviteStatus('Не удалось скопировать ссылку') }
        }}>Скопировать ссылку-приглашение</button>}
        {inviteStatus && <p role='status'>{inviteStatus}</p>}
      </> : curtain ? <div className='choice-curtain'>
        <h2>Передайте устройство игроку {room.seat}</h2>
        <button type='button' className='workspace-primary' onClick={() => setCurtain(false)}>Я игрок {room.seat}</button>
      </div> : <>
        <div className='choice-stage' aria-label='Этап игры'>
          <span className='choice-stage-label'>{stage}</span>
          <strong>{room.phase==='done'?'Выбор сделан':mode==='vote'&&room.voteFinal?room.options.length+' общих вариантов':mode==='vote'&&room.voteRound?'Карточка '+room.voteRound:mode==='tournament'&&room.bracket?'Пара '+room.bracket.match:room.options.length>0?room.options.length+' вариантов':room.phase==='setup'?'Соберите свои предпочтения':'Обсудите условия'}</strong>
          {progress!==undefined&&<progress className='choice-stage-progress' value={progress} max={100} aria-label='Прогресс игры'/>}
        </div>
        {room.notice && <p role='status'>{room.notice}</p>}
        {!!room.roll && isRevealed && <p role='status' className='choice-dice-result'><Dices size={24} aria-hidden='true' /> На кубике выпало {room.roll}. Выбран вариант {room.roll <= 3 ? 1 : 2}.</p>}
        {!!room.matches?.length && <p>Совпали пожелания · {room.matches.join(' · ')}</p>}
        {room.phase==='done'&&winner&&!isRevealed&&<div className='choice-final-stage choice-reveal'>
          <Disc3 size={54} aria-hidden='true'/>
          <span className='choice-stage-label'>РЕЗУЛЬТАТ ИГРЫ</span>
          <h2>{mode==='blind'?'Какой фильм скрывался за сюжетом?':mode==='envelopes'?'Кинобобина выбрана':mode==='tournament'?'Победитель турнира определён':'Ваш фильм на вечер выбран'}</h2>
          <p>Откройте результат, когда будете готовы.</p>
          <button className='workspace-primary' type='button' onClick={()=>setRevealed(revealKey)}>Открыть результат</button>
        </div>}
        {room.phase === 'done' && winner && isRevealed && <>
          {mode === 'envelopes' && <Disc3 size={48} className='choice-reel-result' aria-hidden='true' />}
          <button className='choice-film choice-winner' onClick={() => openFilm(new Film(winner))}>
            <FilmTile film={winner} /><span>Открыть карточку</span>
          </button>
          <button type='button' className='workspace-primary' onClick={() => openFilm(new Film(winner), true)}><Play size={17} aria-hidden='true' /> Смотреть</button>
          <button type='button' className='workspace-muted-action' disabled={locked || room.requestedAgain} onClick={() => send('restart')}>
            {room.requestedAgain ? `Ждём игроков · ${room.readyAgain} из ${room.settings.size}` : 'Ещё раунд с теми же условиями'}
          </button>
          <button type='button' className='workspace-muted-action' onClick={() => useWorkspace.getState().openInvite(new Film(winner))}>Позвать друга</button>
        </>}
        {room.phase === 'setup' && (room.submitted ? <p role='status'>Выбор принят. Ждём остальных игроков.</p> :
          <Setup key={`${room.revision}:${room.seat}`} mode={mode} send={send} busy={locked} questions={room.vetoQuestions} settings={room.settings} local={room.local} />)}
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
        {room.bracket && (room.phase!=='done'||isRevealed) && <TournamentBracket bracket={room.bracket} />}
        {room.phase === 'vote' && <p role='status'>{room.submitted ? 'Выбор принят. Ждём остальных игроков.' :
          mode === 'vote' ? room.voteFinal ? 'Выберите один из общих тайтлов.' : 'Свайп вправо — смотрим, влево — пропускаем. Совпадения откроются в финале.' : mode === 'veto' ? 'Примите фильм или используйте вето.' :
            mode === 'tournament' || room.settings.size > 2 ? 'Выберите один вариант. При равенстве голосов решит жребий.' : 'Выберите один вариант. Совпадение определит фильм.'}</p>}
        {room.phase === 'showdown' && <p role='status'>Остались два выбранных сюжета. Кубик решит, что смотреть.</p>}
        {mode === 'vote' && !room.voteFinal && room.options[0]?.film && <div key={room.options[0].film.id} className='choice-swiper' tabIndex={0} ref={swipeTarget}
          onPointerDown={event => {
            if (event.pointerType === 'touch' || event.pointerType === 'pen') {
              swipeStart.current = event.clientX
              event.currentTarget.setPointerCapture(event.pointerId)
            }
          }} onPointerUp={swipe} onPointerCancel={() => { swipeStart.current = undefined }}>
          <FilmTile key={room.options[0].film.id} film={room.options[0].film} />
        </div>}
        {mode === 'vote' && !room.voteFinal && room.phase === 'vote' && <div className='choice-options choice-vote-actions'>
          <button type='button' className='choice-vote-skip' disabled={!canVote} onClick={() => send('vote', { value: 'skip' })}>Пропустить ←</button>
          <button type='button' className='choice-vote-yes' disabled={!canVote} onClick={() => send('vote', { value: 'yes' })}>Смотрим →</button>
        </div>}
        {(mode !== 'vote'||room.voteFinal) && room.options.length > 0 && <div key={room.options.map(option=>option.film?.id??option.key).join(':')} className='choice-candidates' data-count={room.options.length} data-game={mode} data-phase={room.phase}>
          {room.options.map(option => <button key={option.film?.id ?? option.key} className={option.film ? 'choice-film' : mode === 'envelopes' ? 'choice-secret choice-reel' : 'choice-secret'}
            disabled={locked || room.phase === 'showdown' || (room.phase === 'turn' ? !room.mine : room.submitted)} onClick={() => send(room.phase === 'turn' ? 'turn' : 'pick', { key: option.key })}>
            {option.film ? <FilmTile film={option.film} description={mode === 'elimination' ? option.description ?? 'Описание на русском пока недоступно.' : undefined} />
              : mode === 'envelopes' ? <><span className='choice-reel-disc' aria-hidden='true' />Кинобобина {option.key + 1}</>
              : <>{option.frame && <img className='choice-blind-frame' src={option.frame} alt='' loading='lazy' onError={event => { event.currentTarget.hidden = true }} />}
                <strong>Сюжет {option.key + 1}</strong>{option.year && <small>{[option.year, ...(option.tags ?? [])].join(' · ')}</small>}
                <span>{option.description}</span></>}
            {room.phase === 'turn' && <span>Вычеркнуть</span>}
          </button>)}
        </div>}
        {room.phase === 'showdown' && <button className='workspace-primary' disabled={locked} onClick={() => send('roll')}><Dices size={17} aria-hidden='true' /> Бросить кубик</button>}
        {room.phase === 'vote' && room.canVeto && <button className='workspace-muted-action' disabled={locked} onClick={() => send('veto')}>Отклонить фильм · одно вето</button>}
        {!room.local && !room.practice && <div className='choice-options' role='group' aria-label='Реакции'>
          {reactions.map((value, index) => <button type='button' key={value} disabled={busy || offline} aria-label={['Огонь', 'Интересно', 'Сомневаюсь'][index]}
            onClick={() => send('reaction', { value })}>{value}</button>)}
          {room.reaction && <span role='status'>Игрок {room.reaction.seat} · {room.reaction.value}</span>}
        </div>}
      </>}
    </>}
    {offline && <div className='choice-reconnect' role='status'><p>Связь с комнатой потеряна. Ваш ход сохранён на сервере, если он был принят. Пробуем подключиться снова.</p><button type='button' className='workspace-muted-action' disabled={busy} onClick={()=>setPollAttempt(n=>n+1)}>Подключиться сейчас</button></div>}
    {error && <p role='alert'>{error}</p>}
  </section>
}

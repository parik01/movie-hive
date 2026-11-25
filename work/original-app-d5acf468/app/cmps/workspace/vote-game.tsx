import { useEffect, useState } from 'react'
import { ArrowLeft, Circle, Film as FilmIcon, Users, X } from 'lucide-react'
import type { RoomState, Taste, Vote } from '../../../vote-room'
import { useLibrary } from '@/store/library'
import { useWorkspace } from '@/store/workspace'
import { Film } from '@/vf/utils/films'
import { genreNames, posterUrl } from '@/utils/film-presentation'
import './vote-game.css'

function playerId() {
  const key = 'local-vote-player'
  const id = sessionStorage.getItem(key) ?? crypto.randomUUID()
  sessionStorage.setItem(key, id)
  return id
}

async function requestRoom(player: string, practice: boolean, action?: Record<string, string>, signal?: AbortSignal) {
  const query = new URLSearchParams(action)
  if (practice) query.set('practice', '1')
  const headers = new Headers({ 'X-Room-Player': player })
  const body = action?.action === 'join' ? JSON.stringify(libraryTaste()) : undefined
  if (body) headers.set('Content-Type', 'application/json')
  const response = await fetch(`/api/vote-room?${query}`, { method: action ? 'POST' : 'GET', headers, signal, body })
  if (response.status === 409 || response.status === 410) throw new Error((await response.json()).error)
  if (!response.ok) throw new Error('Комната сейчас недоступна.')
  return await response.json() as RoomState
}

function libraryTaste(): Taste {
  const { films, collections } = useLibrary.getState()
  const taste = new Map<number, number>()
  for (const collection of collections) {
    for (const id of collection.films) taste.set(id, 1)
  }
  for (const [id, entry] of Object.entries(films)) {
    const rating = entry.rating ?? 0
    const strength = entry.favorite ? 5 : rating >= 4 ? rating : entry.watchlist ? 2 : 0
    if (strength) taste.set(Number(id), strength)
  }
  return [...taste].sort((a, b) => b[1] - a[1]).slice(0, 256)
}

function CandidatePoster({ film }: { film: Film }) {
  const [broken, setBroken] = useState(false)
  const poster = posterUrl(film)
  return <div className='vote-poster'>{poster && !broken
    ? <img src={poster} alt='' onError={() => setBroken(true)} />
    : <FilmIcon size={32} />}</div>
}

export function VoteGame({ practice, onPractice, onBack }: { practice: boolean; onPractice: () => void; onBack: () => void }) {
  const [player] = useState(playerId)
  const [room, setRoom] = useState<RoomState>()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [offline, setOffline] = useState(false)
  const openFilm = useWorkspace(state => state.openFilm)

  function accept(state: RoomState) {
    setRoom(current => !current || state.revision >= current.revision ? state : current)
  }

  useEffect(() => {
    const request = new AbortController()
    let timer = 0
    let joiningPractice = practice
    async function poll() {
      try {
        const action = joiningPractice ? { action: 'join' } : undefined
        const state = await requestRoom(player, practice, action, request.signal)
        joiningPractice = false
        if (!request.signal.aborted) { accept(state); setOffline(false) }
      } catch {
        if (!request.signal.aborted) setOffline(true)
      } finally {
        if (!request.signal.aborted) timer = window.setTimeout(poll, 850)
      }
    }
    void poll()
    return () => { request.abort(); clearTimeout(timer) }
  }, [player, practice])

  async function send(action: string, params: Record<string, string> = {}) {
    setPending(true)
    setError('')
    try {
      accept(await requestRoom(player, practice, { action, round: String(room?.round ?? 0), ...params }))
      setOffline(false)
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Действие недоступно.')
    } finally {
      setPending(false)
    }
  }

  async function back() {
    if (room?.joined) await send('leave')
    onBack()
  }

  const film = room?.film ? new Film(room.film) : null
  const canVote = !!room && !room.matched && !room.myVote && room.players === 2 && !pending && !offline
  const voteButtons: { vote: Vote; label: string; Icon: typeof Circle }[] = [
    { vote: 'yes', label: 'Смотрим', Icon: Circle }, { vote: 'skip', label: 'Пропустить', Icon: X },
  ]
  return <section className='vote-game' aria-labelledby='vote-game-title'>
    <button type='button' className='together-back' disabled={pending} onClick={() => void back()}><ArrowLeft size={15} />К списку игр</button>
    <header className='vote-header'>
      <div className={film ? 'sr-only' : undefined}><span className='workspace-eyebrow'>ИГРА ДЛЯ ДВОИХ</span><h1 id='vote-game-title'>Кино на двоих</h1></div>
    </header>
    {(offline || error) && <p role='alert' className='workspace-error'>{error || 'Связь с комнатой прервалась. Восстанавливаем…'}</p>}
    {!room?.joined ? <div className='vote-lobby'>
      <Users size={28} aria-hidden='true' />
      {practice ? <h2>Запускаем пробную игру…</h2> : <>
        <h2>Выберите фильм вдвоём</h2>
        <p>Игра подбирает фильмы по вашим вкусам. Когда оба нажмут круг, выбор сделан.</p>
        <div className='vote-mode-actions'>
          <button className='workspace-primary' disabled={pending || offline || !room || room.players === 2}
            onClick={() => void send('join')}>{room?.players === 2 ? 'Комната занята' : 'Войти в комнату'}</button>
          <button className='vote-leave' type='button' disabled={pending} onClick={onPractice}>Попробовать одному</button>
        </div>
        <small>Для локальной игры вдвоём откройте игру в двух вкладках.</small>
      </>}
    </div> : <>
      <div className='vote-room-tools'>
        <div className='vote-count'><Users size={15} aria-hidden='true' /> {practice ? 'Пробная игра · тестовый напарник' : `${room.players} из 2 игроков`}</div>
        {!practice && <button className='vote-leave' onClick={() => void send('leave')} disabled={pending}>Выйти из комнаты</button>}
      </div>
      {film ? <div className='vote-round' data-matched={room.matched || undefined} key={film.tmdbId}>
        <div className='vote-film-info'>
          <h2>{film.title}</h2>
          <p className='vote-film-meta'>{(film.genres ?? []).map(genre => genreNames[genre] || genre).join(' · ')}</p>
        </div>
        <CandidatePoster film={film} />
        {room.matched ? <>
          <div className='vote-result-actions'>
            <button className='workspace-primary' onClick={() => openFilm(film)}>Открыть карточку</button>
            <button type='button' className='vote-leave' onClick={() => useWorkspace.getState().openInvite(film)}>Позвать друга</button>
            <button className='vote-leave' onClick={() => void send('restart')} disabled={pending || offline}>Новая игра</button>
          </div>
          <p role='status' className='vote-status'>Совпали! Фильм выбран.</p>
        </> : <>
          <div className='vote-buttons'>
            {voteButtons.map(({ vote, label, Icon }) => <div key={vote} className='vote-button-wrap'>
              <button className={`vote-button vote-button-${vote}`} disabled={!canVote} aria-label={label}
                aria-pressed={room.myVote === vote} onClick={() => void send('vote', { vote })}><Icon aria-hidden='true' /></button>
              <span>{label}</span>
            </div>)}
          </div>
          <p role='status' className='vote-status'>{room.myVote ? (practice ? 'Ваш голос принят. Ждём напарника.' : 'Ваш голос принят. Ждём второго игрока.') : `Голосов: ${room.votes} из 2`}</p>
        </>}
      </div> : <div className='vote-lobby'>
        <h2>{room.players < 2 ? 'Ждём второго игрока' : 'Фильмы закончились'}</h2>
        {room.players < 2 ? <p>Когда второй игрок войдёт, фильм появится автоматически.</p>
          : <button className='workspace-primary' disabled={pending || offline} onClick={() => void send('restart')}>Начать заново</button>}
      </div>}
    </>}
  </section>
}

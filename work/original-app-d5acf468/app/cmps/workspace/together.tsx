import { useEffect, useState } from 'react'
import { Circle, X, Scissors, Film, Moon, Sparkles, ShieldX, Check, EyeOff, TextQuote, Link2, ListFilter, Clapperboard, Disc3, Trophy, Bookmark, type LucideIcon } from 'lucide-react'
import { ChoiceGame } from './choice-game'
import { choiceGames, type ChoiceMode } from '../../../choice-games'
import './together.css'

const gameIcons = {
  elimination: [Film, Scissors],
  evening: [Moon, Sparkles],
  veto: [ShieldX, Check],
  blind: [EyeOff, TextQuote],
  chain: [ListFilter, Link2],
  envelopes: [Clapperboard, Disc3],
  vote: [Circle, X],
  tournament: [Trophy, Film],
  shelves: [Bookmark, Link2],
} satisfies Record<ChoiceMode, [LucideIcon, LucideIcon]>

const formats = {
  vote: 'Голосование', elimination: 'По очереди', evening: 'По настроению', veto: 'По условиям',
  blind: 'Вслепую', chain: 'По очереди', envelopes: 'Свои тайтлы', tournament: 'Плей-офф', shelves: 'Личные списки',
} satisfies Record<ChoiceMode, string>

function GameCard({ title, description, icons: [Left, Right], mode, onClick }: {
  title: string
  description: string
  icons: [LucideIcon, LucideIcon]
  mode: ChoiceMode
  onClick: () => void
}) {
  return <button type='button' className='together-card' onClick={onClick}>
    <span className='together-card-art' data-game={mode} aria-hidden='true'>
      <span className='together-art-orbit' /><span className='together-art-stamp'>{formats[mode]}</span>
      <span className='together-card-plate together-card-left'><Left /></span>
      <span className='together-card-plate together-card-right'><Right /></span>
    </span>
    <span className='together-card-format'>{mode === 'vote' ? 'Быстрый старт' : 'Киноигра'}</span>
    <span className='together-card-caption'>{title}</span>
    <span className='together-card-description'>{description}</span>
    <span className='together-card-cta' aria-hidden='true'>Начать игру <span>→</span></span>
  </button>
}

export function Together() {
  const [choice, setChoice] = useState<ChoiceMode>()
  const [inviteCode, setInviteCode] = useState('')
  const [lastRoom, setLastRoom] = useState<{ mode: ChoiceMode; code: string }>()
  useEffect(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem('movie-hive-active-room') ?? 'null')
      if (saved && Object.hasOwn(choiceGames, saved.mode) && /^[0-9A-F]{8}$/.test(saved.code)) setLastRoom(saved)
    } catch {}
  }, [])
  useEffect(() => {
    function loadInvite() {
      const params = new URLSearchParams(location.hash.startsWith('#together?') ? location.hash.slice('#together?'.length) : location.search)
      const game = params.get('game')
      const room = params.get('room')?.toUpperCase()
      if (!game || !Object.hasOwn(choiceGames, game) || !room || !/^[0-9A-F]{8}$/.test(room)) {
        setInviteCode('')
        setChoice(undefined)
        return
      }
      setInviteCode(room)
      setChoice(game as ChoiceMode)
    }
    loadInvite()
    window.addEventListener('hashchange', loadInvite)
    window.addEventListener('popstate', loadInvite)
    return () => {
      window.removeEventListener('hashchange', loadInvite)
      window.removeEventListener('popstate', loadInvite)
    }
  }, [])
  if (choice) return <ChoiceGame key={`${choice}:${inviteCode}`} mode={choice} inviteCode={inviteCode} onBack={() => {
    history.replaceState(history.state, '', '/together')
    setInviteCode('')
    setChoice(undefined)
    setLastRoom(undefined)
    try { sessionStorage.removeItem('movie-hive-active-room') } catch {}
  }} />

  return <section className='together-gallery' aria-labelledby='together-title'>
    <div className='together-intro'>
      <span className='workspace-eyebrow'>ИГРЫ ДЛЯ ВЫБОРА ФИЛЬМА</span>
      <h1 id='together-title'>Вместе</h1>
      <p>Выберите, как провести киносеанс: играйте, обсуждайте и находите фильм вместе.</p>
      <span className='together-intro-count'>{Object.keys(choiceGames).length} способов выбрать кино</span>
    </div>
    {lastRoom && <div className='together-active-room'><span>Активная комната</span><button type='button' className='workspace-primary' onClick={() => { history.replaceState(history.state, '', `/together?${new URLSearchParams({ game: lastRoom.mode, room: lastRoom.code })}`); setInviteCode(lastRoom.code); setChoice(lastRoom.mode) }}>Продолжить игру · {choiceGames[lastRoom.mode].title}</button> <button type='button' className='workspace-muted-action' onClick={() => { setLastRoom(undefined); try { sessionStorage.removeItem('movie-hive-active-room') } catch {} }}>Забыть комнату</button></div>}
    <ul className='together-grid'>
      {(['vote', ...(Object.keys(choiceGames) as ChoiceMode[]).filter(key => key !== 'vote')] as ChoiceMode[]).map(key => <li key={key}>
        <GameCard {...choiceGames[key]} icons={gameIcons[key]} mode={key} onClick={() => setChoice(key)} />
      </li>)}
    </ul>
  </section>
}

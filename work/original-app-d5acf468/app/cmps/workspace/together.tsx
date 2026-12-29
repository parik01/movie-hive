import { useEffect, useState } from 'react'
import { Circle, X, Scissors, Film, Moon, Sparkles, ShieldX, Check, EyeOff, TextQuote, Link2, ListFilter, Clapperboard, Disc3, Trophy, Bookmark, type LucideIcon } from 'lucide-react'
import { ChoiceGame, inviteSettings } from './choice-game'
import { choiceGames, groupGames, sharedScreenGames, type ChoiceMode } from '../../../choice-games'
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

function GameCard({ title, description, icons: [Left, Right], mode, onClick, featured=false }: {
  title: string
  description: string
  icons: [LucideIcon, LucideIcon]
  mode: ChoiceMode
  onClick: () => void
  featured?: boolean
}) {
  return <button type='button' className={`together-card${featured?' together-card-featured':''}`} onClick={onClick}>
    <span className='together-card-art' data-game={mode} aria-hidden='true'>
      <span className='together-art-orbit' /><span className='together-art-stamp'>{formats[mode]}</span>
      <span className='together-card-plate together-card-left'><Left /></span>
      <span className='together-card-plate together-card-right'><Right /></span>
    </span>
    <span className='together-card-copy'>
      <span className='together-card-format'>{mode === 'vote' ? 'Главная игра · быстрый выбор' : formats[mode]}</span>
      <span className='together-card-caption'>{title}</span>
      <span className='together-card-description'>{description}</span>
      <span className='together-card-meta'>{mode==='shelves'?'2 игрока · онлайн':`Один · вдвоём на экране · ${groupGames.includes(mode)?'2–6':'2'} онлайн`}</span>
      <span className='together-card-cta' aria-hidden='true'>Начать игру <span>→</span></span>
    </span>
  </button>
}

type Audience = 'solo' | 'screen' | 'pair' | 'group'
const everyGame = Object.keys(choiceGames) as ChoiceMode[]
const audiences: { id: Audience; label: string; when: string; best: ChoiceMode[]; fits: readonly ChoiceMode[] }[] = [
  { id: 'solo', label: 'Я один', when: 'одному', best: ['vote', 'blind', 'elimination'], fits: everyGame.filter(mode => mode !== 'shelves') },
  { id: 'screen', label: 'Двое у экрана', when: 'двоим у одного экрана', best: ['vote', 'elimination', 'veto'], fits: sharedScreenGames },
  { id: 'pair', label: 'Двое онлайн', when: 'двоим онлайн', best: ['vote', 'shelves', 'evening'], fits: everyGame },
  { id: 'group', label: 'Компания онлайн', when: 'компании до шести человек', best: ['vote', 'tournament', 'envelopes'], fits: groupGames },
]

export function Together() {
  const [audience, setAudience] = useState<Audience>()
  const picked = audiences.find(item => item.id === audience)
  const others = picked ? picked.fits.filter(mode => !picked.best.includes(mode)) : []
  const [choice, setChoice] = useState<ChoiceMode>()
  const [inviteCode, setInviteCode] = useState('')
  const [lastRoom, setLastRoom] = useState<{ mode: ChoiceMode; code: string }>()
  const [code,setCode]=useState('')
  const [joining,setJoining]=useState(false)
  const [joinError,setJoinError]=useState('')
  const readLastRoom=()=>{
    try {
      const saved = JSON.parse(sessionStorage.getItem('movie-hive-active-room') ?? 'null')
      return saved && Object.hasOwn(choiceGames,saved.mode) && /^[0-9A-F]{8}$/.test(saved.code) ? saved as {mode:ChoiceMode;code:string}:undefined
    } catch {return undefined}
  }
  async function findRoom(){
    if(joining||! /^[0-9A-F]{8}$/.test(code))return
    setJoining(true);setJoinError('')
    try{
      const info=await inviteSettings(code)
      if(!Object.hasOwn(choiceGames,info.mode))throw Error('Игра не найдена')
      history.replaceState(history.state,'',`/together?${new URLSearchParams({game:info.mode,room:code})}`)
      setInviteCode(code);setChoice(info.mode)
    }catch(error){setJoinError(error instanceof Error?error.message:'Не удалось проверить комнату. Попробуйте ещё раз.')}
    finally{setJoining(false)}
  }
  useEffect(() => {setLastRoom(readLastRoom())}, [])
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
    setLastRoom(readLastRoom())
  }} />

  return <section className='together-gallery' aria-labelledby='together-title'>
    <div className='together-intro'>
      <div><h1 id='together-title'>Вместе</h1>
        <p>Игры, которые помогают выбрать фильм без долгих споров.</p></div>
      <div className='together-audience' role='group' aria-label='Кто будет выбирать'>
        <span>Кто выбирает?</span>
        <div>{audiences.map(item => <button type='button' key={item.id} aria-pressed={audience === item.id} onClick={() => setAudience(current => current === item.id ? undefined : item.id)}>{item.label}</button>)}</div>
      </div>
    </div>
    {lastRoom && <div className='together-active-room'><span>Активная комната</span><button type='button' className='workspace-primary' onClick={() => { history.replaceState(history.state, '', `/together?${new URLSearchParams({ game: lastRoom.mode, room: lastRoom.code })}`); setInviteCode(lastRoom.code); setChoice(lastRoom.mode) }}>Продолжить игру · {choiceGames[lastRoom.mode].title}</button> <button type='button' className='workspace-muted-action' onClick={() => { setLastRoom(undefined); try { sessionStorage.removeItem('movie-hive-active-room') } catch {} }}>Забыть комнату</button></div>}
    <div className='together-start-grid' data-picked={picked ? true : undefined}>
      {!picked && <GameCard {...choiceGames.vote} icons={gameIcons.vote} mode='vote' featured onClick={()=>setChoice('vote')}/>}
      <form className='together-join-card' aria-label='Войти по коду комнаты' onSubmit={event=>{event.preventDefault();void findRoom()}}>
        <span className='workspace-eyebrow'>ПРИГЛАШЕНИЕ</span><h2>Войти в игру</h2><p>Друг уже создал комнату? Введите код из приглашения.</p>
        <label>Код комнаты<input aria-label='Код комнаты' value={code} disabled={joining} onChange={event=>{setCode(event.target.value.toUpperCase().replace(/[^0-9A-F]/g,'').slice(0,8));setJoinError('')}} placeholder='8 символов' autoComplete='off' inputMode='text' maxLength={8}/></label>
        <button type='submit' className='workspace-primary' disabled={joining||! /^[0-9A-F]{8}$/.test(code)}>{joining?'Проверяем…':'Найти комнату'}</button>
        {joinError&&<p role='alert'>{joinError}</p>}
      </form>
    </div>
    {(picked ? [
      [`Подойдут ${picked.when}`,'Начните с одной из этих трёх.',picked.best] as const,
      ...(others.length ? [['Тоже можно','Эти игры поддерживают такой состав.',others] as const] : []),
    ] : [
      ['Быстрый выбор','Помогут определиться без долгих обсуждений.',['elimination','blind','veto']],
      ['Киноигры с друзьями','Предложите фильмы, вычёркивайте и голосуйте.',['tournament','envelopes','chain']],
      ['Подберём по вкусу','Найдите фильм по общим интересам и личным спискам.',['evening','shelves']],
    ] as readonly (readonly [string,string,readonly ChoiceMode[]])[]).map(([title,description,modes])=><section className='together-group' key={title}>
      <div className='together-group-heading'><h2>{title}</h2><p>{description}</p></div>
      <ul className='together-grid'>{modes.map(key=><li key={key}><GameCard {...choiceGames[key]} icons={gameIcons[key]} mode={key} onClick={()=>setChoice(key)}/></li>)}</ul>
    </section>)}
  </section>
}

import { useState } from 'react'
import { Circle, X, Scissors, Film, Moon, Sparkles, ShieldX, Check, EyeOff, TextQuote, Link2, ListFilter, Clapperboard, Disc3, type LucideIcon } from 'lucide-react'
import { VoteGame } from './vote-game'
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
} satisfies Record<ChoiceMode, [LucideIcon, LucideIcon]>

function GameCard({ title, description, icons: [Left, Right], mode, onClick }: {
  title: string
  description: string
  icons: [LucideIcon, LucideIcon]
  mode?: ChoiceMode
  onClick: () => void
}) {
  return <button type='button' className='together-card' onClick={onClick}>
    <span className='together-card-art' data-game={mode} aria-hidden='true'>
      <span className='together-card-plate together-card-left'><Left /></span>
      <span className='together-card-plate together-card-right'><Right /></span>
    </span>
    <span className='together-card-caption'>{title}</span>
    <span className='together-card-description'>{description}</span>
  </button>
}

export function Together() {
  const [mode, setMode] = useState<'room' | 'practice'>()
  const [choice, setChoice] = useState<ChoiceMode>()
  if (choice) return <ChoiceGame key={choice} mode={choice} onBack={() => setChoice(undefined)} />
  if (mode) return <VoteGame key={mode} practice={mode === 'practice'}
    onPractice={() => setMode('practice')} onBack={() => setMode(undefined)} />

  return <section className='together-gallery' aria-labelledby='together-title'>
    <div className='together-intro'>
      <span className='workspace-eyebrow'>ИГРЫ ДЛЯ ВЫБОРА ФИЛЬМА</span>
      <h1 id='together-title'>Вместе</h1>
    </div>
    <ul className='together-grid'>
      <li>
        <GameCard title='Кино на двоих' description='Голосуйте за фильмы и найдите тот, который подходит обоим.'
          icons={[Circle, X]} onClick={() => setMode('room')} />
      </li>
      {(Object.keys(choiceGames) as ChoiceMode[]).map(key => <li key={key}>
        <GameCard {...choiceGames[key]} icons={gameIcons[key]} mode={key} onClick={() => setChoice(key)} />
      </li>)}
    </ul>
  </section>
}

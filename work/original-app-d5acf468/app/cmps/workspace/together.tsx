import { useState } from 'react'
import { Circle, X } from 'lucide-react'
import { VoteGame } from './vote-game'
import './together.css'

export function Together() {
  const [mode, setMode] = useState<'room' | 'practice'>()
  if (mode) return <VoteGame key={mode} practice={mode === 'practice'}
    onPractice={() => setMode('practice')} onBack={() => setMode(undefined)} />

  return <section className='together-gallery' aria-labelledby='together-title'>
    <div className='together-intro'>
      <span className='workspace-eyebrow'>ИГРЫ ДЛЯ ВЫБОРА ФИЛЬМА</span>
      <h1 id='together-title'>Вместе</h1>
    </div>
    <ul className='together-grid'>
      <li>
        <button type='button' className='together-card' onClick={() => setMode('room')}>
          <span className='together-card-art' aria-hidden='true'>
            <span className='together-card-plate together-card-yes'><Circle /></span>
            <span className='together-card-plate together-card-skip'><X /></span>
          </span>
          <span className='together-card-caption'>Кино на двоих</span>
        </button>
      </li>
    </ul>
  </section>
}

import { useRef, useState } from 'react'
import './theme-cord.css'

export function ThemeCord({ light, toggle }: { light: boolean; toggle: () => void }) {
  const pointer = useRef<{ id: number; y: number } | null>(null)
  const dragged = useRef(false)
  const [pull, setPull] = useState(0)
  return <div className='theme-cord' data-lit={light}>
    <svg className='theme-cord-lamp' viewBox='0 0 120 76' aria-hidden='true'>
      <path className='theme-cord-wire' d='M60 0v24' />
      <path className='theme-cord-glow' d='M39 52h42l26 24H13z' />
      <path className='theme-cord-bulb' d='M51 53h18a9 9 0 0 1-18 0Z' />
      <path className='theme-cord-shade' d='M46 24h28l21 29H25z' />
    </svg>
    <button
      className='theme-cord-handle'
      type='button'
      role='switch'
      aria-label='Светлая тема'
      aria-checked={light}
      onPointerDown={event => {
        if (!event.isPrimary || event.button !== 0) return
        dragged.current = false
        pointer.current = { id: event.pointerId, y: event.clientY }
        event.currentTarget.setPointerCapture(event.pointerId)
      }}
      onPointerMove={event => {
        const start = pointer.current
        if (start?.id !== event.pointerId) return
        const distance = event.clientY - start.y
        if (Math.abs(distance) > 6) dragged.current = true
        setPull(Math.min(25, Math.max(0, distance * .65)))
      }}
      onPointerUp={event => {
        const start = pointer.current
        if (start?.id !== event.pointerId) return
        const distance = event.clientY - start.y
        if (Math.abs(distance) > 6) dragged.current = true
        pointer.current = null
        setPull(0)
        if (distance >= 23) toggle()
      }}
      onLostPointerCapture={() => { pointer.current = null; setPull(0) }}
      onClick={event => { if (event.detail === 0 || !dragged.current) toggle() }}
    >
      <span className='theme-cord-line' style={{ height: 33 + pull }} aria-hidden='true' />
    </button>
    <span className='theme-cord-label'>Потяните за шнур</span>
  </div>
}

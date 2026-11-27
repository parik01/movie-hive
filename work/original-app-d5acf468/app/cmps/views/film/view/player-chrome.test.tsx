import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { createRef } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { PlayerChrome } from './player-chrome'

afterEach(() => { cleanup(); vi.useRealTimers() })

function setup() {
  vi.useFakeTimers()
  const ref = createRef<HTMLVideoElement>()
  const { container, rerender } = render(
    <PlayerChrome videoRef={ref} session='first' available loading={false} settings={[]}><video ref={ref}/></PlayerChrome>,
  )
  const video = ref.current!
  let paused = true
  Object.defineProperty(video, 'paused', { configurable: true, get: () => paused })
  const surface = container.querySelector('.hive-player-surface')!
  const playing = () => { paused = false; fireEvent(video, new Event('playing')) }
  const pause = () => { paused = true; fireEvent(video, new Event('pause')) }
  const advance = (ms: number) => act(() => { vi.advanceTimersByTime(ms) })
  return { surface, video, playing, pause, advance, rerender, ref }
}

describe('player control idle visibility', () => {
  it('hides after playback begins, even if a control keeps focus, and reveals on movement', () => {
    const { surface, playing, advance } = setup()
    playing()
    const button = screen.getByRole('button', { name: 'Пауза' })
    act(() => button.focus())
    expect(surface).toHaveAttribute('data-controls', 'visible')
    advance(2799)
    expect(surface).toHaveAttribute('data-controls', 'visible')
    advance(1)
    expect(surface).toHaveAttribute('data-controls', 'hidden')
    expect(button).toHaveFocus()
    fireEvent.pointerMove(surface)
    expect(surface).toHaveAttribute('data-controls', 'visible')
    advance(2800)
    expect(surface).toHaveAttribute('data-controls', 'hidden')
  })

  it('keeps controls visible while paused and rearms on resume', () => {
    const { surface, playing, pause, advance } = setup()
    playing()
    advance(2800)
    expect(surface).toHaveAttribute('data-controls', 'hidden')
    pause()
    advance(5000)
    expect(surface).toHaveAttribute('data-controls', 'visible')
    playing()
    advance(2800)
    expect(surface).toHaveAttribute('data-controls', 'hidden')
  })

  it('reveals on touch or keyboard and restarts the inactivity delay', () => {
    const { surface, playing, advance } = setup()
    playing()
    advance(2800)
    fireEvent.pointerDown(surface, { pointerType: 'touch' })
    expect(surface).toHaveAttribute('data-controls', 'visible')
    advance(2000)
    fireEvent.keyDown(screen.getByRole('button', { name: 'Пауза' }), { key: 'Tab' })
    advance(1000)
    expect(surface).toHaveAttribute('data-controls', 'visible')
    advance(1800)
    expect(surface).toHaveAttribute('data-controls', 'hidden')
  })
})

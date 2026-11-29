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

it('exposes buffered ranges and keeps secondary controls available',()=>{const {video,surface}=setup();Object.defineProperty(video,'duration',{configurable:true,value:100});Object.defineProperty(video,'buffered',{configurable:true,value:{length:1,start:()=>10,end:()=>40}});fireEvent(video,new Event('durationchange'));const range=surface.querySelector('.hive-player-buffer span') as HTMLElement;expect(range.style.left).toBe('10%');expect(range.style.width).toBe('30%');expect(screen.getByRole('combobox',{name:'Скорость'})).toBeVisible();expect(screen.queryByRole('button',{name:'Настройки плеера'})).not.toBeInTheDocument()})

it('puts playback settings in a separate panel below the picture',()=>{
 const ref=createRef<HTMLVideoElement>();const change=vi.fn();const {container}=render(<PlayerChrome videoRef={ref} session='settings' available loading={false} settings={[{label:'Источник',value:'auto',options:[{value:'auto',label:'Автоматически'},{value:'second',label:'Второй'}],change,note:'Активный источник'},{label:'Качество видео',value:'auto',options:[{value:'auto',label:'Авто'}],change,disabled:true},{label:'Озвучка',value:'0',options:[{value:'0',label:'Русская'}],change}]}><video ref={ref}/></PlayerChrome>);const panel=screen.getByRole('group',{name:'Настройки воспроизведения'});const surface=container.querySelector('.hive-player-surface')!;expect(surface.nextElementSibling).toBe(panel);expect(surface.querySelector('select[aria-label="Источник"]')).toBeNull();expect(screen.getByText('Активный источник')).toBeVisible();fireEvent.change(screen.getByRole('combobox',{name:'Источник'}),{target:{value:'second'}});expect(change).toHaveBeenCalledWith('second');expect(screen.getByRole('combobox',{name:'Качество видео'})).toBeDisabled()
})

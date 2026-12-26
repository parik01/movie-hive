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

it('handles global playback shortcuts and leaves typing alone',()=>{const {video}=setup();Object.defineProperty(video,'duration',{configurable:true,value:100});video.currentTime=30;video.volume=.5;const play=vi.spyOn(video,'play').mockResolvedValue();const pause=vi.spyOn(video,'pause').mockImplementation(()=>{});fireEvent.keyDown(document.body,{key:'ArrowRight'});expect(video.currentTime).toBe(40);fireEvent.keyDown(document.body,{key:'ArrowLeft'});expect(video.currentTime).toBe(30);fireEvent.keyDown(document.body,{key:'ArrowUp'});expect(video.volume).toBeCloseTo(.6);fireEvent.keyDown(document.body,{key:'ArrowDown'});expect(video.volume).toBeCloseTo(.5);fireEvent.keyDown(document.body,{key:' '});expect(play).toHaveBeenCalledTimes(1);Object.defineProperty(video,'paused',{configurable:true,value:false});fireEvent.keyDown(document.body,{key:' '});expect(pause).toHaveBeenCalledTimes(1);const input=document.createElement('input');document.body.append(input);fireEvent.keyDown(input,{key:'ArrowRight'});expect(video.currentTime).toBe(30);input.remove()})

it('keeps fullscreen controls hidden during keyboard seek, volume changes and resumed playback after a seek',()=>{
  const {surface,video,playing,advance}=setup()
  const previous=Object.getOwnPropertyDescriptor(document,'fullscreenElement')
  try {
    Object.defineProperty(document,'fullscreenElement',{configurable:true,value:surface})
    fireEvent(document,new Event('fullscreenchange'))
    Object.defineProperty(video,'duration',{configurable:true,value:100})
    video.currentTime=30;video.volume=.5
    playing();advance(2800)
    expect(surface).toHaveAttribute('data-controls','hidden')
    fireEvent.keyDown(surface,{key:'ArrowRight'})
    expect(video.currentTime).toBe(40)
    fireEvent(video,new Event('seeking'));fireEvent(video,new Event('playing'))
    expect(surface).toHaveAttribute('data-controls','hidden')
    fireEvent.keyDown(surface,{key:'ArrowLeft'})
    expect(video.currentTime).toBe(30)
    fireEvent.keyDown(surface,{key:'ArrowUp'})
    expect(video.volume).toBeCloseTo(.6)
    fireEvent.keyDown(surface,{key:'ArrowDown'})
    expect(video.volume).toBeCloseTo(.5)
    expect(surface).toHaveAttribute('data-controls','hidden')
    fireEvent.pointerMove(surface)
    expect(surface).toHaveAttribute('data-controls','visible')
  } finally { if(previous) Object.defineProperty(document,'fullscreenElement',previous);else Reflect.deleteProperty(document,'fullscreenElement') }
})

it('separates TV casting from theater mode and leaves focus on other page controls alone',async()=>{
 const {video,surface}=setup();const remote=Object.assign(new EventTarget(),{state:'disconnected',prompt:vi.fn(async()=>{remote.state='connected';remote.dispatchEvent(new Event('connect'))})})
 Object.defineProperty(video,'remote',{configurable:true,value:remote})
 await act(async()=>{fireEvent.click(screen.getByRole('button',{name:'На телевизор'}));await Promise.resolve()})
 expect(remote.prompt).toHaveBeenCalledTimes(1);expect(screen.getByRole('button',{name:'На телевизор'})).toHaveAttribute('aria-pressed','true');expect(surface).not.toHaveAttribute('data-theater')
 const unrelated=document.createElement('button');document.body.append(unrelated);const play=vi.spyOn(video,'play').mockResolvedValue();fireEvent.keyDown(unrelated,{key:' '});expect(play).not.toHaveBeenCalled();unrelated.remove()
})
it('shows a cancellable buffering stage even after a source has been selected',()=>{
 const ref=createRef<HTMLVideoElement>();const cancel=vi.fn()
 render(<PlayerChrome videoRef={ref} session='buffer' available loading={false} phase='buffering' onCancel={cancel} settings={[]}><video ref={ref}/></PlayerChrome>)
 expect(screen.getByText('Буферизация…')).toBeVisible();fireEvent.click(screen.getByRole('button',{name:'Отмена'}));expect(cancel).toHaveBeenCalledTimes(1)
})

// Mobile framing must start with the whole frame even if another device or
// an earlier session saved the cropping preference.
it('starts mobile playback uncropped, toggles framing, and keeps custom fullscreen controls',async()=>{
 const previous=localStorage.getItem('settings')
 const query=vi.spyOn(window,'matchMedia').mockImplementation(q=>({matches:true,media:q,addListener:vi.fn(),removeListener:vi.fn(),addEventListener:vi.fn(),removeEventListener:vi.fn(),dispatchEvent:vi.fn(),onchange:null}))
 try{
  localStorage.setItem('settings',JSON.stringify({version:1,theme:'dark',playedIntro:true,userConfig:{},playbackFill:true}))
  const {surface,video}=setup()
  const native=vi.fn();Object.defineProperty(video,'webkitEnterFullscreen',{configurable:true,value:native})
  const framing=screen.getByRole('button',{name:'Кадрирование'})
  expect(framing).toHaveAttribute('aria-pressed','false');expect(framing).toHaveTextContent('Целиком');expect(surface).not.toHaveAttribute('data-fill')
  fireEvent.click(framing);expect(framing).toHaveAttribute('aria-pressed','true');expect(surface).toHaveAttribute('data-fill','true')
  await act(async()=>fireEvent.click(screen.getByRole('button',{name:'Полноэкранный режим'})))
  expect(native).not.toHaveBeenCalled();expect(surface).toHaveAttribute('data-expanded','true');expect(framing).toBeVisible()
  fireEvent.click(framing);expect(framing).toHaveAttribute('aria-pressed','false');expect(surface).not.toHaveAttribute('data-fill')
  await act(async()=>fireEvent.click(screen.getByRole('button',{name:'Выйти из полноэкранного режима'})))
  expect(surface).not.toHaveAttribute('data-expanded');expect(JSON.parse(localStorage.getItem('settings')!).playbackFill).toBe(true)
 }finally{query.mockRestore();if(previous===null)localStorage.removeItem('settings');else localStorage.setItem('settings',previous)}
})

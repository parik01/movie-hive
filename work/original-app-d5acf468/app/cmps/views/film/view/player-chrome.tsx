import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { ChevronLeft, ChevronRight, Maximize, Minimize, PictureInPicture2, Monitor, Pause, Play, RotateCcw, RotateCw, Volume2, VolumeX } from 'lucide-react'

export type PartNavigation = { title: string; open: () => void }
type Option = { value: string; label: string }
type Setting = { label: string; value: string; options: Option[]; change: (value: string) => void }
function formatTime(seconds: number) {
  const total = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0))
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor(total / 60) % 60
  return (hours ? hours + ':' + String(minutes).padStart(2, '0') : String(minutes)) + ':' + String(total % 60).padStart(2, '0')
}
export function PlayerChrome({ children, videoRef, session, available, loading, previous, next, settings, error }: {
  children: ReactNode; videoRef: RefObject<HTMLVideoElement | null>; session: string; available: boolean; loading: boolean;
  previous?: PartNavigation; next?: PartNavigation; settings: Setting[]; error?: string
}) {
  const surface = useRef<HTMLDivElement>(null)
  const hideTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const [state, setState] = useState({ time: 0, duration: 0, volume: 1, muted: false, paused: true })
  const [visible, setVisible] = useState(true)
  const [fullscreen, setFullscreen] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const [notice, setNotice] = useState('')
  const [native, setNative] = useState(false)
  const [theater, setTheater] = useState(false)
  const [pip, setPip] = useState(false)
  const [rate, setRate] = useState(1)
  const reveal = () => {
    clearTimeout(hideTimer.current)
    setVisible(true)
    const video = videoRef.current
    if (video && !video.paused && !video.ended) hideTimer.current = setTimeout(() => {
      if (videoRef.current === video && !video.paused && !video.ended) setVisible(false)
    }, 2800)
  }
  useEffect(() => {
    const video = videoRef.current
    if (!video) { setState(old => ({ ...old, time: 0, duration: 0, paused: true })); setVisible(true); return }
    const sync = () => setState({ time: video.currentTime || 0, duration: Number.isFinite(video.duration) ? video.duration : 0,
      volume: video.volume, muted: video.muted, paused: video.paused })
    const play = () => { sync(); reveal() }
    const pause = () => { sync(); clearTimeout(hideTimer.current); setVisible(true) }
    const nativeEnd = () => { video.controls = false; setNative(false); reveal() }
    const events = ['timeupdate', 'durationchange', 'loadedmetadata', 'volumechange', 'seeking'] as const
    for (const event of events) video.addEventListener(event, sync)
    video.addEventListener('play', play)
    video.addEventListener('playing', play)
    video.addEventListener('pause', pause)
    video.addEventListener('ended', pause)
    video.addEventListener('webkitendfullscreen', nativeEnd)
    const syncPip = () => setPip(document.pictureInPictureElement === video)
    const syncRate = () => setRate(video.playbackRate)
    video.addEventListener('enterpictureinpicture', syncPip); video.addEventListener('leavepictureinpicture', syncPip)
    video.addEventListener('ratechange', syncRate)
    sync(); syncPip(); syncRate(); reveal()
    return () => {
      video.removeEventListener('enterpictureinpicture', syncPip); video.removeEventListener('leavepictureinpicture', syncPip); video.removeEventListener('ratechange', syncRate)
      for (const event of events) video.removeEventListener(event, sync)
      video.removeEventListener('playing', play)
      video.removeEventListener('play', play); video.removeEventListener('pause', pause)
      video.removeEventListener('ended', pause); video.removeEventListener('webkitendfullscreen', nativeEnd)
      clearTimeout(hideTimer.current)
    }
  }, [session, available, videoRef])
  useEffect(() => {
    const change = () => setFullscreen(document.fullscreenElement === surface.current)
    document.addEventListener('fullscreenchange', change)
    return () => { document.removeEventListener('fullscreenchange', change); clearTimeout(hideTimer.current) }
  }, [])
  useEffect(() => {
    if (!expanded && !theater) return
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); setExpanded(false); setTheater(false) }
    }
    document.addEventListener('keydown', escape, true)
    return () => document.removeEventListener('keydown', escape, true)
  }, [expanded, theater])
  const toggle = () => {
    const video = videoRef.current
    if (!video) return
    if (video.paused) void video.play().catch(() => setNotice('Нажмите ещё раз для воспроизведения.'))
    else video.pause()
    reveal()
  }
  const seek = (time: number) => {
    const video = videoRef.current
    if (!video || !Number.isFinite(video.duration) || video.duration <= 0) return
    video.currentTime = Math.min(video.duration, Math.max(0, time))
    reveal()
  }
  const togglePip = async () => {
    const video = videoRef.current
    if (!video || !document.pictureInPictureEnabled || !video.requestPictureInPicture) return
    try {
      if (document.pictureInPictureElement === video) await document.exitPictureInPicture()
      else await video.requestPictureInPicture()
    } catch { setNotice('Картинка в картинке недоступна для этого видео.') }
  }
  const volumeBy = (delta: number) => {
    const video = videoRef.current
    if (video) { video.muted = false; video.volume = Math.max(0, Math.min(1, video.volume + delta)); reveal() }
  }
  const toggleFullscreen = async () => {
    const video = videoRef.current as (HTMLVideoElement & { webkitEnterFullscreen?: () => void }) | null
    if (!surface.current) return
    setNotice('')
    if (expanded) { setExpanded(false); return }
    if (document.fullscreenElement === surface.current) { try { await document.exitFullscreen() } catch { setNotice('Не удалось выйти из полноэкранного режима.') }; return }
    if (surface.current.requestFullscreen && document.fullscreenEnabled) {
      try { await surface.current.requestFullscreen(); return } catch {}
    }
    if (video?.webkitEnterFullscreen) {
      try { video.controls = true; setNative(true); video.webkitEnterFullscreen(); return }
      catch { video.controls = false; setNative(false) }
    }
    // Some browsers block the fullscreen API. Still enlarge the actual video to the viewport.
    setExpanded(true)
  }
  return <div ref={surface} className='hive-player-surface' data-theater={theater || undefined} data-expanded={expanded || undefined} data-fullscreen={fullscreen || undefined}
    data-controls={visible || state.paused || loading || !available || !!error ? 'visible' : 'hidden'}
    onPointerMove={reveal} onPointerDown={reveal} onFocusCapture={reveal}
    onKeyDown={event => {
      reveal()
      if ((event.target as HTMLElement).closest('button,input,select,textarea,a')) return
      if (event.key === ' ') { event.preventDefault(); toggle() }
      if (event.key === 'ArrowLeft') { event.preventDefault(); seek(state.time - 10) }
      if (event.key === 'ArrowRight') { event.preventDefault(); seek(state.time + 10) }
      if (event.key === 'ArrowUp' || event.key === 'ArrowDown') { event.preventDefault(); volumeBy(event.key === 'ArrowUp' ? .1 : -.1) }
      if (event.key.toLowerCase() === 'm' && videoRef.current) { event.preventDefault(); videoRef.current.muted = !videoRef.current.muted }
      if (event.key.toLowerCase() === 't') { event.preventDefault(); setTheater(value => !value) }
      if (event.key.toLowerCase() === 'f') { event.preventDefault(); void toggleFullscreen() }
    }}>
    <div className='hive-player-video' tabIndex={0} aria-label='Видео' onDoubleClick={() => { if (available) void toggleFullscreen() }}>
      {children}
      {available && !native && <div className='hive-player-side-navigation' data-visible={visible || state.paused || undefined}>
        {previous && <button type='button' className='hive-player-side-prev' title={previous.title} aria-label={previous.title} disabled={loading} onClick={previous.open}><ChevronLeft size={30}/></button>}
        {next && <button type='button' className='hive-player-side-next' title={next.title} aria-label={next.title} disabled={loading} onClick={next.open}><ChevronRight size={30}/></button>}
      </div>}
      {!available && loading && <p className='hive-player-wait' role='status'>Подключаем видео…</p>}
      {!!error && !available && <p className='hive-player-wait' role='status'>{error}</p>}
    </div>
    {!native && (available || loading || fullscreen || expanded) && <div className='hive-player-controls'>
      <input className='hive-player-timeline' aria-label='Позиция воспроизведения' type='range' min={0} max={state.duration || 1} step={0.1}
        value={Math.min(state.time, state.duration || 1)} disabled={!available || !state.duration} onChange={event => seek(Number(event.target.value))} />
      <div className='hive-player-controls-row'>
        <button type='button' aria-label={state.paused ? 'Воспроизвести' : 'Пауза'} disabled={!available} onClick={toggle}>{state.paused ? <Play size={22} fill='currentColor'/> : <Pause size={22} fill='currentColor'/>}</button>
        <button type='button' aria-label='Назад на 10 секунд' disabled={!available} onClick={() => seek(state.time - 10)}><RotateCcw size={18}/><small>10</small></button>
        <button type='button' aria-label='Вперёд на 10 секунд' disabled={!available} onClick={() => seek(state.time + 10)}><RotateCw size={18}/><small>10</small></button>
        <span className='hive-player-time'>{formatTime(state.time)} / {formatTime(state.duration)}</span>
        <div className='hive-player-spacer'/>
        <button type='button' aria-label={state.muted ? 'Включить звук' : 'Выключить звук'} disabled={!available} onClick={() => { if (videoRef.current) videoRef.current.muted = !videoRef.current.muted }}>{state.muted || !state.volume ? <VolumeX size={19}/> : <Volume2 size={19}/>}</button>
        <input className='hive-player-volume' type='range' min={0} max={1} step={0.05} value={state.muted ? 0 : state.volume} aria-label='Громкость' disabled={!available} onChange={event => { if (videoRef.current) { videoRef.current.muted = false; videoRef.current.volume = Number(event.target.value) } }}/>
        {settings.map(setting => <label key={setting.label} className='hive-player-setting'><span>{setting.label}</span><select aria-label={setting.label} value={setting.value} onChange={event => { setting.change(event.target.value); reveal() }}>
          {setting.options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select></label>)}
        <label className='hive-player-setting'><span>Скорость</span><select aria-label='Скорость' value={String(rate)} onChange={event => { if (videoRef.current) videoRef.current.playbackRate = Number(event.target.value) }}>
          {[.5,.75,1,1.25,1.5,1.75,2].map(value => <option key={value} value={value}>{value}×</option>)}</select></label>
        {document.pictureInPictureEnabled && <button type='button' aria-pressed={pip} aria-label='Картинка в картинке' disabled={!available} onClick={() => void togglePip()}><PictureInPicture2 size={19}/></button>}
        <button type='button' aria-pressed={theater} aria-label='Кинотеатральный режим' disabled={!available} onClick={() => setTheater(value => !value)}><Monitor size={19}/></button>
        <button type='button' aria-label={fullscreen || expanded ? 'Выйти из полноэкранного режима' : 'Полноэкранный режим'} disabled={!available && !fullscreen && !expanded} onClick={() => void toggleFullscreen()}>{fullscreen || expanded ? <Minimize size={20}/> : <Maximize size={20}/>}</button>
      </div>
      {notice && <p role='status'>{notice}</p>}
    </div>}
  </div>
}

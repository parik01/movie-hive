import { getPersistentSettings, updatePersistentSetting } from '@/utils/settings'
import { seekThumbnailAt, validSegment, type PlaybackSource } from './series-playback'
import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { chooseRemoteDevice, remoteConnected, type RemoteVideo } from './remote-playback'
import type { PlaybackPhase } from './film-card-playback'
import { Cast, ChevronLeft, ChevronRight, Maximize, Minimize, PictureInPicture2, Monitor, Pause, Play, RotateCcw, RotateCw, Volume2, VolumeX } from 'lucide-react'

export type PartNavigation = { title: string; open: () => void }
type Option = { value: string; label: string }
export type PlayerSetting = { label: string; value: string; options: Option[]; change: (value: string) => void; note?:string; disabled?:boolean }
function SettingFields({settings,onChange}:{settings:PlayerSetting[];onChange?:()=>void}){
 return <>{settings.map(setting=><label key={setting.label} className='hive-player-external-setting' data-setting={setting.label}><span>{setting.label==='Качество видео'?'Качество':setting.label}</span><select aria-label={setting.label} value={setting.value} disabled={setting.disabled} onChange={event=>{setting.change(event.target.value);onChange?.()}}>{setting.options.map(option=><option key={option.value} value={option.value}>{option.label}</option>)}</select>{setting.note&&<strong className='hive-player-provider-note'>{setting.note}</strong>}</label>)}</>
}
function formatTime(seconds: number) {
  const total = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0))
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor(total / 60) % 60
  return (hours ? hours + ':' + String(minutes).padStart(2, '0') : String(minutes)) + ':' + String(total % 60).padStart(2, '0')
}
// Do not carry a previous cropped desktop frame onto a phone or tablet.
const compactPlayback = () => typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse), (max-width: 700px)').matches
export function PlayerChrome({ children, videoRef, session, available, loading, phase, onCancel, previous, next, settings, error, segments, upNext }: {
  children: ReactNode; videoRef: RefObject<HTMLVideoElement | null>; session: string; available: boolean; loading: boolean;
  phase?:PlaybackPhase;onCancel?:()=>void;previous?: PartNavigation; next?: PartNavigation; settings: PlayerSetting[]; error?: string; segments?: Pick<PlaybackSource, 'intro' | 'credits' | 'thumbnails'>;
  upNext?: { label: string; seconds?: number; open: () => void; cancel: () => void }
}) {
  const surface = useRef<HTMLDivElement>(null)
  const hideTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const [state, setState] = useState({ time: 0, duration: 0, volume: 1, muted: false, paused: true })
  const [visible, setVisible] = useState(true)
  const [buffered, setBuffered] = useState<{start:number;end:number}[]>([])
  const [hoverTime, setHoverTime] = useState<number>()
  const [optionsOpen,setOptionsOpen] = useState(false)
  const [fullscreen, setFullscreen] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const [notice, setNotice] = useState('')
  const [casting,setCasting]=useState(false)
  const [castPending,setCastPending]=useState(false)
  const [castHelp,setCastHelp]=useState('')
  const [native, setNative] = useState(false)
  const [theater, setTheater] = useState(false)
  const [pip, setPip] = useState(false)
  const [rate, setRate] = useState(1)
  const [fill, setFill] = useState(() => !compactPlayback() && !!getPersistentSettings().playbackFill)
  const [tracks, setTracks] = useState<TextTrack[]>([])
  const [subtitle, setSubtitle] = useState(-1)
  const [delay, setDelay] = useState(0)
  const subtitleChoice = useRef('')
  const cueTimes = useRef(new WeakMap<TextTrackCue, { start: number; end: number }>())
  const lastTouchAt = useRef(0)
  const lastTap = useRef<{ time: number; side: number } | undefined>(undefined)
  const quietFullscreenSeek = useRef(false)
  const reveal = () => {
    quietFullscreenSeek.current = false
    clearTimeout(hideTimer.current)
    setVisible(true)
    const video = videoRef.current
    if (video && !video.paused && !video.ended) hideTimer.current = setTimeout(() => {
      if (videoRef.current === video && !video.paused && !video.ended) setVisible(false)
    }, 2800)
  }
  useEffect(()=>{
    const video=videoRef.current as RemoteVideo|null
    const update=()=>{const connected=remoteConnected(video);setCasting(connected);if(connected)setCastHelp('Трансляция подключена.')}
    setCastHelp('');setCastPending(false);update()
    if(!video)return
    video.remote?.addEventListener('connect',update);video.remote?.addEventListener('disconnect',update);video.remote?.addEventListener('connecting',update)
    video.addEventListener('webkitcurrentplaybacktargetiswirelesschanged',update)
    return()=>{video.remote?.removeEventListener('connect',update);video.remote?.removeEventListener('disconnect',update);video.remote?.removeEventListener('connecting',update);video.removeEventListener('webkitcurrentplaybacktargetiswirelesschanged',update)}
  },[session,available,videoRef])
  useEffect(() => {
    const video = videoRef.current
    if (!video) { setState(old => ({ ...old, time: 0, duration: 0, paused: true })); setBuffered([]); setVisible(true); return }
    const saved = getPersistentSettings()
    if (typeof saved.playbackVolume === 'number' && Number.isFinite(saved.playbackVolume)) video.volume = Math.min(1, Math.max(0, saved.playbackVolume))
    if (typeof saved.playbackMuted === 'boolean') video.muted = saved.playbackMuted
    if ([.5,.75,1,1.25,1.5,1.75,2].includes(saved.playbackRate ?? 0)) video.playbackRate = saved.playbackRate!
    const rememberVolume = () => { updatePersistentSetting('playbackVolume', video.volume); updatePersistentSetting('playbackMuted', video.muted) }
    video.addEventListener('volumechange', rememberVolume)
    const list = video.textTracks
    const refreshTracks = () => {
      const items = Array.from(list).filter(track => track.kind === 'subtitles' || track.kind === 'captions')
      const index = subtitleChoice.current ? items.findIndex(track => (track.language + ':' + track.label) === subtitleChoice.current) : items.findIndex(track => track.mode === 'showing')
      if (index >= 0) items[index].mode = 'showing'
      setTracks(items); setSubtitle(index)
    }
    list.addEventListener?.('addtrack', refreshTracks); list.addEventListener?.('removetrack', refreshTracks)
    refreshTracks()
    const sync = () => setState({ time: video.currentTime || 0, duration: Number.isFinite(video.duration) ? video.duration : 0,
      volume: video.volume, muted: video.muted, paused: video.paused })
    const play = () => { sync(); reveal() }
    // Seeking can dispatch another `playing` event after buffering. Do not
    // reopen the controls in response to a quiet fullscreen keyboard seek.
    const playing = () => { sync(); if (!quietFullscreenSeek.current) reveal() }
    const pause = () => { sync(); quietFullscreenSeek.current = false; clearTimeout(hideTimer.current); setVisible(true) }
    const nativeEnd = () => { video.controls = false; setNative(false); reveal() }
    const syncBuffer = () => { const duration=video.duration; if(!Number.isFinite(duration)||duration<=0){setBuffered([]);return} const ranges=Array.from({length:video.buffered.length},(_,i)=>({start:Math.max(0,video.buffered.start(i)/duration*100),end:Math.min(100,video.buffered.end(i)/duration*100)}));setBuffered(old=>JSON.stringify(old)===JSON.stringify(ranges)?old:ranges) }
    video.addEventListener('progress',syncBuffer);video.addEventListener('durationchange',syncBuffer);syncBuffer()
    const events = ['timeupdate', 'durationchange', 'loadedmetadata', 'volumechange', 'seeking'] as const
    for (const event of events) video.addEventListener(event, sync)
    video.addEventListener('play', play)
    video.addEventListener('playing', playing)
    video.addEventListener('pause', pause)
    video.addEventListener('ended', pause)
    video.addEventListener('webkitendfullscreen', nativeEnd)
    const syncPip = () => setPip(document.pictureInPictureElement === video)
    const syncRate = () => { setRate(video.playbackRate); updatePersistentSetting('playbackRate', video.playbackRate) }
    video.addEventListener('enterpictureinpicture', syncPip); video.addEventListener('leavepictureinpicture', syncPip)
    video.addEventListener('ratechange', syncRate)
    sync(); syncPip(); syncRate(); reveal()
    return () => {
      video.removeEventListener('volumechange', rememberVolume)
      video.removeEventListener('progress',syncBuffer);video.removeEventListener('durationchange',syncBuffer)
      list.removeEventListener?.('addtrack', refreshTracks); list.removeEventListener?.('removetrack', refreshTracks)
      video.removeEventListener('enterpictureinpicture', syncPip); video.removeEventListener('leavepictureinpicture', syncPip); video.removeEventListener('ratechange', syncRate)
      for (const event of events) video.removeEventListener(event, sync)
      video.removeEventListener('playing', playing)
      video.removeEventListener('play', play); video.removeEventListener('pause', pause)
      video.removeEventListener('ended', pause); video.removeEventListener('webkitendfullscreen', nativeEnd)
      clearTimeout(hideTimer.current)
    }
  }, [session, available, videoRef])
  useEffect(() => {
    const change = () => { quietFullscreenSeek.current = false; setFullscreen(document.fullscreenElement === surface.current) }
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
  useEffect(() => {
    const track = tracks[subtitle]
    if (!track) return
    const adjust = () => {
      for (const cue of Array.from(track.cues ?? [])) {
        const old = cueTimes.current.get(cue) ?? { start: cue.startTime, end: cue.endTime }
        cueTimes.current.set(cue, old)
        const start = Math.max(0, old.start + delay), end = Math.max(start + .01, old.end + delay)
        if (cue.startTime === start && cue.endTime === end) continue
        try { if (start > cue.endTime) cue.endTime = end; cue.startTime = start; cue.endTime = end } catch {}
      }
    }
    adjust()
    track.addEventListener('cuechange', adjust)
    const timer = window.setInterval(adjust, 1000)
    return () => { window.clearInterval(timer); track.removeEventListener('cuechange', adjust) }
  }, [tracks, subtitle, delay])
  const toggle = () => {
    const video = videoRef.current
    if (!video) return
    if (video.paused) void video.play().catch(() => setNotice('Нажмите ещё раз для воспроизведения.'))
    else video.pause()
    reveal()
  }
  const seek = (time: number, showControls = true) => {
    const video = videoRef.current
    if (!video || !Number.isFinite(video.duration) || video.duration <= 0) return
    video.currentTime = Math.min(video.duration, Math.max(0, time))
    if (showControls) reveal()
  }
  const togglePip = async () => {
    const video = videoRef.current
    if (!video || !document.pictureInPictureEnabled || !video.requestPictureInPicture) return
    try {
      if (document.pictureInPictureElement === video) await document.exitPictureInPicture()
      else await video.requestPictureInPicture()
    } catch { setNotice('Картинка в картинке недоступна для этого видео.') }
  }
  const volumeBy = (delta: number, showControls = true) => {
    const video = videoRef.current
    if (video) { video.muted = false; video.volume = Math.max(0, Math.min(1, video.volume + delta)); if (showControls) reveal() }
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
    // The native mobile player hides our framing controls; use the in-page
    // viewport fallback when browser fullscreen is unavailable.
    if (!compactPlayback() && video?.webkitEnterFullscreen) {
      try { video.controls = true; setNative(true); video.webkitEnterFullscreen(); return }
      catch { video.controls = false; setNative(false) }
    }
    // Some browsers block the fullscreen API. Still enlarge the actual video to the viewport.
    setExpanded(true)
  }
  useEffect(() => {
    if (!available) return
    const onPlaybackKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.isComposing || native) return
      const video = videoRef.current
      const area = surface.current
      if (!video || !area?.isConnected || area.closest('[hidden],[inert],[aria-hidden="true"]')) return
      const target=event.target instanceof Element?event.target:null
      if (target?.closest('input,textarea,select,[contenteditable]:not([contenteditable="false"]),[role="textbox"],[role="combobox"],[role="slider"]')) return
      const dialog=target?.closest('[role="dialog"]')
      if(dialog&&!dialog.contains(area))return
      if(document.fullscreenElement&&!document.fullscreenElement.contains(area))return
      if(target?.closest('button,a,[role=button]')&&!area.contains(target))return
      const key=event.key.toLowerCase()
      if(key==='f'||key==='m'){event.preventDefault();if(event.repeat)return;if(key==='f')void toggleFullscreen();else video.muted=!video.muted;return}
      if (![' ','ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key)) return
      if(event.key===' '&&event.repeat){event.preventDefault();return}
      event.preventDefault()
      if(event.key===' '){toggle();return}
      const quiet = expanded || document.fullscreenElement === area
      if(event.key==='ArrowLeft'||event.key==='ArrowRight'){
        if(quiet) quietFullscreenSeek.current = true
        seek(video.currentTime+(event.key==='ArrowRight'?10:-10), !quiet);return
      }
      volumeBy(event.key==='ArrowUp'?.1:-.1, !quiet)
    }
    document.addEventListener('keydown',onPlaybackKey,true)
    return()=>document.removeEventListener('keydown',onPlaybackKey,true)
  },[available,session,native,expanded,videoRef])
  const immersive=fullscreen||expanded||theater
  const hoverThumbnail=hoverTime===undefined?undefined:seekThumbnailAt(segments?.thumbnails,hoverTime,location.href)
  return <><div ref={surface} className='hive-player-surface' data-theater={theater || undefined} data-expanded={expanded || undefined} data-fullscreen={fullscreen || undefined} data-fill={fill || undefined}
    data-controls={visible || (immersive&&optionsOpen) || state.paused || loading || phase==='connecting' || phase==='buffering' || !available || !!error || !!upNext ? 'visible' : 'hidden'}
    onPointerMove={reveal} onPointerDown={reveal} onFocusCapture={reveal}
    onKeyDown={event => {
      if (event.defaultPrevented) return
      reveal()
      if ((event.target as HTMLElement).closest('button,input,select,textarea,a')) return
      if (event.key.toLowerCase() === 'm' && videoRef.current) { event.preventDefault(); videoRef.current.muted = !videoRef.current.muted }
      if (event.key.toLowerCase() === 't') { event.preventDefault(); setTheater(value => !value) }
      if (event.key.toLowerCase() === 'f') { event.preventDefault(); void toggleFullscreen() }
    }}>
    <div className='hive-player-video' tabIndex={0} aria-label='Видео' onDoubleClick={event => { if (available && Date.now() - lastTouchAt.current > 500 && !(event.target as HTMLElement).closest('button,select,input')) void toggleFullscreen() }}
      onPointerUp={event => {
        if (event.pointerType !== 'touch' || !available || (event.target as HTMLElement).closest('button,select,input')) return
        lastTouchAt.current = Date.now()
        const rect = event.currentTarget.getBoundingClientRect(), x = (event.clientX - rect.left) / rect.width
        const side = x < .35 ? -1 : x > .65 ? 1 : 0, now = Date.now(), last = lastTap.current
        if (side && last?.side === side && now - last.time < 350) { seek((videoRef.current?.currentTime ?? state.time) + side * 10); lastTap.current = undefined }
        else lastTap.current = { time: now, side }
      }}>
      {children}
      {available && !native && <div className='hive-player-episode-actions'>
        {validSegment(segments?.intro, state.duration, state.time) && <button type='button' onClick={() => seek(segments!.intro!.end)}>Пропустить заставку</button>}
        {validSegment(segments?.credits, state.duration, state.time) && <button type='button' onClick={() => next ? next.open() : seek(segments!.credits!.end)}>Пропустить титры</button>}
        {upNext && <section aria-label='Следующая серия'><strong>{upNext.label}</strong>{upNext.seconds !== undefined && <span>Через {upNext.seconds} с</span>}<button type='button' onClick={upNext.open}>Смотреть сейчас</button><button type='button' onClick={upNext.cancel}>Отмена</button></section>}
      </div>}
      {available && !native && <div className='hive-player-side-navigation' data-visible={visible || state.paused || undefined}>
        {previous && <button type='button' className='hive-player-side-prev' title={previous.title} aria-label={previous.title} disabled={loading} onClick={previous.open}><ChevronLeft size={30}/></button>}
        {next && <button type='button' className='hive-player-side-next' title={next.title} aria-label={next.title} disabled={loading} onClick={next.open}><ChevronRight size={30}/></button>}
      </div>}
      {!error&&(loading||phase==='connecting'||phase==='buffering')&&<div className='hive-player-wait hive-player-stage' role='status'><span>{phase==='buffering'?'Буферизация…':phase==='connecting'?'Подключаем видео…':'Ищем источник…'}</span>{onCancel&&<button type='button' onClick={onCancel}>Отмена</button>}</div>}
      {!!error && !available && <p className='hive-player-wait' role='status'>{error}</p>}
    </div>
    {castHelp&&<div className='hive-player-cast-help' role='status'><span>{castHelp}</span><button type='button' aria-label='Закрыть подсказку трансляции' onClick={()=>setCastHelp('')}>×</button></div>}
    {!native && (available || loading || fullscreen || expanded) && <div className='hive-player-controls'>
      <div className='hive-player-timeline-wrap' onPointerMove={event=>{if(!state.duration)return;const r=event.currentTarget.getBoundingClientRect();setHoverTime(Math.max(0,Math.min(1,(event.clientX-r.left)/Math.max(1,r.width)))*state.duration)}} onPointerLeave={()=>setHoverTime(undefined)}><div className='hive-player-buffer' aria-hidden='true'>{buffered.map((range,i)=><span key={i} style={{left:range.start+'%',width:(range.end-range.start)+'%'}}/>)}<span className='hive-player-played' style={{width:state.duration?Math.min(100,state.time/state.duration*100)+'%':'0%'}}/></div>{hoverTime!==undefined&&state.duration>0&&<span className='hive-player-hover-time' style={{left:Math.max(5,Math.min(95,hoverTime/state.duration*100))+'%'}}>{hoverThumbnail&&<img src={hoverThumbnail} alt='' decoding='async'/>}{formatTime(hoverTime)}</span>}<input className='hive-player-timeline' aria-label='Позиция воспроизведения' type='range' min={0} max={state.duration || 1} step={0.1}
        value={Math.min(state.time, state.duration || 1)} disabled={!available || !state.duration} onChange={event => seek(Number(event.target.value))} /></div>
      <div className='hive-player-controls-row'>
        <button type='button' aria-label={state.paused ? 'Воспроизвести' : 'Пауза'} disabled={!available} onClick={toggle}>{state.paused ? <Play size={22} fill='currentColor'/> : <Pause size={22} fill='currentColor'/>}</button>
        <button type='button' aria-label='Назад на 10 секунд' disabled={!available} onClick={() => seek(state.time - 10)}><RotateCcw size={18}/><small>10</small></button>
        <button type='button' aria-label='Вперёд на 10 секунд' disabled={!available} onClick={() => seek(state.time + 10)}><RotateCw size={18}/><small>10</small></button>
        <span className='hive-player-time'>{formatTime(state.time)} / {formatTime(state.duration)}</span>
        <div className='hive-player-spacer'/>
        <button type='button' aria-label={state.muted ? 'Включить звук' : 'Выключить звук'} disabled={!available} onClick={() => { if (videoRef.current) videoRef.current.muted = !videoRef.current.muted }}>{state.muted || !state.volume ? <VolumeX size={19}/> : <Volume2 size={19}/>}</button>
        <input className='hive-player-volume' type='range' min={0} max={1} step={0.05} value={state.muted ? 0 : state.volume} aria-label='Громкость' disabled={!available} onChange={event => { if (videoRef.current) { videoRef.current.muted = false; videoRef.current.volume = Number(event.target.value) } }}/>
        {immersive&&settings.length>0&&<><button type='button' aria-label='Настройки плеера' aria-expanded={optionsOpen} onClick={()=>{setOptionsOpen(v=>!v);reveal()}}>⚙</button><div className='hive-player-extra-settings' data-open={optionsOpen||undefined}><SettingFields settings={settings} onChange={reveal}/></div></>}
        {!!tracks.length && <label className='hive-player-setting hive-player-inline-setting'><span className='sr-only'>Субтитры</span><select aria-label='Субтитры' value={subtitle} onChange={event => {
          const index = Number(event.target.value); subtitleChoice.current = index < 0 ? '' : tracks[index].language + ':' + tracks[index].label
          tracks.forEach((track,i) => { track.mode = i === index ? 'showing' : 'disabled' }); setSubtitle(index)
        }}><option value={-1}>Субт.: выкл.</option>{tracks.map((track,i) => <option key={i} value={i}>{track.label || track.language || 'Дорожка ' + (i+1)}</option>)}</select></label>}
        {subtitle >= 0 && <label className='hive-player-setting'><span>Задержка субтитров</span><select aria-label='Задержка субтитров' value={delay} onChange={event => setDelay(Number(event.target.value))}>{[-3,-2,-1,-.5,0,.5,1,2,3].map(value => <option key={value} value={value}>{value} с</option>)}</select></label>}
        <button type='button' className='hive-player-framing' aria-label='Кадрирование' aria-pressed={fill} title={fill ? 'Заполнение экрана с обрезкой · показать кадр целиком' : 'Кадр целиком · заполнить экран с обрезкой'} disabled={!available} onClick={() => { const next = !fill; setFill(next); if (!compactPlayback()) updatePersistentSetting('playbackFill', next); reveal() }}><span aria-hidden='true'>▣</span><span className='hive-player-framing-label'>{fill ? 'Заполнить' : 'Целиком'}</span></button>
        <label className='hive-player-setting hive-player-inline-setting'><span className='sr-only'>Скорость</span><select aria-label='Скорость' value={String(rate)} onChange={event => { if (videoRef.current) videoRef.current.playbackRate = Number(event.target.value) }}>
          {[.5,.75,1,1.25,1.5,1.75,2].map(value => <option key={value} value={value}>{value}×</option>)}</select></label>
        {document.pictureInPictureEnabled && <button type='button' aria-pressed={pip} aria-label='Картинка в картинке' disabled={!available} onClick={() => void togglePip()}><PictureInPicture2 size={19}/></button>}
        <button type='button' aria-pressed={theater} title='Кинотеатральный режим (на этом экране)' aria-label='Кинотеатральный режим' disabled={!available} onClick={() => setTheater(value => !value)}><Monitor size={19}/></button>
        <button type='button' aria-pressed={casting} title='На телевизор или другое устройство' aria-label='На телевизор' disabled={!available||castPending} onClick={()=>{setCastPending(true);setCastHelp('');const video=videoRef.current as RemoteVideo|null;void chooseRemoteDevice(video).then(message=>{if(videoRef.current===video){setCastHelp(message);setCasting(remoteConnected(video))}}).finally(()=>{if(videoRef.current===video)setCastPending(false)})}}><Cast size={19}/></button>
        <button type='button' aria-label={fullscreen || expanded ? 'Выйти из полноэкранного режима' : 'Полноэкранный режим'} disabled={!available && !fullscreen && !expanded} onClick={() => void toggleFullscreen()}>{fullscreen || expanded ? <Minimize size={20}/> : <Maximize size={20}/>}</button>
      </div>
      {notice && <p role='status'>{notice}</p>}
    </div>}
  </div>{!immersive&&settings.length>0&&<div className='hive-player-external-settings' role='group' aria-label='Настройки воспроизведения'><SettingFields settings={settings}/></div>}</>
}

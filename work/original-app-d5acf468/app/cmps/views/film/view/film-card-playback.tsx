import { Play } from 'lucide-react'
import { createWatchActivityTracker, localWatchDay } from '@/store/watch-history'
import { useEffect, useRef, useState } from 'react'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/cmps/ui/select'
import type { Film } from '@/vf/utils/films'
import { episodeKey, isEpisodeComplete, resumablePlayback, useLibrary, type EpisodeProgress, type FilmPlaybackPreference } from '@/store/library'
import { posterUrl, snapshotFilm } from '@/utils/film-presentation'
import { isRussianDub } from '@/utils/playback-audio'
import { getPersistentSettings, updatePersistentSetting } from '@/utils/settings'
import { loadCatalogEpisodes } from './local-catalog'
import type { CatalogEpisode } from './episode-provider'
import { EpisodeGrid } from './episode-grid'
import { PlayerChrome, type PartNavigation } from './player-chrome'
import type Hls from 'hls.js'
import { streamFormat, playbackBufferConfig, createRecoveryBudget, createPlaybackDiagnostics } from './playback-performance'

type Source = { label: string; url: string }
type AudioOption = { index: number; label: string; language: string; dubbed: boolean }
const nextEpisodeDelay = 5

function closestQuality(heights: number[], preferred: number) {
  let match = -1
  for (const [index, height] of heights.entries()) {
    if (!height) continue
    if (match < 0 || Math.abs(height - preferred) < Math.abs(heights[match] - preferred) ||
      (Math.abs(height - preferred) === Math.abs(heights[match] - preferred) && height < heights[match])) match = index
  }
  return match
}
const movieProviders: Record<string, string> = { veoveo: 'VeoVeo', kinogo: 'Kinogo', lordfilm: 'LordFilm' }
const animeProviders: Record<string, string> = { aniliberty: 'AniLiberty', kodik: 'Kodik', ...movieProviders }
const animeMovieProviders: Record<string, string> = { kodik: 'Kodik', ...movieProviders }

export function FilmCardPlayback({ film, progress, autoResume = false, previousPart, nextPart }: { film: Film; progress?: EpisodeProgress | null; autoResume?: boolean; previousPart?: PartNavigation; nextPart?: PartNavigation }) {
  const episodic = film.mediaType === 'tv'
  const entry = useLibrary(state => state.films[film.tmdbId])
  const [libraryOwner] = useState(() => useLibrary.getState().ownerId)
  const [initialPlayback] = useState(() => resumablePlayback(entry))
  const lastEpisode = initialPlayback?.[0].split(':').map(Number)
  const nextEpisode = initialPlayback?.[1].time === 0 ? initialPlayback[1].nextEpisode : undefined
  const providerNames = film.kind === 'anime' ? (episodic ? animeProviders : animeMovieProviders) : movieProviders
  const [settings, setSettings] = useState(getPersistentSettings)
  const audioPreference = settings.audioPreference ?? 'dub'
  const [season, setSeason] = useState(String(nextEpisode?.season ?? lastEpisode?.[0] ?? progress?.season ?? 1))
  const [episode, setEpisode] = useState(String(nextEpisode?.episode ?? lastEpisode?.[1] ?? progress?.episode ?? 1))
  const [episodes, setEpisodes] = useState<CatalogEpisode[]>()
  const [sources, setSources] = useState<Source[]>([])
  const [quality, setQuality] = useState(0)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [provider, setProvider] = useState(() => {
    const saved = entry?.playbackPreference?.provider
    return saved && Object.hasOwn(providerNames, saved) ? saved : 'auto'
  })
  const [activeProvider, setActiveProvider] = useState('')
  const attemptedProviders = useRef(new Set<string>())
  const [fallbackNote, setFallbackNote] = useState('')
  const [hlsLevels, setHlsLevels] = useState<{ index: number; label: string }[]>([])
  const [hlsLevel, setHlsLevel] = useState(-1)
  const [audioOptions, setAudioOptions] = useState<AudioOption[]>([])
  const [audioIndex, setAudioIndex] = useState(-1)
  const preferredAudio = useRef<typeof settings.lastAudio>(undefined)
  const [upNext, setUpNext] = useState<{ target: EpisodeProgress; seconds: number }>()
  const hlsRef = useRef<Hls | null>(null)
  const request = useRef<AbortController | undefined>(undefined)
  const player = useRef<HTMLVideoElement>(null)
  const resume = useRef({ time: 0, play: true })
  const [playbackTarget, setPlaybackTarget] = useState<EpisodeProgress>()
  const [sessionId, setSessionId] = useState(0)
  const lastSaved = useRef(0)
  const [watchTracker] = useState(createWatchActivityTracker)
  const [watchSession] = useState(() => crypto.randomUUID())
  const lastActivity = useRef<{ day: string; key: string } | undefined>(undefined)
  const lastActivitySave = useRef(0)
  function flushWatchTime() {
    if (!lastActivity.current || useLibrary.getState().ownerId !== libraryOwner) return
    const { day, key } = lastActivity.current
    const { seconds, nightSeconds } = watchTracker.totals(day, key)
    if (seconds > 0) useLibrary.getState().recordWatchTime(film.tmdbId, day, watchSession + ':' + key, key, seconds, nightSeconds, snapshotFilm(film))
    lastActivitySave.current = Date.now()
  }
  const startupStarted = useRef(0)
  const initializedVideo = useRef<HTMLVideoElement | null>(null)
  const source = sources[quality]
  const positionKey = (target?: EpisodeProgress) => target ? episodeKey(target.season, target.episode) : 'movie'
  const rememberPreference = (patch: FilmPlaybackPreference) => {
    const library = useLibrary.getState()
    if (library.ownerId !== libraryOwner) return
    const previous = library.films[film.tmdbId]?.playbackPreference ?? {}
    library.updateFilm(film.tmdbId, { playbackPreference: { ...previous, ...patch }, details: snapshotFilm(film) })
  }
  const rememberedQuality = () => {
    const saved = useLibrary.getState().films[film.tmdbId]?.playbackPreference?.quality
    return saved === 'auto' || (saved && /^\d{3,4}$/.test(saved)) ? saved : undefined
  }

  useEffect(() => () => { request.current?.abort(); request.current = undefined }, [])
  useEffect(() => {
    if (!upNext) return
    const timer = window.setTimeout(() => {
      if (upNext.seconds > 1) setUpNext({ ...upNext, seconds: upNext.seconds - 1 })
      else void start(provider, upNext.target)
    }, 1000)
    return () => window.clearTimeout(timer)
  }, [upNext, provider])
  useEffect(() => {
    if (!episodic) return
    const controller = new AbortController()
    loadCatalogEpisodes(film.tmdbId, film.imdbId, controller.signal).then(result => {
      if (!controller.signal.aborted) setEpisodes(result)
    }).catch(() => { if (!controller.signal.aborted) setEpisodes([]) })
    return () => controller.abort()
  }, [episodic, film.tmdbId, film.imdbId])

  useEffect(() => {
    if (!autoResume) return
    const timer = window.setTimeout(() => { void start() }, 0)
    return () => window.clearTimeout(timer)
  }, [autoResume])

  function savePosition(video: HTMLVideoElement, target: EpisodeProgress | undefined, completed = false) {
    if (useLibrary.getState().ownerId !== libraryOwner) return
    if (!Number.isFinite(video.duration) || video.duration <= 0 || video.currentTime < 1) return
    const key = positionKey(target)
    const existing = useLibrary.getState().films[film.tmdbId]?.playback?.[key]
    if (!completed && existing?.completed && video.currentTime >= video.duration - 1) return
    if (!completed && existing && !existing.completed && existing.time === Math.floor(video.currentTime)
      && existing.duration === Math.round(video.duration)) { lastSaved.current = Date.now(); return }
    const index = completed && target ? episodes?.findIndex(item => item.season === target.season && item.episode === target.episode) ?? -1 : -1
    const next = index >= 0 ? episodes?.slice(index + 1).find(item => !isEpisodeComplete(entry, item)) : undefined
    useLibrary.getState().recordPlayback(film.tmdbId, key, {
      time: completed ? 0 : Math.floor(video.currentTime),
      duration: Math.round(video.duration),
      completed,
      ...(completed && { nextEpisode: next && { season: next.season, episode: next.episode }, seriesEnded: index >= 0 && !next }),
    }, snapshotFilm(film))
    lastSaved.current = Date.now()
  }

  const saveLatest = useRef(savePosition)
  saveLatest.current = savePosition

  useEffect(() => {
    const video = player.current
    if (!video || !source) return
    const target = playbackTarget
    watchTracker.reset()
    const saveOnExit = () => { flushWatchTime(); saveLatest.current(video, target) }
    window.addEventListener('pagehide', saveOnExit)
    const controller = new AbortController()
    let instance: Hls | null = null
    let retryTimer: number | undefined
    let probeTimer: number | undefined
    const recover = createRecoveryBudget()
    const metrics = createPlaybackDiagnostics(startupStarted.current || performance.now())
    const onPlaying = () => metrics.playing()
    const onWaiting = () => { if (!video.paused && !video.seeking) metrics.waiting() }
    const onPause = () => metrics.paused()
    const onVideoError = () => metrics.error()
    video.addEventListener('playing', onPlaying)
    video.addEventListener('waiting', onWaiting)
    video.addEventListener('pause', onPause)
    video.addEventListener('seeking', onPause)
    video.addEventListener('error', onVideoError)
    setHlsLevels([])
    setHlsLevel(-1)
    setAudioOptions([])
    setAudioIndex(-1)

    async function attach() {
      try {
        let format = streamFormat(source!.url, window.location.href)
        if (format === 'unknown') {
          probeTimer = window.setTimeout(() => {
            metrics.error()
            setError('Источник не ответил. Попробуйте ещё раз.')
            controller.abort()
          }, 12_000)
          try {
            const probe = await fetch(source!.url, { headers: { Range: 'bytes=0-0' }, signal: controller.signal })
            const ok = probe.ok
            format = /mpegurl/i.test(probe.headers.get('content-type') ?? '') ? 'hls' : 'file'
            await probe.body?.cancel()
            if (!ok) throw new Error('Источник недоступен')
          } finally {
            window.clearTimeout(probeTimer)
          }
        }
        if (controller.signal.aborted) return
        if (format !== 'hls') {
          video!.src = source!.url
          return
        }
        const { default: HlsPlayer } = await import('hls.js')
        if (controller.signal.aborted) return
        if (!HlsPlayer.isSupported()) {
          if (video!.canPlayType('application/vnd.apple.mpegurl')) { video!.src = source!.url; return }
          throw new Error('HLS недоступен в этом браузере')
        }
        instance = new HlsPlayer(playbackBufferConfig(window.matchMedia('(max-width: 660px), (pointer: coarse)').matches))
        hlsRef.current = instance
        const hls = instance
        const updateAudio = () => {
          const options = hls.audioTracks.flatMap((track, index) => {
            const name = track.name?.trim()
            const dubbed = isRussianDub(name ?? '', track.lang)
            return [{ index, label: name || track.lang || `Дорожка ${index + 1}`, language: track.lang ?? '', dubbed }]
          })
          setAudioOptions(options)

          const remembered = preferredAudio.current ?? (audioPreference === 'last' ? settings.lastAudio : undefined)
          const preferred = options.find(option => option.label === remembered?.label && option.language === remembered?.language)
          const active = options.find(option => option.index === hls.audioTrack)
          const selected = preferred ?? (audioPreference === 'dub' ? options.find(option => option.dubbed) : undefined) ?? active ?? options[0]
          setAudioIndex(selected?.index ?? -1)
          if (selected && selected.index !== hls.audioTrack) hls.audioTrack = selected.index
        }
        hls.on(HlsPlayer.Events.AUDIO_TRACKS_UPDATED, () => {
          queueMicrotask(() => { if (!controller.signal.aborted) updateAudio() })
        })
        hls.on(HlsPlayer.Events.AUDIO_TRACK_SWITCHED, (_event, { id }) => { if (!controller.signal.aborted) setAudioIndex(id) })
        instance.on(HlsPlayer.Events.MANIFEST_PARSED, () => {
          if (!instance || controller.signal.aborted) return
          const levels = instance.levels.map((level, index) => ({ index, label: level.height ? `${level.height}p` : `${Math.round(level.bitrate / 1000)} кбит/с` }))
          setHlsLevels(levels)
          const quality = rememberedQuality() ?? settings.playbackQuality ?? 'auto'
          const preferred = quality === 'auto' ? -1 : closestQuality(instance.levels.map(level => level.height), Number(quality))
          instance.startLevel = preferred
          setHlsLevel(preferred)
          if (preferred >= 0) instance.loadLevel = preferred
        })
        instance.on(HlsPlayer.Events.ERROR, (_event, data) => {
          if (!data.fatal || controller.signal.aborted) return
          metrics.error()
          if (retryTimer !== undefined) return
          const terminal = () => {
            hls.stopLoad()
            setError('Не удалось загрузить видео. Попробуйте другой источник.')
          }
          if (data.type === HlsPlayer.ErrorTypes.NETWORK_ERROR && recover('network')) {
            metrics.recovery()
            retryTimer = window.setTimeout(() => {
              retryTimer = undefined
              if (controller.signal.aborted) return
              try {
                if (hls.levels.length === 0) hls.loadSource(source!.url)
                else hls.startLoad(video!.currentTime || -1)
              } catch { terminal() }
            }, 1000)
          } else if (data.type === HlsPlayer.ErrorTypes.MEDIA_ERROR && recover('media')) {
            metrics.recovery()
            try { hls.recoverMediaError() } catch { terminal() }
          } else terminal()
        })
        instance.loadSource(source!.url)
        instance.attachMedia(video!)
      } catch {
        if (!controller.signal.aborted) { metrics.error(); setError('Не удалось загрузить видео. Попробуйте другой источник.') }
      }
    }
    void attach()
    return () => {
      saveOnExit()
      window.removeEventListener('pagehide', saveOnExit)
      controller.abort()
      window.clearTimeout(retryTimer)
      window.clearTimeout(probeTimer)
      video.removeEventListener('playing', onPlaying)
      video.removeEventListener('waiting', onWaiting)
      video.removeEventListener('pause', onPause)
      video.removeEventListener('seeking', onPause)
      video.removeEventListener('error', onVideoError)
      metrics.finish()
      if (initializedVideo.current === video) initializedVideo.current = null
      instance?.destroy()
      if (hlsRef.current === instance) hlsRef.current = null
      video.pause()
      video.removeAttribute('src')
      video.load()
    }
  }, [sessionId, source?.url])

  async function start(selectedProvider = provider, target = episodic ? { season: Number(season), episode: Number(episode) } : undefined, fallback = false) {
    if (!fallback) { attemptedProviders.current.clear(); setFallbackNote('') }
    attemptedProviders.current.add(selectedProvider)
    const previousVideo = player.current
    const sameTarget = positionKey(target) === positionKey(playbackTarget)
    const previousPosition = sameTarget && previousVideo && Number.isFinite(previousVideo.duration) && previousVideo.currentTime > 0
      ? { time: previousVideo.currentTime, play: fallback ? resume.current.play : !previousVideo.paused }
      : undefined
    setUpNext(undefined)
    request.current?.abort()
    if (player.current) savePosition(player.current, playbackTarget)
    startupStarted.current = performance.now()
    const currentSettings = getPersistentSettings()
    setSettings(currentSettings)
    const controller = new AbortController()
    request.current = controller
    setLoading(true)
    setError('')
    setSources([])
    setActiveProvider('')
    preferredAudio.current = useLibrary.getState().films[film.tmdbId]?.playbackPreference?.audio
    if (target) { setSeason(String(target.season)); setEpisode(String(target.episode)) }
    try {
      const query = new URLSearchParams({ id: String(film.tmdbId) })
      if (selectedProvider !== 'auto') query.set('provider', selectedProvider)
      if (target) { query.set('season', String(target.season)); query.set('episode', String(target.episode)) }
      const response = await fetch(`/api/playback?${query}`, { signal: AbortSignal.any([controller.signal, AbortSignal.timeout(25_000)]) })
      const data = await response.json() as { sources?: Source[]; error?: string; provider?: string }
      if (controller.signal.aborted || request.current !== controller) return
      if (!response.ok || !data.sources?.length) {
        setError(data.error ?? 'Видео для этой карточки недоступно.')
        return
      }
      const sources = data.sources
      const library = useLibrary.getState()
      if (library.ownerId !== libraryOwner) return
      setPlaybackTarget(target)
      setSessionId(id => id + 1)
      const savedEntry = library.films[film.tmdbId]
      if (savedEntry?.resumeHidden) library.updateFilm(film.tmdbId, { resumeHidden: false })
      resume.current = previousPosition ?? { time: savedEntry?.playback?.[positionKey(target)]?.time ?? 0, play: true }
      lastSaved.current = Date.now()
      const quality = rememberedQuality() ?? currentSettings.playbackQuality ?? 'auto'
      const automatic = sources.findIndex(item => /^(авто|auto)$/i.test(item.label))
      const heights = sources.map(item => Number(item.label.match(/^(\d{3,4})p$/i)?.[1]))
      const preferred = quality === 'auto' ? automatic : closestQuality(heights, Number(quality))
      const fallback = quality === 'auto' ? closestQuality(heights, 720) : automatic
      setQuality(Math.max(0, preferred >= 0 ? preferred : fallback))
      if (data.provider) attemptedProviders.current.add(data.provider)
      setActiveProvider(data.provider ?? selectedProvider)
      setSources(sources)
    } catch (cause) {
      if (!controller.signal.aborted) setError(cause instanceof DOMException && cause.name === 'TimeoutError'
        ? 'Источник слишком долго отвечает. Попробуйте другой источник или повторите запрос.'
        : 'Источник видео сейчас недоступен. Попробуй ещё раз.')
    } finally {
      if (request.current === controller) {
        request.current = undefined
        if (!controller.signal.aborted) setLoading(false)
      }
    }
  }

  useEffect(() => {
    if (!error || loading || provider !== 'auto' || getPersistentSettings().autoFallback === false) return
    const alternative = Object.keys(providerNames).find(id => !attemptedProviders.current.has(id))
    if (!alternative) return
    const timer = window.setTimeout(() => {
      setFallbackNote('Пробуем другой источник: ' + providerNames[alternative])
      void start(alternative, source ? playbackTarget : undefined, true)
    }, 500)
    return () => window.clearTimeout(timer)
  }, [error, loading, provider, source?.url, playbackTarget])
  function selectQuality(index: number, play = player.current && player.current.readyState > 0 ? !player.current.paused : resume.current.play) {
    if (index === quality) return
    const video = player.current
    resume.current = { time: video && video.readyState > 0 ? video.currentTime : resume.current.time, play }
    startupStarted.current = performance.now()
    setError('')
    setSessionId(id => id + 1)
    setQuality(index)
  }

  const orderedEpisodes = [...(episodes ?? [])].sort((a, b) => a.season - b.season || a.episode - b.episode)
  const episodeIndex = orderedEpisodes.findIndex(item => item.season === Number(season) && item.episode === Number(episode))
  const episodeNavigation = (offset: number): PartNavigation | undefined => {
    if (episodeIndex < 0) return
    const target = orderedEpisodes[episodeIndex + offset]
    if (!target) return
    return { title: (offset < 0 ? 'Предыдущая серия' : 'Следующая серия') + ' · С' + target.season + ' Э' + target.episode,
      open: () => { void start(provider, { season: target.season, episode: target.episode }) } }
  }
  const playerSettings = [{
    label: 'Источник', value: provider,
    options: [{ value: 'auto', label: 'Автоматически' }, ...Object.entries(providerNames).map(([value, label]) => ({ value, label }))],
    change: (value: string) => { setProvider(value); rememberPreference({ provider: value }); void start(value) },
  }]
  if (sources.length > 1) playerSettings.push({
    label: 'Качество видео', value: String(quality), options: sources.map((item, index) => ({ value: String(index), label: item.label })),
    change: value => {
      const index = Number(value)
      const label = sources[index]?.label ?? ''
      const height = label.match(/^(\d{3,4})p$/i)?.[1]
      if (height || /^(авто|auto)$/i.test(label)) rememberPreference({ quality: height ?? 'auto' })
      selectQuality(index)
    },
  })
  else if (hlsLevels.length > 1) playerSettings.push({
    label: 'Качество видео', value: String(hlsLevel),
    options: [{ value: '-1', label: 'Авто' }, ...hlsLevels.map(level => ({ value: String(level.index), label: level.label }))],
    change: value => {
      const level = Number(value)
      setHlsLevel(level)
      const height = hlsRef.current?.levels[level]?.height
      if (level === -1 || height) rememberPreference({ quality: level === -1 ? 'auto' : String(height) })
      if (hlsRef.current) hlsRef.current.nextLevel = level
    },
  })
  if (audioOptions.length > 1) playerSettings.push({
    label: 'Озвучка', value: String(audioIndex), options: audioOptions.map(option => ({ value: String(option.index), label: option.label })),
    change: value => {
      const option = audioOptions.find(item => item.index === Number(value))
      const hls = hlsRef.current
      if (!option || !hls) return
      preferredAudio.current = { label: option.label, language: option.language }
      updatePersistentSetting('lastAudio', preferredAudio.current)
      rememberPreference({ audio: preferredAudio.current })
      setAudioIndex(option.index); hls.audioTrack = option.index
    },
  })

  return <section className='film-card-playback' aria-label='Плеер'>
    {fallbackNote && <p className='film-card-hint' role='status'>{fallbackNote}</p>}
    {!source && <div className='film-card-playback-quality'>
      <span>Источник</span>
      <Select value={provider} onValueChange={value => {
        setProvider(value)
        rememberPreference({ provider: value })
        if (source || error || loading) void start(value)
      }}>
        <SelectTrigger aria-label='Источник видео' className='film-card-quality-trigger'><SelectValue /></SelectTrigger>
        <SelectContent className='workspace-genre-menu film-card-quality-menu' data-voroforce-input-ignore>
          <SelectItem value='auto' className='workspace-genre-option'>Автоматически</SelectItem>
          {Object.entries(providerNames).map(([id, name]) => <SelectItem key={id} value={id} className='workspace-genre-option'>{name}</SelectItem>)}
        </SelectContent>
      </Select>
      {provider === 'auto' && activeProvider && <span>{providerNames[activeProvider] ?? activeProvider}</span>}
    </div>}
    {episodic && episodes === undefined && <div role='status'>
      <span className='sr-only'>Загружаем список серий.</span>
      <div className='film-card-skeleton film-card-skeleton-episodes' aria-hidden='true'><span /><span /><span /></div>
    </div>}
    {(!episodic || episodes !== undefined) && (!source || (episodic && !episodes?.length)) && <form className='film-card-playback-controls' onSubmit={event => {
      event.preventDefault()
      void start()
    }}>
      {episodic && !episodes?.length && <>
        <label>Сезон <input type='number' min={1} max={9999} required disabled={loading} value={season} onChange={event => setSeason(event.target.value)} /></label>
        <label>Серия <input type='number' min={1} max={9999} required disabled={loading} value={episode} onChange={event => setEpisode(event.target.value)} /></label>
      </>}
      <button type='submit' className='film-card-similar' disabled={loading}>
        <Play size={17} />{loading ? 'Подключаем видео…' : episodic ? 'Смотреть серию' : 'Смотреть'}
      </button>
    </form>}
    <PlayerChrome videoRef={player} session={sessionId + ':' + (source?.url ?? '')} available={!!source} loading={loading} error={error}
      previous={episodic ? episodeNavigation(-1) : previousPart && { title: 'Предыдущая часть · ' + previousPart.title, open: previousPart.open }}
      next={episodic ? episodeNavigation(1) : nextPart && { title: 'Следующая часть · ' + nextPart.title, open: nextPart.open }} settings={playerSettings}>
    {source && <video key={sessionId + ':' + source.url} ref={player} playsInline preload='metadata'
      onPause={event => { flushWatchTime(); watchTracker.reset(); if (event.currentTarget === player.current) savePosition(event.currentTarget, playbackTarget) }}
      onSeeking={() => watchTracker.reset()}
      onWaiting={() => watchTracker.reset()}
      onRateChange={() => watchTracker.reset()}
      onTimeUpdate={event => {
        const video = event.currentTarget
        if (video === player.current && !video.paused && !video.seeking && video.readyState >= 2 && useLibrary.getState().ownerId === libraryOwner) {
          const now = new Date(), day = localWatchDay(now), key = positionKey(playbackTarget)
          if (lastActivity.current && (lastActivity.current.day !== day || lastActivity.current.key !== key)) flushWatchTime()
          lastActivity.current = { day, key }
          if (watchTracker.sample({ time: video.currentTime, clock: performance.now(), rate: video.playbackRate, day, key, night: now.getHours() < 5 }))
            useLibrary.getState().recordWatchDay(film.tmdbId, key, day, snapshotFilm(film))
          if (Date.now() - lastActivitySave.current >= 30_000) flushWatchTime()
        }
        if (event.currentTarget === player.current && !event.currentTarget.paused && !event.currentTarget.seeking && Date.now() - lastSaved.current >= 15_000) savePosition(event.currentTarget, playbackTarget)
      }}
      onEnded={event => {
        const video = event.currentTarget
        if (!Number.isFinite(video.duration) || video.currentTime < video.duration - 1) return
        if (video !== player.current) return
        const target = playbackTarget
        flushWatchTime()
        savePosition(video, target, true)
        if (!episodic || !target || !getPersistentSettings().autoplayNextEpisode) return
        const index = episodes?.findIndex(item => item.season === target.season && item.episode === target.episode) ?? -1
        const next = index >= 0 ? episodes?.[index + 1] : undefined
        if (next) setUpNext({ target: { season: next.season, episode: next.episode }, seconds: nextEpisodeDelay })
      }}
      onPlay={() => { watchTracker.reset(); setUpNext(undefined) }}
      onLoadedMetadata={event => {
        if (event.currentTarget !== player.current) return

        const video = event.currentTarget
        if (initializedVideo.current === video) return
        initializedVideo.current = video
        const { time, play } = resume.current
        if (time > 0 && time < video.duration) video.currentTime = time
        if (play) void video.play().catch(() => {})
      }}
      onError={event => {
        if (event.currentTarget !== player.current) return
        if (quality + 1 < sources.length) selectQuality(quality + 1, resume.current.play)
        else setError(sources.length > 1 ? 'Видео не удалось загрузить. Попробуйте другое качество.' : 'Браузер не смог воспроизвести поток.')
      }} />}
    </PlayerChrome>
    {upNext && <div className='film-card-playback-quality'>
      <span role='status'>Следующая серия через {upNext.seconds} с</span>
      <button type='button' className='film-card-similar' onClick={() => setUpNext(undefined)}>Отмена</button>
    </div>}
    {error && <p role='status' className='film-card-hint'>{error} <button type='button' className='film-card-similar' disabled={loading} onClick={() => { void start(provider, source ? playbackTarget : undefined) }}>Повторить</button>{activeProvider && <button type='button' className='film-card-similar' disabled={loading} onClick={() => { const alternative = Object.keys(providerNames).find(id => id !== activeProvider); if (alternative) { setProvider(alternative); void start(alternative, playbackTarget) } }}>Другой источник</button>}</p>}
    {!!episodes?.length && <EpisodeGrid episodes={episodes} selected={{ season: Number(season), episode: Number(episode) }}
      entry={entry} fallback={posterUrl(film)} disabled={false} onSelect={target => { void start(provider, target) }} />}
  </section>
}

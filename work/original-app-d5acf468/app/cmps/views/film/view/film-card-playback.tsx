import { Play } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/cmps/ui/select'
import type { Film } from '@/vf/utils/films'
import { episodeKey, isEpisodeComplete, resumablePlayback, useLibrary, type EpisodeProgress } from '@/store/library'
import { posterUrl, snapshotFilm } from '@/utils/film-presentation'
import { isRussianDub } from '@/utils/playback-audio'
import { getPersistentSettings, updatePersistentSetting } from '@/utils/settings'
import { loadCatalogEpisodes } from './local-catalog'
import type { CatalogEpisode } from './episode-provider'
import { EpisodeGrid } from './episode-grid'
import type Hls from 'hls.js'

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

export function FilmCardPlayback({ film, progress, autoResume = false }: { film: Film; progress?: EpisodeProgress | null; autoResume?: boolean }) {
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
  const [provider, setProvider] = useState('auto')
  const [activeProvider, setActiveProvider] = useState('')
  const [hlsLevels, setHlsLevels] = useState<{ index: number; label: string }[]>([])
  const [hlsLevel, setHlsLevel] = useState(-1)
  const [audioOptions, setAudioOptions] = useState<AudioOption[]>([])
  const [audioIndex, setAudioIndex] = useState(-1)
  const [audioReady, setAudioReady] = useState(false)
  const preferredAudio = useRef<typeof settings.lastAudio>(undefined)
  const [upNext, setUpNext] = useState<{ target: EpisodeProgress; seconds: number }>()
  const hlsRef = useRef<Hls | null>(null)
  const request = useRef<AbortController | undefined>(undefined)
  const player = useRef<HTMLVideoElement>(null)
  const resume = useRef({ time: 0, play: true })
  const playbackTarget = useRef<EpisodeProgress | undefined>(undefined)
  const lastSaved = useRef(0)
  const source = sources[quality]
  const positionKey = (target?: EpisodeProgress) => target ? episodeKey(target.season, target.episode) : 'movie'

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

  function savePosition(video: HTMLVideoElement, target = playbackTarget.current, completed = false) {
    if (useLibrary.getState().ownerId !== libraryOwner) return
    if (!Number.isFinite(video.duration) || video.duration <= 0 || video.currentTime < 1) return
    const key = positionKey(target)
    const existing = useLibrary.getState().films[film.tmdbId]?.playback?.[key]
    if (!completed && existing?.completed && video.currentTime >= video.duration - 1) return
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
    const target = playbackTarget.current
    const saveOnExit = () => saveLatest.current(video, target)
    window.addEventListener('pagehide', saveOnExit)
    const controller = new AbortController()
    let instance: Hls | null = null
    setHlsLevels([])
    setHlsLevel(-1)
    setAudioOptions([])
    setAudioIndex(-1)
    setAudioReady(false)
    async function attach() {
      try {
        const probe = await fetch(source!.url, { headers: { Range: 'bytes=0-0' }, signal: controller.signal })
        if (!probe.ok) throw new Error('Источник недоступен')
        const isHls = /mpegurl/i.test(probe.headers.get('content-type') ?? '') ||
          new URL(source!.url, window.location.href).pathname.endsWith('.m3u8')
        await probe.body?.cancel()
        if (controller.signal.aborted) return
        if (!isHls) {
          video!.src = source!.url
          return
        }
        const { default: HlsPlayer } = await import('hls.js')
        if (controller.signal.aborted) return
        if (!HlsPlayer.isSupported()) {
          if (video!.canPlayType('application/vnd.apple.mpegurl')) { video!.src = source!.url; return }
          throw new Error('HLS недоступен в этом браузере')
        }
        instance = new HlsPlayer()
        hlsRef.current = instance
        const hls = instance
        const updateAudio = () => {
          const options = hls.audioTracks.flatMap((track, index) => {
            const name = track.name?.trim()
            const dubbed = isRussianDub(name ?? '', track.lang)
            return [{ index, label: name || track.lang || `Дорожка ${index + 1}`, language: track.lang ?? '', dubbed }]
          })
          setAudioOptions(options)
          setAudioReady(true)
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
        hls.on(HlsPlayer.Events.AUDIO_TRACK_SWITCHED, (_event, { id }) => setAudioIndex(id))
        instance.on(HlsPlayer.Events.MANIFEST_PARSED, () => {
          if (!instance) return
          const levels = instance.levels.map((level, index) => ({ index, label: level.height ? `${level.height}p` : `${Math.round(level.bitrate / 1000)} кбит/с` }))
          setHlsLevels(levels)
          const quality = settings.playbackQuality ?? 'auto'
          const preferred = quality === 'auto' ? -1 : closestQuality(instance.levels.map(level => level.height), Number(quality))
          instance.startLevel = preferred
          setHlsLevel(preferred)
          if (preferred >= 0) instance.loadLevel = preferred
        })
        instance.on(HlsPlayer.Events.ERROR, (_event, data) => {
          if (data.fatal) setError('Не удалось загрузить видео. Попробуйте другой источник.')
        })
        instance.loadSource(source!.url)
        instance.attachMedia(video!)
      } catch {
        if (!controller.signal.aborted) setError('Не удалось загрузить видео. Попробуйте другой источник.')
      }
    }
    void attach()
    return () => {
      saveOnExit()
      window.removeEventListener('pagehide', saveOnExit)
      controller.abort(); instance?.destroy(); hlsRef.current = null; video.removeAttribute('src'); video.load()
    }
  }, [source?.url, audioPreference, settings.playbackQuality, settings.lastAudio])

  async function start(selectedProvider = provider, target = episodic ? { season: Number(season), episode: Number(episode) } : undefined) {
    setUpNext(undefined)
    if (request.current) return
    const currentSettings = getPersistentSettings()
    setSettings(currentSettings)
    const controller = new AbortController()
    request.current = controller
    setLoading(true)
    setError('')
    setSources([])
    setActiveProvider('')
    preferredAudio.current = undefined
    if (target) { setSeason(String(target.season)); setEpisode(String(target.episode)) }
    try {
      const query = new URLSearchParams({ id: String(film.tmdbId) })
      if (selectedProvider !== 'auto') query.set('provider', selectedProvider)
      if (target) { query.set('season', String(target.season)); query.set('episode', String(target.episode)) }
      const response = await fetch(`/api/playback?${query}`, { signal: controller.signal })
      const data = await response.json() as { sources?: Source[]; error?: string; provider?: string }
      if (!response.ok || !data.sources?.length) {
        setError(data.error ?? 'Видео для этой карточки недоступно.')
        return
      }
      const sources = data.sources
      playbackTarget.current = target
      const library = useLibrary.getState()
      if (library.ownerId !== libraryOwner) return
      const savedEntry = library.films[film.tmdbId]
      if (savedEntry?.resumeHidden) library.updateFilm(film.tmdbId, { resumeHidden: false })
      resume.current = { time: savedEntry?.playback?.[positionKey(target)]?.time ?? 0, play: true }
      lastSaved.current = Date.now()
      const quality = currentSettings.playbackQuality ?? 'auto'
      const automatic = sources.findIndex(item => /^(авто|auto)$/i.test(item.label))
      const heights = sources.map(item => Number(item.label.match(/^(\d{3,4})p$/i)?.[1]))
      const preferred = quality === 'auto' ? automatic : closestQuality(heights, Number(quality))
      const fallback = quality === 'auto' ? closestQuality(heights, 720) : automatic
      setQuality(Math.max(0, preferred >= 0 ? preferred : fallback))
      setActiveProvider(data.provider ?? '')
      setSources(sources)
    } catch {
      if (!controller.signal.aborted) setError('Источник видео сейчас недоступен. Попробуй ещё раз.')
    } finally {
      if (!controller.signal.aborted) setLoading(false)
      if (request.current === controller) request.current = undefined
    }
  }

  function selectQuality(index: number, play = !(player.current?.paused ?? false)) {
    resume.current = { time: player.current?.currentTime ?? 0, play }
    setError('')
    setQuality(index)
  }

  return <section className='film-card-playback' aria-label='Плеер'>
    <div className='film-card-playback-quality'>
      <span>Источник</span>
      <Select value={provider} disabled={loading} onValueChange={value => {
        setProvider(value)
        if (source || error) void start(value)
      }}>
        <SelectTrigger aria-label='Источник видео' className='film-card-quality-trigger'><SelectValue /></SelectTrigger>
        <SelectContent className='workspace-genre-menu film-card-quality-menu' data-voroforce-input-ignore>
          <SelectItem value='auto' className='workspace-genre-option'>Автоматически</SelectItem>
          {Object.entries(providerNames).map(([id, name]) => <SelectItem key={id} value={id} className='workspace-genre-option'>{name}</SelectItem>)}
        </SelectContent>
      </Select>
      {provider === 'auto' && activeProvider && <span>{providerNames[activeProvider] ?? activeProvider}</span>}
    </div>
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
    {source && <video key={source.url} ref={player} controls playsInline preload='metadata'
      onPause={event => savePosition(event.currentTarget)}
      onTimeUpdate={event => {
        if (!event.currentTarget.paused && !event.currentTarget.seeking && Date.now() - lastSaved.current >= 15_000) savePosition(event.currentTarget)
      }}
      onEnded={event => {
        const video = event.currentTarget
        if (!Number.isFinite(video.duration) || video.currentTime < video.duration - 1) return
        const target = playbackTarget.current
        savePosition(video, target, true)
        if (!episodic || !target || !getPersistentSettings().autoplayNextEpisode) return
        const index = episodes?.findIndex(item => item.season === target.season && item.episode === target.episode) ?? -1
        const next = index >= 0 ? episodes?.[index + 1] : undefined
        if (next) setUpNext({ target: { season: next.season, episode: next.episode }, seconds: nextEpisodeDelay })
      }}
      onPlay={() => setUpNext(undefined)}
      onLoadedMetadata={event => {
        setAudioReady(true)
        const video = event.currentTarget
        const { time, play } = resume.current
        if (time > 0 && time < video.duration) video.currentTime = time
        if (play) void video.play().catch(() => {})
      }}
      onError={() => {
        if (quality + 1 < sources.length) selectQuality(quality + 1, resume.current.play)
        else setError(sources.length > 1 ? 'Видео не удалось загрузить. Попробуйте другое качество.' : 'Браузер не смог воспроизвести поток.')
      }} />}
    {upNext && <div className='film-card-playback-quality'>
      <span role='status'>Следующая серия через {upNext.seconds} с</span>
      <button type='button' className='film-card-similar' onClick={() => setUpNext(undefined)}>Отмена</button>
    </div>}
    {source && sources.length > 1 && <div className='film-card-playback-quality'>
      <span>Качество</span>
      <Select value={String(quality)} onValueChange={value => selectQuality(Number(value))}>
        <SelectTrigger aria-label='Качество видео' className='film-card-quality-trigger'><SelectValue /></SelectTrigger>
        <SelectContent className='workspace-genre-menu film-card-quality-menu' data-voroforce-input-ignore>
          {sources.map((item, index) => <SelectItem key={item.label} value={String(index)} className='workspace-genre-option'>{item.label}</SelectItem>)}
        </SelectContent>
      </Select>
    </div>}
    {source && sources.length <= 1 && hlsLevels.length > 1 && <div className='film-card-playback-quality'>
      <span>Качество</span>
      <Select value={String(hlsLevel)} onValueChange={value => {
        const level = Number(value)
        setHlsLevel(level)
        if (hlsRef.current) hlsRef.current.currentLevel = level
      }}>
        <SelectTrigger aria-label='Качество видео' className='film-card-quality-trigger'><SelectValue /></SelectTrigger>
        <SelectContent className='workspace-genre-menu film-card-quality-menu' data-voroforce-input-ignore>
          <SelectItem value='-1' className='workspace-genre-option'>Авто</SelectItem>
          {hlsLevels.map(level => <SelectItem key={level.index} value={String(level.index)} className='workspace-genre-option'>{level.label}</SelectItem>)}
        </SelectContent>
      </Select>
    </div>}
    {source && <div className='film-card-playback-quality'>
      <span>Озвучка</span>
      {audioOptions.length > 1 ? <Select value={audioOptions.some(option => option.index === audioIndex) ? String(audioIndex) : undefined} onValueChange={value => {
        const option = audioOptions.find(item => item.index === Number(value))
        const hls = hlsRef.current
        if (!option || !hls) return
        preferredAudio.current = { label: option.label, language: option.language }
        updatePersistentSetting('lastAudio', preferredAudio.current)
        setAudioIndex(option.index)
        hls.audioTrack = option.index
      }}>
        <SelectTrigger aria-label='Озвучка' className='film-card-quality-trigger'><SelectValue placeholder='Выбрать озвучку' /></SelectTrigger>
        <SelectContent className='workspace-genre-menu film-card-quality-menu' data-voroforce-input-ignore>
          {audioOptions.map(option => <SelectItem key={option.index} value={String(option.index)} className='workspace-genre-option'>{option.label}</SelectItem>)}
        </SelectContent>
      </Select> : <span>{audioOptions[0]?.label ?? (audioReady || error ? 'Озвучка не указана' : 'Загружаем…')}</span>}
    </div>}
    {error && <p role='status' className='film-card-hint'>{error}</p>}
    {!!episodes?.length && <EpisodeGrid episodes={episodes} selected={{ season: Number(season), episode: Number(episode) }}
      entry={entry} fallback={posterUrl(film)} disabled={loading} onSelect={target => { void start(provider, target) }} />}
  </section>
}

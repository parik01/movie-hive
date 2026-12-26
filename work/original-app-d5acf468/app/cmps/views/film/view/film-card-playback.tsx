import {episodeResumeTarget} from './episode-resume'
import { Play } from 'lucide-react'
import { createWatchActivityTracker, localWatchDay } from '@/store/watch-history'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { Film } from '@/vf/utils/films'
import { episodeKey, episodeReachedCredits, movieReachedCredits, seriesCompletion, resumablePlayback, useLibrary, type EpisodeProgress, type FilmPlaybackPreference } from '@/store/library'
import { posterUrl, snapshotFilm } from '@/utils/film-presentation'
import { isRussianDub, isTheaterAudio, isForeignAudio, isRussianAudio, selectAudioTrack, normalizedAudioLanguage } from '@/utils/playback-audio'
import { getPersistentSettings, updatePersistentSetting } from '@/utils/settings'
import { catalogEpisodeSnapshot, invalidateCatalogEpisodes, loadCatalogEpisodes } from './local-catalog'
import { mergeEpisodeLists, type CatalogEpisode } from './episode-provider'
import { EpisodeProgress as ManualEpisodeProgress } from './episode-progress'
import { EpisodeGrid } from './episode-grid'
import { PlayerChrome, type PartNavigation, type PlayerSetting } from './player-chrome'
import type Hls from 'hls.js'
import { streamFormat, playbackBufferConfig, createRecoveryBudget, createPlaybackDiagnostics } from './playback-performance'

import { matchesVerifiedMovie, needsMovieIdentity, type MovieIdentity } from './movie-identity'
import { recentMovieReplies, createSourceHealth, createNextPreparation, playbackQuery, playbackErrorMessage, playbackQualityLabel, playbackQualityTier, automaticStartupLevel, automaticStartupTarget, type PlaybackConnection, type PlaybackReply, type PlaybackSource } from './series-playback'

type Source = PlaybackSource
type AudioOption = { index: number; label: string; language: string; dubbed: boolean; theaterAudio: boolean }
const nextEpisodeDelay = 5
let hlsModule:Promise<typeof import('hls.js')>|undefined
function warmHls(){return hlsModule??=import('hls.js').catch(error=>{hlsModule=undefined;throw error})}
export type PlaybackPhase='idle'|'lookup'|'connecting'|'buffering'|'ready'

function closestQuality(heights: number[], preferred: number) {
  let match = -1
  for (const [index, height] of heights.entries()) {
    if (!height) continue
    if (match < 0 || Math.abs(height - preferred) < Math.abs(heights[match] - preferred) ||
      (Math.abs(height - preferred) === Math.abs(heights[match] - preferred) && height < heights[match])) match = index
  }
  return match
}
const movieProviders: Record<string, string> = { veoveo: 'VeoVeo' }
const animeProviders: Record<string, string> = { aniliberty: 'AniLiberty', kodik: 'Kodik', ...movieProviders }
const animeMovieProviders: Record<string, string> = { kodik: 'Kodik', ...movieProviders }

export function FilmCardPlayback({ film, progress, onSaveProgress, autoResume = false }: { film: Film; progress?: EpisodeProgress | null; onSaveProgress?:(progress:EpisodeProgress|null)=>void; autoResume?: boolean; previousPart?: PartNavigation; nextPart?: PartNavigation }) {
  const episodic = film.mediaType === 'tv'
  const entry = useLibrary(state => state.films[film.tmdbId])
  const [libraryOwner] = useState(() => useLibrary.getState().ownerId)
  const [initialPlayback] = useState(() => resumablePlayback(entry))
  const lastEpisode = initialPlayback?.[0].split(':').map(Number)
  const nextEpisode = initialPlayback?.[1].time === 0 ? initialPlayback[1].nextEpisode : undefined
  const automaticProviderNames = film.kind === 'anime' ? (episodic ? animeProviders : animeMovieProviders) : movieProviders
  const providerNames: Record<string, string> = { ...automaticProviderNames, lordfilm: 'LordFilm' }
  const [settings, setSettings] = useState(getPersistentSettings)
  const audioPreference = settings.audioPreference ?? 'dub'
  const rangerCombined = film.imdbId==='tt0106064'||film.providerTvmazeId===794
  const savedResume=episodeResumeTarget(entry)
  const initialSeason = savedResume?.season ?? nextEpisode?.season ?? lastEpisode?.[0] ?? progress?.season ?? (rangerCombined?5:1)
  const [season, setSeason] = useState(String(rangerCombined&&![5,6,14].includes(initialSeason)?5:initialSeason))
  const [episode, setEpisode] = useState(String(rangerCombined&&![5,6,14].includes(initialSeason)?1:savedResume?.episode ?? nextEpisode?.episode ?? lastEpisode?.[1] ?? progress?.episode ?? 1))
  const [episodes,setEpisodes]=useState<CatalogEpisode[]|undefined>(()=>{const snapshot=episodic?catalogEpisodeSnapshot(film.tmdbId,film.imdbId,{seasonCounts:film.seasonCounts,tvmazeId:film.providerTvmazeId}):[];return snapshot.length?snapshot:undefined})
  const [episodeStatus,setEpisodeStatus]=useState<'loading'|'ready'|'error'>(()=>episodes?.length?'ready':'loading')
  const [episodeRetry,setEpisodeRetry]=useState(0)
  const retryEpisodes=()=>{invalidateCatalogEpisodes(film.tmdbId);setEpisodeRetry(x=>x+1)}
  const onEnrichEpisodes = useCallback((items: CatalogEpisode[]) => setEpisodes(previous => mergeEpisodeLists(previous, items)), [])
  const movieIdentity: MovieIdentity = { id: film.tmdbId, tmdbId: film.providerTmdbId, imdbId: film.imdbId, year: film.year, titles: [film.title, film.originalTitle ?? film.title] }
  const lookupCacheKey = useRef('')
  const [sources, setSources] = useState<Source[]>([])
  const [verifiedMovieMetadata,setVerifiedMovieMetadata]=useState(false)
  const [quality, setQuality] = useState(0)
  const [loading, setLoading] = useState(false)
  const [phase,setPhase]=useState<PlaybackPhase>('idle')
  const mediaRequest=useRef<AbortController|undefined>(undefined)
  const autoResumeStarted=useRef(false)
  const [error, setError] = useState('')
  const [online, setOnline] = useState(() => navigator.onLine)
  useEffect(() => { const update = () => setOnline(navigator.onLine); window.addEventListener('online',update); window.addEventListener('offline',update); return () => { window.removeEventListener('online',update); window.removeEventListener('offline',update) } }, [])
  const [provider, setProvider] = useState(() => {
    const saved = entry?.playbackPreference?.provider
    return saved && Object.hasOwn(providerNames, saved) ? saved : 'auto'
  })
  const [activeProvider, setActiveProvider] = useState('')
  const [sourceHealth] = useState(() => createSourceHealth('movie-hive-source-health:' + (libraryOwner || 'guest') + ':' + film.tmdbId))
  // Explicitly choose only enabled sources, including on older VPS builds.
  const chooseProvider = (selection: string) => {
    const ids = Object.keys(automaticProviderNames)
    if (selection !== 'auto' && Object.hasOwn(providerNames, selection)) return selection
    const preferred = sourceHealth.preferred(ids)
    return preferred === 'auto' ? sourceHealth.order(ids)[0] : preferred
  }
  const [nextPreparation] = useState(createNextPreparation)
  const targetRef = useRef<EpisodeProgress | undefined>(undefined)
  const consecutiveEpisodes = useRef(0)
  const preparedKey = useRef('')
  const attemptedProviders = useRef(new Set<string>())
  const [fallbackNote, setFallbackNote] = useState('')
  const [hlsLevels, setHlsLevels] = useState<{ index: number; label: string }[]>([])
  const [hlsLevel, setHlsLevel] = useState(-1)
  const [actualResolution, setActualResolution] = useState<{width:number;height:number}>()
  const [audioOptions, setAudioOptions] = useState<AudioOption[]>([])
  const [audioIndex, setAudioIndex] = useState(-1)
  const preferredAudio = useRef<typeof settings.lastAudio>(undefined)
  const [upNext, setUpNext] = useState<{ target: EpisodeProgress; seconds?: number }>()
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

  useEffect(() => () => { request.current?.abort(); request.current = undefined; nextPreparation.clear() }, [nextPreparation])
  useEffect(() => {
    if (!upNext || upNext.seconds === undefined) return
    const timer = window.setTimeout(() => {
      if (upNext.seconds! > 1) setUpNext({ ...upNext, seconds: upNext.seconds! - 1 })
      else void start(provider, upNext.target)
    }, 1000)
    return () => window.clearTimeout(timer)
  }, [upNext, provider])
  useEffect(() => {
    if (!episodic) return
    const controller = new AbortController()
    const metadata={seasonCounts:film.seasonCounts,tvmazeId:film.providerTvmazeId}
    const snapshot=catalogEpisodeSnapshot(film.tmdbId,film.imdbId,metadata)
    if(snapshot.length){setEpisodes(previous=>previous?.length?mergeEpisodeLists(previous,snapshot):snapshot);setEpisodeStatus('ready')}
    else setEpisodeStatus('loading')
    loadCatalogEpisodes(film.tmdbId,film.imdbId,controller.signal,metadata).then(result=>{
      if(!controller.signal.aborted){setEpisodes(previous=>result.length?mergeEpisodeLists(previous,result):previous??[]);setEpisodeStatus('ready')}
    }).catch(()=>{if(!controller.signal.aborted){setEpisodes(previous=>previous??[]);setEpisodeStatus(snapshot.length?'ready':'error')}})
    return ()=>controller.abort()
  },[episodic,film.tmdbId,film.imdbId,film.seasonCounts,film.providerTvmazeId,episodeRetry])

  useEffect(()=>{
    if(!autoResume){autoResumeStarted.current=false;return}
    if(autoResumeStarted.current||(episodic&&episodeStatus==='loading'&&!episodes?.length))return
    const timer=window.setTimeout(()=>{
      if(autoResumeStarted.current)return
      autoResumeStarted.current=true
      const target=episodic?episodeResumeTarget(useLibrary.getState().films[film.tmdbId],episodes??[]):undefined
      const saved=useLibrary.getState().films[film.tmdbId]
      if(episodic&&!target&&saved?.progress&&!saved.watched&&!episodes?.length){setError('Не удалось определить следующую серию. Выберите сезон и серию вручную.');return}
      void start(provider,target??(episodic?{season:Number(season),episode:Number(episode)}:undefined))
    },0)
    return ()=>window.clearTimeout(timer)
  },[autoResume,episodic,episodeStatus,episodes])

  function savePosition(video: HTMLVideoElement, target: EpisodeProgress | undefined, completed = false) {
    if (useLibrary.getState().ownerId !== libraryOwner) return
    if (!Number.isFinite(video.duration) || video.duration <= 0 || video.currentTime < 1) return
    const key = positionKey(target)
    const currentEntry = useLibrary.getState().films[film.tmdbId]
    const existing = currentEntry?.playback?.[key]
    const reachedCredits = target ? episodeReachedCredits(video.currentTime, video.duration, source?.credits) :
      !episodic && movieReachedCredits(video.currentTime, video.duration, source?.credits)
    if (reachedCredits) completed = true
    if (!completed && existing?.completed && video.currentTime >= video.duration - 1) return
    if (!completed && existing && !existing.completed && existing.time === Math.floor(video.currentTime)
      && existing.duration === Math.round(video.duration)) { lastSaved.current = Date.now(); return }
    const completion = completed && target ? seriesCompletion(currentEntry, target, episodes, film.seasonCounts) : undefined
    useLibrary.getState().recordPlayback(film.tmdbId, key, {
      time: completed ? 0 : Math.floor(video.currentTime),
      duration: Math.round(video.duration),
      completed,
      ...(completion ?? (completed ? { nextEpisode: undefined, seriesEnded: false } : {})),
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
    mediaRequest.current=controller
    setPhase('connecting')
    let instance: Hls | null = null
    let retryTimer: number | undefined
    let probeTimer: number | undefined
    const firstFrameTimer=window.setTimeout(()=>{if(!controller.signal.aborted&&video.readyState<2){reportFailure();metrics.error();setError('Видео не загрузилось за 25 секунд. Повторите или выберите другой источник.');controller.abort();try{instance?.stopLoad()}catch{}}},25_000)
    const recover = createRecoveryBudget()
    const metrics = createPlaybackDiagnostics(startupStarted.current || performance.now())
    let stallTimer: number | undefined
    let stallRecovered = false
    let successRecorded = false
    let failureRecorded = false
    const clearStall = () => { window.clearTimeout(stallTimer); stallTimer = undefined }
    const cacheKey = lookupCacheKey.current
    const reportFailure = () => { if (cacheKey) recentMovieReplies.delete(cacheKey); if (!failureRecorded) { sourceHealth.record(activeProvider, false); failureRecorded = true } }
    const onPlaying = () => {
      clearStall(); window.clearTimeout(firstFrameTimer); stallRecovered = false; metrics.playing();setPhase('ready')
      if (!successRecorded) { sourceHealth.record(activeProvider, true, performance.now() - startupStarted.current); successRecorded = true }
    }
    const watchStall = () => {
      if (stallTimer !== undefined || video.paused || video.ended || video.seeking || !navigator.onLine) return
      const time = video.currentTime
      stallTimer = window.setTimeout(() => {
        stallTimer = undefined
        if (controller.signal.aborted || video.paused || video.ended || video.seeking || !navigator.onLine || video.currentTime > time + .5) return
        if (!stallRecovered && instance) {
          stallRecovered = true; metrics.recovery()
          try { instance.startLoad(video.currentTime); watchStall(); return } catch {}
        }
        reportFailure(); metrics.error(); setError('Воспроизведение зависло. Пробуем восстановить видео.')
      }, 15000)
    }
    const onWaiting = () => { setPhase('buffering'); if (!video.paused && !video.seeking) { metrics.waiting(); watchStall() } }
    const onPause = () => { clearStall(); metrics.paused();if(video.readyState>=2)setPhase('ready') }
    const onCanPlay=()=>{window.clearTimeout(firstFrameTimer);setPhase('ready')}
    const onOffline = () => clearStall()
    const onOnline = () => {
      if (controller.signal.aborted || video.paused || video.ended) return
      try { instance?.startLoad(video.currentTime) } catch {}
      if (video.readyState < 3) watchStall()
    }
    window.addEventListener('offline', onOffline); window.addEventListener('online', onOnline)
    const onVideoError = () => { metrics.error(); reportFailure() }
    video.addEventListener('playing', onPlaying)
    video.addEventListener('canplay',onCanPlay)
    video.addEventListener('waiting', onWaiting)
    video.addEventListener('stalled', onWaiting)
    video.addEventListener('pause', onPause)
    video.addEventListener('seeking', onPause)
    video.addEventListener('error', onVideoError)
    const updateResolution = () => { if(video.videoWidth > 0 && video.videoHeight > 0) setActualResolution({width:video.videoWidth,height:video.videoHeight}) }
    video.addEventListener('loadedmetadata',updateResolution)
    video.addEventListener('resize',updateResolution)
    setActualResolution(undefined)
    setHlsLevels([])
    setHlsLevel(-1)
    setAudioOptions([])
    setAudioIndex(-1)

    async function attach() {
      try {
        let format = source!.format==='hls'||source!.format==='file'?source!.format:streamFormat(source!.url, window.location.href)
        if (format === 'unknown') {
          probeTimer = window.setTimeout(() => {
            metrics.error(); reportFailure()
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
        const { default: HlsPlayer } = await warmHls()
        if (controller.signal.aborted) return
        if (!HlsPlayer.isSupported()) {
          if (video!.canPlayType('application/vnd.apple.mpegurl')) { video!.src = source!.url; return }
          throw new Error('HLS недоступен в этом браузере')
        }
        const compact=window.matchMedia('(max-width: 660px), (pointer: coarse)').matches
        const connection=(navigator as Navigator & {connection?:PlaybackConnection}).connection
        // Wait for the manifest before starting segment loading, so audio and
        // quality policy are applied to the first fragment, not afterward.
        instance = new HlsPlayer({...playbackBufferConfig(compact),autoStartLoad:false})
        hlsRef.current = instance
        const hls = instance
        const updateAudio = () => {
          const options = hls.audioTracks.flatMap((track, index) => {
            const name = track.name?.trim()
            const language=normalizedAudioLanguage(track.lang)
            const dubbed = isRussianDub(name ?? '', language)
            return [{ index, label: name || language || `Дорожка ${index + 1}`, language, dubbed, theaterAudio: isTheaterAudio(name ?? '') }]
          })
          setAudioOptions(options)

          const remembered = preferredAudio.current ?? (audioPreference === 'last' ? settings.lastAudio : undefined)
          const selected = selectAudioTrack(options, hls.audioTrack, audioPreference, remembered)
          setAudioIndex(selected?.index ?? -1)
          if (selected && selected.index !== hls.audioTrack) hls.audioTrack = selected.index
        }
        hls.on(HlsPlayer.Events.AUDIO_TRACKS_UPDATED, () => {
          queueMicrotask(() => { if (!controller.signal.aborted) updateAudio() })
        })
        hls.on(HlsPlayer.Events.AUDIO_TRACK_SWITCHED, (_event, { id }) => { if (!controller.signal.aborted) setAudioIndex(id) })
        instance.on(HlsPlayer.Events.MANIFEST_PARSED, () => {
          if (!instance || controller.signal.aborted) return
          const levels = instance.levels.map((level, index) => ({ index, label: playbackQualityLabel(level.width, level.height, level.bitrate) }))
          setHlsLevels(levels)
          const quality = rememberedQuality() ?? settings.playbackQuality ?? 'auto'
          const heights=instance.levels.map(level=>playbackQualityTier(level.width,level.height))
          const manual=quality==='auto'?-1:closestQuality(heights,Number(quality))
          const startup=manual>=0?manual:automaticStartupLevel(heights,automaticStartupTarget(compact,connection))
          instance.startLevel=startup
          setHlsLevel(manual)
          // Auto only chooses the initial fragment; ABR stays enabled afterward.
          if(manual>=0)instance.loadLevel=manual
          if(instance.audioTracks.length)updateAudio()
          instance.startLoad(-1)
        })
        instance.on(HlsPlayer.Events.ERROR, (_event, data) => {
          if (!data.fatal || controller.signal.aborted) return
          metrics.error()
          if (retryTimer !== undefined) return
          const terminal = () => {
            reportFailure()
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
        if (!controller.signal.aborted) { metrics.error(); reportFailure(); setError('Не удалось загрузить видео. Попробуйте другой источник.') }
      }
    }
    void attach()
    return () => {
      saveOnExit()
      window.removeEventListener('pagehide', saveOnExit)
      controller.abort()
      if(mediaRequest.current===controller)mediaRequest.current=undefined
      clearStall()
      window.removeEventListener('offline', onOffline); window.removeEventListener('online', onOnline)
      window.clearTimeout(retryTimer)
      window.clearTimeout(probeTimer)
      window.clearTimeout(firstFrameTimer)
      video.removeEventListener('playing', onPlaying)
      video.removeEventListener('canplay',onCanPlay)
      video.removeEventListener('waiting', onWaiting)
      video.removeEventListener('stalled', onWaiting)
      video.removeEventListener('pause', onPause)
      video.removeEventListener('seeking', onPause)
      video.removeEventListener('error', onVideoError)
      video.removeEventListener('loadedmetadata',updateResolution)
      video.removeEventListener('resize',updateResolution)
      metrics.finish()
      if (initializedVideo.current === video) initializedVideo.current = null
      instance?.destroy()
      if (hlsRef.current === instance) hlsRef.current = null
      video.pause()
      video.removeAttribute('src')
      video.load()
    }
  }, [sessionId, source?.url])

  async function start(selectedProvider = provider, target = episodic ? { season: Number(season), episode: Number(episode) } : undefined, fallback = false,restart=false) {
    autoResumeStarted.current=true
    if (film.tmdbId === 1595124 || film.imdbId === 'tt14413964') { request.current?.abort(); setSources([]); setLoading(false); setError('Корректная версия «Сводных сестёр» с русской озвучкой пока не подтверждена. Ошибочный видеопоток отключён.'); return }
    if (!fallback) { attemptedProviders.current.clear(); setFallbackNote('') }
    targetRef.current = target
    const requestedProvider = chooseProvider(selectedProvider)
    attemptedProviders.current.add(requestedProvider)
    const previousVideo = player.current
    const sameTarget = positionKey(target) === positionKey(playbackTarget)
    const previousPosition = sameTarget && previousVideo && Number.isFinite(previousVideo.duration) && previousVideo.currentTime > 0
      ? { time: previousVideo.currentTime, play: fallback ? resume.current.play : !previousVideo.paused }
      : undefined
    setUpNext(undefined)
    request.current?.abort()
    if (player.current) savePosition(player.current, playbackTarget)
    startupStarted.current = performance.now()
    void warmHls().catch(()=>{}) // load code only, never prefetch video
    const currentSettings = getPersistentSettings()
    setSettings(currentSettings)
    const controller = new AbortController()
    request.current = controller
    setLoading(true)
    setPhase('lookup')
    setError('')
    setSources([])
    setVerifiedMovieMetadata(false)
    setActiveProvider('')
    preferredAudio.current = useLibrary.getState().films[film.tmdbId]?.playbackPreference?.audio
    if (target) { setSeason(String(target.season)); setEpisode(String(target.episode)) }
    try {
      const query = playbackQuery(film.tmdbId, requestedProvider, target)
      const cacheKey = JSON.stringify([libraryOwner ?? 'guest', query, film.year, film.providerTmdbId, film.imdbId])
      lookupCacheKey.current = episodic ? '' : cacheKey
      if (error || fallback) recentMovieReplies.delete(cacheKey)
      let data = !episodic && !error && !fallback ? recentMovieReplies.get(cacheKey) : undefined
      const cached = !!data
      if (!data) data = await nextPreparation.take(query, controller.signal)
      preparedKey.current = ''
      if (controller.signal.aborted) return
      let ok = true
      let status = 200
      if (!data) {
        const response = await fetch(query, { signal: AbortSignal.any([controller.signal, AbortSignal.timeout(25_000)]), cache: 'no-store' })
        ok = response.ok
        status = response.status
        data = await response.json().catch(() => undefined) as PlaybackReply | undefined
      }
      if (controller.signal.aborted || request.current !== controller) return
      if (!ok || !data?.sources?.length) {
        sourceHealth.record(requestedProvider, false)
        setError(playbackErrorMessage(status, data, target))
        return
      }
      // Reject mismatched identity from any server, and fail closed for known
      // ambiguous releases even when the VPS still returns the old schema.
      if (!episodic) {
        const verified = matchesVerifiedMovie(movieIdentity, data.verifiedMovie)
        if ((data.verifiedMovie && !verified) || (needsMovieIdentity(movieIdentity) && !verified)) {
          recentMovieReplies.delete(cacheKey)
          setError('Источник не подтвердил фильм «' + film.title + '» (' + film.year + '). Другая версия не будет воспроизводиться.')
          return
        }
        setVerifiedMovieMetadata(verified)
        if (verified && !cached) recentMovieReplies.set(cacheKey, data)
      }
      const sources = data.sources
      const library = useLibrary.getState()
      if (library.ownerId !== libraryOwner) return
      setPlaybackTarget(target)
      setSessionId(id => id + 1)
      const savedEntry = library.films[film.tmdbId]
      if (savedEntry?.resumeHidden) library.updateFilm(film.tmdbId, { resumeHidden: false })
      resume.current = restart?{time:0,play:true}:previousPosition ?? (fallback && sameTarget && resume.current.time > 0 ? resume.current : { time: savedEntry?.playback?.[positionKey(target)]?.time ?? 0, play: true })
      lastSaved.current = Date.now()
      const quality = rememberedQuality() ?? currentSettings.playbackQuality ?? 'auto'
      const automatic = sources.findIndex(item => /^(авто|auto)$/i.test(item.label))
      const heights = sources.map(item => Number(item.label.match(/^(\d{3,4})p$/i)?.[1]))
      const preferred = quality === 'auto' ? automatic : closestQuality(heights, Number(quality))
      const targetQuality=automaticStartupTarget(window.matchMedia('(max-width: 660px), (pointer: coarse)').matches,(navigator as Navigator & {connection?:PlaybackConnection}).connection)
      const startup=automaticStartupLevel(heights,targetQuality||480)
      const qualityFallback = quality === 'auto' ? (startup>=0?startup:closestQuality(heights,targetQuality||480)) : automatic
      setQuality(Math.max(0, preferred >= 0 ? preferred : qualityFallback))
      if (data.provider) attemptedProviders.current.add(data.provider)
      setActiveProvider(data.provider ?? requestedProvider)
      setPhase('connecting')
      setSources(sources)
    } catch (cause) {
      if (!controller.signal.aborted) { sourceHealth.record(requestedProvider, false); setError(cause instanceof DOMException && cause.name === 'TimeoutError'
        ? 'Источник слишком долго отвечает. Попробуйте другой источник или повторите запрос.'
        : 'Источник видео сейчас недоступен. Попробуй ещё раз.') }
    } finally {
      if (request.current === controller) {
        request.current = undefined
        if (!controller.signal.aborted) setLoading(false)
      }
    }
  }

  function cancelPlayback(){
    request.current?.abort();request.current=undefined
    mediaRequest.current?.abort();mediaRequest.current=undefined
    nextPreparation.clear();preparedKey.current=''
    setLoading(false);setPhase('idle');setError('');setFallbackNote('');setSources([]);setUpNext(undefined);setActiveProvider('')
  }
  function restartPlayback(){
    const target=episodic?playbackTarget??targetRef.current??{season:Number(season),episode:Number(episode)}:undefined
    const video=player.current
    if(video&&source&&Number.isFinite(video.duration)&&video.duration>0){resume.current={time:0,play:true};video.currentTime=0;void video.play().catch(()=>{});return}
    void start(provider,target,false,true)
  }

  useEffect(() => {
    if (!error || loading || provider !== 'auto' || getPersistentSettings().autoFallback === false || !online) return
    const alternative = sourceHealth.order(Object.keys(automaticProviderNames)).find(id => !attemptedProviders.current.has(id))
    if (!alternative) return
    const timer = window.setTimeout(() => {
      setFallbackNote('Пробуем другой источник: ' + providerNames[alternative])
      void start(alternative, targetRef.current, true)
    }, 500)
    return () => window.clearTimeout(timer)
  }, [error, loading, provider, source?.url, playbackTarget, online])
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
  const playerSettings: PlayerSetting[] = [
    { label: 'Источник', value: provider,
    options: [{ value: 'auto', label: 'Автоматически' }, ...Object.entries(providerNames).map(([value, label]) => ({ value, label }))],
    change: (value: string) => { setProvider(value); rememberPreference({ provider: value }); if(source || error || loading) void start(value) },
    note: provider === 'auto' && activeProvider ? providerNames[activeProvider] ?? activeProvider : undefined,
  }]
  if (episodic) playerSettings.push({ label: 'Автопереход', value: settings.autoplayNextEpisode ? 'on' : 'off', options: [{value:'on',label:'Вкл.'},{value:'off',label:'Выкл.'}], change: value => { setSettings(updatePersistentSetting('autoplayNextEpisode', value === 'on')) } })
  if (episodic) playerSettings.push({ label: 'Вы ещё смотрите?', value: settings.playbackCheckIn ? 'on' : 'off', options: [{value:'on',label:'Вкл.'},{value:'off',label:'Выкл.'}], change: value => { setSettings(updatePersistentSetting('playbackCheckIn', value === 'on')) } })
  const actualQuality = actualResolution ? playbackQualityLabel(actualResolution.width, actualResolution.height) : undefined
  const actualTier=actualResolution?playbackQualityTier(actualResolution.width,actualResolution.height):0
  const hasHigherQuality=[...hlsLevels.map(level=>level.label),...sources.map(item=>item.label)].some(label=>Number(label.match(/^(\d{3,4})p/i)?.[1])>actualTier)
  const sourceQualityLabel = (item: Source, index: number) => index === quality && actualQuality && !/^(авто|auto)$/i.test(item.label) ? actualQuality : item.label
  if (sources.length > 1) playerSettings.push({
    label: 'Качество видео', value: String(quality), options: sources.map((item, index) => ({ value: String(index), label: sourceQualityLabel(item,index) })), note: actualQuality,
    change: value => {
      const index = Number(value)
      const label = sources[index]?.label ?? ''
      const height = label.match(/^(\d{3,4})p$/i)?.[1]
      if (height || /^(авто|auto)$/i.test(label)) rememberPreference({ quality: height ?? 'auto' })
      selectQuality(index)
    },
  })
  if (hlsLevels.length > 1) playerSettings.push({
    label: sources.length > 1 ? 'Качество потока' : 'Качество видео', value: String(hlsLevel), note: actualQuality,
    options: [{ value: '-1', label: 'Авто' }, ...hlsLevels.map(level => ({ value: String(level.index), label: level.label }))],
    change: value => {
      const level = Number(value)
      setHlsLevel(level)
      const selected = hlsRef.current?.levels[level]
      const height = selected && playbackQualityTier(selected.width, selected.height)
      if (level === -1 || height) rememberPreference({ quality: level === -1 ? 'auto' : String(height) })
      if (hlsRef.current) hlsRef.current.nextLevel = level
    },
  })
  if (audioOptions.length > 0) playerSettings.push({
    label: 'Озвучка', disabled:audioOptions.length===1, value: String(audioOptions.some(option=>option.index===audioIndex)?audioIndex:audioOptions[0].index), options: audioOptions.map(option => ({ value: String(option.index), label: option.label + (option.theaterAudio ? ' · звук из кинотеатра' : '') })),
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

  if (!playerSettings.some(s=>s.label==='Качество видео')) playerSettings.push({label:'Качество видео',value:'current',options:[{value:'current',label:actualQuality || hlsLevels[0]?.label || source?.label || 'Авто'}],change:()=>{},disabled:true,note:source && (actualQuality || hlsLevels.length === 1) ? 'Источник предлагает одно качество' : undefined})
  if (!playerSettings.some(s=>s.label==='Озвучка')) playerSettings.push({label:'Озвучка',value:'current',options:[{value:'current',label:source?'По умолчанию':'После запуска'}],change:()=>{},disabled:true})
  const settingOrder=['Источник','Качество видео','Озвучка','Автопереход','Вы ещё смотрите?']
  playerSettings.sort((a,b)=>settingOrder.indexOf(a.label)-settingOrder.indexOf(b.label))
  return <section className='film-card-playback' aria-label='Плеер'>
    {!episodic&&source&&<p className='film-card-hint' role='status'>{verifiedMovieMetadata?'Источник подтвердил идентификатор или название и год фильма.':'Источник не предоставил подтверждение точной версии фильма.'}</p>}
    {fallbackNote && <p className='film-card-hint' role='status'>{fallbackNote}</p>}
    {episodic && episodes === undefined && <div role='status'>
      <span className='sr-only'>Загружаем список серий.</span>
      <div className='film-card-skeleton film-card-skeleton-episodes' aria-hidden='true'><span /><span /><span /></div>
    </div>}
    {(!episodic || episodes !== undefined) && (!source || (episodic && !episodes?.length)) && <form className='film-card-playback-controls' onSubmit={event => {
      event.preventDefault()
      void start()
    }}>
      {episodic && !episodes?.length && <>
        <label>Сезон <input type='number' min={0} max={9999} required disabled={loading} value={season} onChange={event => setSeason(event.target.value)} /></label>
        <label>Серия <input type='number' min={1} max={9999} required disabled={loading} value={episode} onChange={event => setEpisode(event.target.value)} /></label>
      </>}
      <button type='submit' className='film-card-similar' disabled={loading}>
        <Play size={17} />{loading ? 'Подключаем видео…' : episodic ? 'Смотреть серию' : 'Смотреть'}
      </button>
    </form>}
    <PlayerChrome videoRef={player} session={sessionId + ':' + (source?.url ?? '')} available={!!source} loading={loading} phase={error?'idle':phase} onCancel={cancelPlayback} error={error}
      previous={episodic ? episodeNavigation(-1) : undefined}
      next={episodic ? episodeNavigation(1) : undefined} settings={playerSettings} segments={source} upNext={upNext && { label: (settings.playbackCheckIn && consecutiveEpisodes.current >= 3 ? 'Вы ещё смотрите? · ' : '') + 'Сезон ' + upNext.target.season + ' · Серия ' + upNext.target.episode, seconds: upNext.seconds, open: () => { consecutiveEpisodes.current = 0; void start(provider, upNext.target) }, cancel: () => setUpNext(undefined) }}>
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
        if (episodic && playbackTarget && !video.paused && !video.seeking && navigator.onLine && document.visibilityState === 'visible' && video.duration - video.currentTime <= 30 && video.duration - video.currentTime > 0 && video.readyState >= 3) {
          const index = orderedEpisodes.findIndex(item => item.season === playbackTarget.season && item.episode === playbackTarget.episode)
          const next = index >= 0 ? orderedEpisodes[index + 1] : undefined
          const connection = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection
          if (next && !connection?.saveData && !/2g/.test(connection?.effectiveType ?? '')) {
            const key = playbackQuery(film.tmdbId, chooseProvider(provider), next)
            if (preparedKey.current !== key) { preparedKey.current = key; nextPreparation.prepare(key) }
          }
        }
        const reached = playbackTarget ? episodeReachedCredits(video.currentTime, video.duration, source?.credits) : !episodic && movieReachedCredits(video.currentTime, video.duration, source?.credits)
        const saved = useLibrary.getState().films[film.tmdbId]?.playback?.[positionKey(playbackTarget)]
        if (video === player.current && !video.paused && !video.seeking && (Date.now() - lastSaved.current >= 15_000 || reached && !saved?.completed)) savePosition(video, playbackTarget)
      }}
      onEnded={event => {
        const video = event.currentTarget
        if (!Number.isFinite(video.duration) || video.currentTime < video.duration - 1) return
        if (video !== player.current) return
        const target = playbackTarget
        flushWatchTime()
        savePosition(video, target, true)
        if (!episodic || !target) return
        const index = orderedEpisodes.findIndex(item => item.season === target.season && item.episode === target.episode)
        const next = index >= 0 ? orderedEpisodes[index + 1] : undefined
        consecutiveEpisodes.current++
        const current = getPersistentSettings()
        if (next) setUpNext({ target: { season: next.season, episode: next.episode }, seconds: current.autoplayNextEpisode && !(current.playbackCheckIn && consecutiveEpisodes.current >= 3) ? nextEpisodeDelay : undefined })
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
    {source&&actualResolution&&playbackQualityTier(actualResolution.width,actualResolution.height)<=360&&<p role='status' className='film-card-hint'>Текущее качество: {actualQuality}. {hasHigherQuality?'В настройках есть более высокое качество; в режиме «Авто» оно зависит от соединения.':'Более высокого качества текущий поток плееру не сообщил.'}</p>}
    {source&&audioOptions.length===0&&<p role='status' className='film-card-hint'>Наличие отдельной русской дорожки не подтверждено. В текущем потоке плеер не получил список озвучек.</p>}
    {audioPreference === 'dub' && audioOptions.length > 0 && audioOptions.some(option => isForeignAudio(option.label, option.language)) && !audioOptions.some(option => isRussianAudio(option.label, option.language)) && <p role='status' className='film-card-hint'>Источник не сообщил о русской дорожке. Проверьте озвучку или выберите другой источник.</p>}
    {episodic && <div className='film-playing-episode' aria-live='polite' aria-atomic='true'>
      <span>{source && playbackTarget ? 'Сейчас смотрите' : loading ? 'Подключаем серию' : 'Выбрана серия'}</span>
      <strong>Сезон {source && playbackTarget ? playbackTarget.season : season} · Серия {source && playbackTarget ? playbackTarget.episode : episode}</strong>
    </div>}
    {(source||resumablePlayback(entry)||episodic&&episodeResumeTarget(entry,episodes??[]))&&!loading&&<button type='button' className='film-card-similar film-restart' onClick={restartPlayback}>{episodic?'С начала серии':'С начала фильма'}</button>}
    {episodic&&episodeStatus==='error'&&<button type='button' className='film-card-similar' onClick={retryEpisodes}>Повторить загрузку серий</button>}
    {error && <p role='status' className='film-card-hint'>{error} <button type='button' className='film-card-similar' disabled={loading} onClick={() => { void start(provider, targetRef.current) }}>Повторить</button>{activeProvider && <button type='button' className='film-card-similar' disabled={loading} onClick={() => { const alternative = Object.keys(providerNames).find(id => id !== activeProvider); if (alternative) { setProvider(alternative); void start(alternative, targetRef.current) } }}>Другой источник</button>}</p>}
    {!!episodes?.length && <EpisodeGrid filmId={film.tmdbId} title={film.title} imdbId={film.imdbId} tvmazeId={film.providerTvmazeId} onEnrich={onEnrichEpisodes} episodes={episodes} selected={{ season: Number(season), episode: Number(episode) }}
      entry={entry} fallback={posterUrl(film)} disabled={loading} onMarkResume={target=>{const library=useLibrary.getState();if(library.ownerId!==libraryOwner)return;library.updateFilm(film.tmdbId,{resumeEpisode:{season:target.season,episode:target.episode,updatedAt:Date.now()},details:library.films[film.tmdbId]?.details??snapshotFilm(film),resumeHidden:false});if(!source){setSeason(String(target.season));setEpisode(String(target.episode))}}} onSelect={target => { void start(provider, target); document.querySelector('.hive-player-surface')?.scrollIntoView({ block: 'center' }) }} />}
    {episodic&&onSaveProgress&&<details className='film-progress-manual'><summary>Отметить последнюю просмотренную серию</summary><ManualEpisodeProgress episodes={episodes??[]} status={episodeStatus} retry={retryEpisodes} progress={entry?.progress} save={onSaveProgress}/></details>}
  </section>
}

import { Play } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/cmps/ui/select'
import type { Film } from '@/vf/utils/films'
import type { EpisodeProgress } from '@/store/library'

type Source = { label: string; url: string }

export function FilmCardPlayback({ film, progress }: { film: Film; progress?: EpisodeProgress | null }) {
  const episodic = film.mediaType === 'tv'
  const [season, setSeason] = useState(String(progress?.season ?? 1))
  const [episode, setEpisode] = useState(String(progress?.episode ?? 1))
  const [sources, setSources] = useState<Source[]>([])
  const [quality, setQuality] = useState(0)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const request = useRef<AbortController | undefined>(undefined)
  const player = useRef<HTMLVideoElement>(null)
  const resume = useRef({ time: 0, play: true })
  const source = sources[quality]

  useEffect(() => () => request.current?.abort(), [])

  async function start() {
    if (request.current) return
    const controller = new AbortController()
    request.current = controller
    setLoading(true)
    setError('')
    setSources([])
    try {
      const query = new URLSearchParams({ id: String(film.tmdbId) })
      if (episodic) { query.set('season', season); query.set('episode', episode) }
      const response = await fetch(`/api/playback?${query}`, { signal: controller.signal })
      const data = await response.json() as { sources?: Source[]; error?: string }
      if (!response.ok || !data.sources?.length) {
        setError(data.error ?? 'Видео для этой карточки недоступно.')
        return
      }
      const sources = data.sources
      resume.current = { time: 0, play: true }
      const preferred = sources.findIndex(item => item.label === '720p')
      const lower = sources.findIndex(item => Number.parseInt(item.label) < 720)
      setQuality(preferred >= 0 ? preferred : Math.max(0, lower))
      setSources(sources)
    } catch {
      if (!controller.signal.aborted) setError('Источник видео сейчас недоступен. Попробуй ещё раз.')
    } finally {
      if (!controller.signal.aborted) setLoading(false)
      request.current = undefined
    }
  }

  function selectQuality(index: number, play = !(player.current?.paused ?? false)) {
    resume.current = { time: player.current?.currentTime ?? 0, play }
    setError('')
    setQuality(index)
  }

  return <section className='film-card-playback' aria-label='Плеер'>
    {(!source || episodic) && <form className='film-card-playback-controls' onSubmit={event => {
      event.preventDefault()
      void start()
    }}>
      {episodic && <>
        <label>Сезон <input type='number' min={1} max={9999} required disabled={loading} value={season} onChange={event => setSeason(event.target.value)} /></label>
        <label>Серия <input type='number' min={1} max={9999} required disabled={loading} value={episode} onChange={event => setEpisode(event.target.value)} /></label>
      </>}
      <button type='submit' className='film-card-similar' disabled={loading}>
        <Play size={17} />{loading ? 'Подключаем видео…' : episodic ? 'Смотреть серию' : 'Смотреть'}
      </button>
    </form>}
    {source && <video key={source.url} ref={player} src={source.url} controls playsInline preload='metadata'
      onLoadedMetadata={event => {
        const video = event.currentTarget
        const { time, play } = resume.current
        if (time > 0 && time < video.duration) video.currentTime = time
        if (play) void video.play().catch(() => {})
      }}
      onError={() => {
        if (quality + 1 < sources.length) selectQuality(quality + 1, resume.current.play)
        else setError(sources.length > 1 ? 'Видео не удалось загрузить. Попробуйте другое качество.' : 'Браузер не смог воспроизвести поток.')
      }} />}
    {source && sources.length > 1 && <div className='film-card-playback-quality'>
      <span>Качество</span>
      <Select value={String(quality)} onValueChange={value => selectQuality(Number(value))}>
        <SelectTrigger aria-label='Качество видео' className='film-card-quality-trigger'><SelectValue /></SelectTrigger>
        <SelectContent className='workspace-genre-menu film-card-quality-menu' data-voroforce-input-ignore>
          {sources.map((item, index) => <SelectItem key={item.label} value={String(index)} className='workspace-genre-option'>{item.label}</SelectItem>)}
        </SelectContent>
      </Select>
    </div>}
    {error && <p role='status' className='film-card-hint'>{error}</p>}
  </section>
}

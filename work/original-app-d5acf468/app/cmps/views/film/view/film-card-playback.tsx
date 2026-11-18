import { Play } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/cmps/ui/select'

type Source = { label: string; url: string }

export function FilmCardPlayback() {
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
    try {
      const response = await fetch('/api/playback/interstellar', { signal: controller.signal })
      if (!response.ok) throw new Error('Playback lookup failed')
      const { sources } = await response.json() as { sources: Source[] }
      if (!sources.length) throw new Error('No compatible source')
      resume.current = { time: 0, play: true }
      const preferred = sources.findIndex(item => item.label === '720p')
      setQuality(preferred >= 0 ? preferred : sources.findIndex(item => Number.parseInt(item.label) < 720) >= 0
        ? sources.findIndex(item => Number.parseInt(item.label) < 720) : 0)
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

  if (!source) return <div className='film-card-playback'>
    <button type='button' className='film-card-similar' disabled={loading} onClick={() => void start()}>
      <Play size={17} />{loading ? 'Подключаем видео…' : 'Смотреть'}
    </button>
    {error && <p role='status' className='film-card-hint'>{error}</p>}
  </div>

  return <section className='film-card-playback' aria-label='Плеер фильма'>
    <video key={source.label} ref={player} src={source.url} controls playsInline preload='metadata'
      onLoadedMetadata={event => {
        const video = event.currentTarget
        const { time, play } = resume.current
        if (time > 0 && time < video.duration) video.currentTime = time
        if (play) void video.play().catch(() => {})
      }}
      onError={() => {
        if (quality + 1 < sources.length) selectQuality(quality + 1, resume.current.play)
        else setError('Видео не удалось загрузить. Попробуй другое качество.')
      }} />
    <div className='film-card-playback-quality'>
      <span>Качество</span>
      <Select value={String(quality)} onValueChange={value => selectQuality(Number(value))}>
        <SelectTrigger aria-label='Качество видео' className='film-card-quality-trigger'><SelectValue /></SelectTrigger>
        <SelectContent className='workspace-genre-menu film-card-quality-menu' data-voroforce-input-ignore>
          {sources.map((item, index) => <SelectItem key={item.label} value={String(index)} className='workspace-genre-option'>{item.label}</SelectItem>)}
        </SelectContent>
      </Select>
    </div>
    {error && <p role='status' className='film-card-hint'>{error}</p>}
  </section>
}

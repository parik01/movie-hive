import { useEffect, useState } from 'react'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/cmps/ui/select'
import type { EpisodeProgress as EpisodeMarker } from '@/store/library'
import type { Film } from '@/vf/utils/films'
import { EpisodeCount } from './episode-count'
import { loadCatalogEpisodes } from './local-catalog'

export function EpisodeProgress({ film, watched, progress, save }: {
  film: Film
  watched?: boolean
  progress?: EpisodeMarker | null
  save: (progress: EpisodeMarker | null) => void
}) {
  const [episodes, setEpisodes] = useState<EpisodeMarker[]>([])
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [retry, setRetry] = useState(0)
  const [selectedSeason, setSelectedSeason] = useState<number>()
  const [selectedEpisode, setSelectedEpisode] = useState<number>()
  const { tmdbId, imdbId } = film
  useEffect(() => {
    const request = new AbortController()
    setStatus('loading')
    loadCatalogEpisodes(tmdbId, imdbId, request.signal).then(result => {
      if (request.signal.aborted) return
      setEpisodes(result)
      setStatus('ready')
    }).catch(() => { if (!request.signal.aborted) setStatus('error') })
    return () => request.abort()
  }, [tmdbId, imdbId, retry])

  const seasons = [...new Set(episodes.map(item => item.season))]
  const season = selectedSeason ?? (progress && seasons.includes(progress.season) ? progress.season : seasons.find(number=>number>0) ?? seasons[0])
  const seasonEpisodes = episodes.filter(item => item.season === season)
  const preferredEpisode = selectedEpisode ?? (season === progress?.season ? progress?.episode : undefined)
  const episode = seasonEpisodes.find(item => item.episode === preferredEpisode)?.episode ?? seasonEpisodes[0]?.episode
  const canSave = status === 'ready' && season !== undefined && episode !== undefined &&
    (season !== progress?.season || episode !== progress?.episode)
  return <form className='film-card-episode' onSubmit={event => {
    event.preventDefault()
    if (canSave && season !== undefined && episode !== undefined) save({ season, episode })
  }}>
    <h3>Последний просмотренный эпизод</h3>
    <div>
      {status === 'ready' && seasons.length > 0 && <>
        <Select value={String(season)} onValueChange={value => {
          setSelectedSeason(Number(value))
          setSelectedEpisode(undefined)
        }}>
          <SelectTrigger aria-label='Сезон'><SelectValue /></SelectTrigger>
          <SelectContent className='workspace-genre-menu film-card-quality-menu' data-voroforce-input-ignore>{seasons.map(value =>
            <SelectItem key={value} value={String(value)}>{value===0?'Спецвыпуски':'Сезон '+value}</SelectItem>)}</SelectContent>
        </Select>
        <Select value={String(episode)} onValueChange={value => setSelectedEpisode(Number(value))}>
          <SelectTrigger aria-label='Серия'><SelectValue /></SelectTrigger>
          <SelectContent className='workspace-genre-menu film-card-quality-menu' data-voroforce-input-ignore>{seasonEpisodes.map(item =>
            <SelectItem key={item.episode} value={String(item.episode)}>Серия {item.episode}</SelectItem>)}</SelectContent>
        </Select>
        <button type='submit' disabled={!canSave}>Сохранить прогресс</button>
      </>}
      {status === 'loading' && <p role='status'>Загружаем список серий…</p>}
      {status === 'ready' && seasons.length === 0 && <p role='status'>Список серий пока недоступен.</p>}
      {(status === 'error' || status === 'ready' && seasons.length === 0) && <button type='button' onClick={() => setRetry(value => value + 1)}>Повторить загрузку</button>}
      {status === 'error' && <p role='status'>Не удалось загрузить серии.</p>}
      {progress && <button type='button' onClick={() => {
        save(null)
        setSelectedSeason(undefined)
        setSelectedEpisode(undefined)
      }}>Сбросить</button>}
    </div>
    {progress && <p role='status'>Сохранено · сезон {progress.season}, серия {progress.episode}</p>}
    <EpisodeCount film={film} marker={progress} watched={watched} />
  </form>
}

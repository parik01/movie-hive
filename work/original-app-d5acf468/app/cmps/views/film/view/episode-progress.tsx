import { useState } from 'react'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/cmps/ui/select'
import type { EpisodeProgress as EpisodeMarker } from '@/store/library'


export function EpisodeProgress({ progress, save, episodes, status, retry }: {
  episodes:readonly EpisodeMarker[]
  status:'loading'|'ready'|'error'
  retry:()=>void
  progress?: EpisodeMarker | null
  save: (progress: EpisodeMarker | null) => void
}) {
  const [selectedSeason,setSelectedSeason]=useState<number>()
  const [selectedEpisode,setSelectedEpisode]=useState<number>()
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
    <h4>Последний просмотренный эпизод</h4>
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
      {(status === 'error' || status === 'ready' && seasons.length === 0) && <button type='button' onClick={retry}>Повторить загрузку</button>}
      {status === 'error' && <p role='status'>Не удалось загрузить серии.</p>}
      {progress && <button type='button' onClick={() => {
        save(null)
        setSelectedSeason(undefined)
        setSelectedEpisode(undefined)
      }}>Сбросить</button>}
    </div>
    {progress && <p role='status'>Сохранено · сезон {progress.season}, серия {progress.episode}</p>}
  </form>
}

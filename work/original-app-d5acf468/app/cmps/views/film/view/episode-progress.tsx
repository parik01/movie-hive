import { useState } from 'react'
import type { EpisodeProgress as EpisodeMarker } from '@/store/library'

export function EpisodeProgress({ progress, save }: {
  progress?: EpisodeMarker | null
  save: (progress: EpisodeMarker | null) => void
}) {
  const [season, setSeason] = useState(String(progress?.season ?? 1))
  const [episode, setEpisode] = useState(String(progress?.episode ?? 1))
  return <form className='film-card-episode' onSubmit={event => {
    event.preventDefault()
    save({ season: Number(season), episode: Number(episode) })
  }}>
    <h3>Последний просмотренный эпизод</h3>
    <div>
      <label>Сезон <input type='number' min={1} max={9999} required value={season} onChange={event => setSeason(event.target.value)} /></label>
      <label>Серия <input type='number' min={1} max={9999} required value={episode} onChange={event => setEpisode(event.target.value)} /></label>
      <button type='submit' disabled={progress?.season === Number(season) && progress.episode === Number(episode)}>Сохранить прогресс</button>
      {progress && <button type='button' onClick={() => save(null)}>Сбросить</button>}
    </div>
    {progress && <p role='status'>Сохранено · сезон {progress.season}, серия {progress.episode}</p>}
  </form>
}

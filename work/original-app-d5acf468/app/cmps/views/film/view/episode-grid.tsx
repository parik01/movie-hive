import { useState } from 'react'
import { getPersistentSettings } from '@/utils/settings'
import { Check, Film as FilmIcon } from 'lucide-react'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/cmps/ui/select'
import { episodeKey, isEpisodeComplete, type EpisodeProgress, type FilmEntry } from '@/store/library'
import type { CatalogEpisode } from './episode-provider'

const PAGE_SIZE = 12

function EpisodeArt({ image, fallback }: { image?: string; fallback: string }) {
  const [failed, setFailed] = useState<string[]>([])
  const src = image && !failed.includes(image) ? image : fallback && !failed.includes(fallback) ? fallback : ''
  return <span className='film-episode-art' data-fallback={src !== image || undefined}>
    {src ? <img key={src} src={src} alt='' loading='lazy' decoding='async' width={256} height={144}
      onError={() => setFailed(current => [...current, src])} /> : <FilmIcon size={24} aria-hidden='true' />}
  </span>
}

export function EpisodeGrid({ episodes, selected, entry, fallback, disabled, onSelect }: {
  episodes: CatalogEpisode[]
  selected: EpisodeProgress
  entry?: FilmEntry
  fallback: string
  disabled: boolean
  onSelect: (episode: EpisodeProgress) => void
}) {
  const [season, setSeason] = useState(selected.season)
  const [hideSpoilers, setHideSpoilers] = useState(() => getPersistentSettings().hideEpisodeSpoilers !== false)
  const [page, setPage] = useState<number>()
  const seasons = [...new Set(episodes.map(item => item.season))]
  const seasonEpisodes = episodes.filter(item => item.season === season)
  const selectedIndex = season === selected.season ? seasonEpisodes.findIndex(item => item.episode === selected.episode) : 0
  const currentPage = page ?? Math.floor(Math.max(0, selectedIndex) / PAGE_SIZE)
  const count = episodes.filter(item => isEpisodeComplete(entry, item)).length
  return <section className='film-episode-grid' aria-label='Серии'>
    <div className='film-episode-grid-heading'>
      <h4>Серии <small>{count} из {episodes.length} просмотрено</small></h4>
      <label className='film-spoiler-toggle'><input type='checkbox' checked={hideSpoilers} onChange={event => setHideSpoilers(event.target.checked)} /> Без спойлеров</label>
      {seasons.length > 1 && <Select value={String(season)} onValueChange={value => { setSeason(Number(value)); setPage(undefined) }}>
        <SelectTrigger className='film-card-quality-trigger' aria-label='Сезон'><SelectValue /></SelectTrigger>
        <SelectContent className='workspace-genre-menu film-card-quality-menu'>
          {seasons.map(number => <SelectItem key={number} value={String(number)}>Сезон {number}</SelectItem>)}
        </SelectContent>
      </Select>}
    </div>
    <div className='film-episode-tiles'>
      {seasonEpisodes.slice(currentPage * PAGE_SIZE, (currentPage + 1) * PAGE_SIZE).map(item => {
        const key = episodeKey(item.season, item.episode)
        const position = entry?.playback?.[key]
        const complete = isEpisodeComplete(entry, item)
        const concealed = hideSpoilers && !complete
        return <button type='button' key={key} className='film-episode-tile' disabled={disabled}
          aria-pressed={selected.season === item.season && selected.episode === item.episode}
          onClick={() => onSelect(item)}>
          <EpisodeArt key={key} image={concealed ? undefined : item.image} fallback={fallback} />
          {!complete && !!position?.duration && <progress aria-label='Прогресс серии' value={position.time} max={position.duration} />}
          <span className='film-episode-label'>
            <span>{item.episode}. {concealed ? 'Серия' : item.name || 'Серия'}</span>
            {complete && <Check size={14} aria-label='Просмотрено' />}
          </span>
        </button>
      })}
    </div>
    {seasonEpisodes.length > PAGE_SIZE && <div className='film-episode-pages'>
      <button type='button' disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}>← Назад</button>
      <span>{currentPage * PAGE_SIZE + 1}–{Math.min((currentPage + 1) * PAGE_SIZE, seasonEpisodes.length)} из {seasonEpisodes.length}</span>
      <button type='button' disabled={(currentPage + 1) * PAGE_SIZE >= seasonEpisodes.length} onClick={() => setPage(currentPage + 1)}>Далее →</button>
    </div>}
  </section>
}

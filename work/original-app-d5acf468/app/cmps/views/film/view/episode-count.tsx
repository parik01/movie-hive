import { useEffect, useState } from 'react'
import { isEpisodeComplete, useLibrary, type EpisodeProgress } from '@/store/library'
import type { Film } from '@/vf/utils/films'
import { Check } from 'lucide-react'
import { loadCatalogEpisodes } from './local-catalog'
import './episode-count.css'

export function ProgressPill({ label, count, total, tone = 'episode' }: {
  label: string; count: number; total: number; tone?: 'episode' | 'franchise'
}) {
  const value = Math.max(0, Math.min(count, total))
  const completion = total > 0 ? 100 * value / total : 0
  const complete = total > 0 && value === total
  return <div className='profile-progress-pill' data-tone={tone} data-complete={complete}>
    <span className='profile-progress-track' role='progressbar' aria-label={label}
      aria-valuemin={0} aria-valuemax={Math.max(1, total)} aria-valuenow={value} aria-valuetext={`${value} из ${total}`}>
      <span className='profile-progress-fill' aria-hidden='true' style={{ width: `${completion}%` }} />
    </span>
    <strong aria-hidden='true'>{value} из {total}{complete && <Check size={14} />}</strong>
  </div>
}

type EpisodeResult = { episodes: EpisodeProgress[] } | { failed: true }
export function EpisodeCount({ film, marker, watched }: {
  film: Pick<Film, 'tmdbId' | 'imdbId' | 'title'>; marker?: EpisodeProgress | null; watched?: boolean
}) {
  const { tmdbId, imdbId, title } = film
  const playback = useLibrary(state => state.films[tmdbId]?.playback)
  const [result, setResult] = useState<EpisodeResult>()
  useEffect(() => {
    const controller = new AbortController()
    setResult(undefined)
    loadCatalogEpisodes(tmdbId, imdbId, controller.signal).then(episodes => {
      if (!controller.signal.aborted) setResult({ episodes })
    }).catch(() => {
      if (!controller.signal.aborted) setResult({ failed: true })
    })
    return () => controller.abort()
  }, [tmdbId, imdbId])

  if (!result) return <p className='episode-count-note' role='status'>Загружаем список серий…</p>
  if ('failed' in result) return <p className='episode-count-note'>Не удалось загрузить список серий.</p>
  const total = result.episodes.length
  if (!total) return <p className='episode-count-note'>Нет данных об общем числе серий.</p>
  const index = marker ? result.episodes.findIndex(item => item.season === marker.season && item.episode === marker.episode) : -1
  if (marker && index < 0 && !watched && !playback) return <p className='episode-count-note'>Отмеченной серии нет в списке эпизодов.</p>
  const count = result.episodes.filter(item => isEpisodeComplete({ progress: marker, watched, playback }, item)).length
  return <ProgressPill label={`Прогресс: ${title}`} count={count} total={total} />
}

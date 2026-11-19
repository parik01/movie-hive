import { useEffect, useState } from 'react'
import type { EpisodeProgress } from '@/store/library'
import type { Film } from '@/vf/utils/films'
import { Check } from 'lucide-react'
import { loadCatalogEpisodes } from './local-catalog'
import './episode-count.css'

export function ProgressPill({ label, count, total }: { label: string; count: number; total: number }) {
  const completion = total ? 100 * count / total : 0
  return <div className='profile-progress-pill'>
    <progress aria-label={label} aria-valuetext={`${count} из ${total}`} value={count} max={Math.max(1, total)}
      style={{ color: `color-mix(in oklab, #6997ee, #ebbc6d ${completion}%)` }} />
    <strong aria-hidden='true'>{count} из {total}{total > 0 && count === total && <Check size={14} />}</strong>
  </div>
}

type EpisodeResult = { episodes: EpisodeProgress[] } | { failed: true }
export function EpisodeCount({ film, marker, watched }: {
  film: Pick<Film, 'tmdbId' | 'imdbId' | 'title'>; marker?: EpisodeProgress | null; watched?: boolean
}) {
  const { tmdbId, imdbId, title } = film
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
  if (marker && index < 0 && !watched) return <p className='episode-count-note'>Отмеченной серии нет в списке эпизодов.</p>
  return <ProgressPill label={`Прогресс: ${title}`} count={watched ? total : index + 1} total={total} />
}

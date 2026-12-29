import { useMemo } from 'react'
import { Play, X } from 'lucide-react'
import { useLibrary, type FilmEntry } from '@/store/library'
import { useWorkspace } from '@/store/workspace'
import { Film } from '@/vf/utils/films'
import { resumePresentation } from '../views/film/view/episode-resume'
import { catalogEpisodeSnapshot, type CatalogSummary } from '../views/film/view/local-catalog'
import { DiaryPoster } from './poster-tile'

const openFilm = (item: CatalogSummary, resume?: boolean) => useWorkspace.getState().openFilm(new Film(item), resume)

/** Unfinished films and series, latest first. */
export function ContinueShelf({ saved, films, limit }: { saved: CatalogSummary[]; films: Record<string, FilmEntry>; limit?: number }) {
  const items = useMemo(() => saved.flatMap(item => {
    const film = new Film(item)
    const episodic = film.mediaType === 'tv'
    const resume = resumePresentation(films[item.id], episodic, episodic ? catalogEpisodeSnapshot(film.tmdbId, film.imdbId, { seasonCounts: film.seasonCounts, tvmazeId: film.providerTvmazeId }) : [])
    if (!resume) return []
    const { target, pendingFrom, seconds, percent, updatedAt } = resume
    const time = seconds ? `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}` : ''
    const label = [target && `Сезон ${target.season} · Серия ${target.episode}`, pendingFrom && `Последняя отметка: С${pendingFrom.season} Э${pendingFrom.episode}`, time].filter(Boolean).join(' · ')
    return [{ item, label, percent, updatedAt }]
  }).sort((a, b) => b.updatedAt - a.updatedAt).slice(0, limit), [saved, films, limit])
  if (!items.length) return null
  return <section className='profile-continue' aria-labelledby='profile-continue-title'>
    <h2 id='profile-continue-title'>Продолжить просмотр</h2>
    <ul>{items.map(({ item, label, percent }) => <li key={item.id}>
      <button type='button' aria-label={`Продолжить просмотр: ${item.title}`} onClick={() => openFilm(item, true)}>
        <DiaryPoster film={new Film(item)} />
        <span className='profile-continue-copy'><strong>{item.title}</strong><small>{label}</small>
          {percent !== undefined && <progress aria-label='Просмотрено' value={percent} max={100} />}</span>
        <Play size={15} aria-hidden='true' />
      </button>
      <button type='button' className='profile-continue-remove' aria-label={`Убрать «${item.title}» из продолжения просмотра`}
        title='Убрать из продолжения просмотра' onClick={() => useLibrary.getState().updateFilm(item.id, { resumeHidden: true })}><X size={13} aria-hidden='true' /></button>
    </li>)}</ul>
  </section>
}

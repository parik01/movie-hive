import { useState } from 'react'
import { Film as FilmIcon } from 'lucide-react'
import { useWorkspace } from '@/store/workspace'
import { posterUrl } from '@/utils/film-presentation'
import { Film } from '@/vf/utils/films'
import type { CatalogSummary } from '../views/film/view/local-catalog'

export function WatchlistGallery({ items }: { items: CatalogSummary[] }) {
  const openFilm = useWorkspace(state => state.openFilm)
  const [hovered, setHovered] = useState<number>()
  const [focused, setFocused] = useState<number>()
  const [failedPosters, setFailedPosters] = useState<Record<number, string>>({})
  const expanded = hovered ?? focused ?? items[Math.floor(items.length / 2)]?.id
  const expandedGrow = Math.max(1, (items.length - 1) * 0.52 / 0.48)

  return <div className='workspace-watchlist-gallery' role='group' aria-label='Постеры списка «Хочу посмотреть»'
    onPointerLeave={() => setHovered(undefined)}>
    {items.map(item => {
      const film = new Film(item)
      const poster = posterUrl(film)
      return <button key={item.id} data-expanded={expanded === item.id} aria-label={`Открыть: ${film.title}`}
        style={{ flexGrow: expanded === item.id ? expandedGrow : 1 }}
        onPointerEnter={event => { if (event.pointerType !== 'touch') setHovered(item.id) }}
        onFocus={() => { setHovered(undefined); setFocused(item.id) }}
        onBlur={() => setFocused(undefined)}
        onClick={() => openFilm(film)}>
        {poster && failedPosters[item.id] !== poster
          ? <img src={poster} alt='' decoding='async' onError={() => setFailedPosters(current => ({ ...current, [item.id]: poster }))} />
          : <FilmIcon size={26} aria-hidden='true' />}
        <span>{film.title}</span>
      </button>
    })}
  </div>
}

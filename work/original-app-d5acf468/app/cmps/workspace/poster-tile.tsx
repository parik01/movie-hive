import { memo, useEffect, useMemo, useRef, useState } from 'react'
import { Bookmark, CheckCheck, Film as FilmIcon, Heart, Star, X } from 'lucide-react'
import { useLibrary } from '@/store/library'
import { showToast } from '@/store/toast'
import { useWorkspace } from '@/store/workspace'
import { genreNames, kindNames, posterUrl, snapshotFilm } from '@/utils/film-presentation'
import { openFromPoster } from '@/utils/poster-transition'
import { usePosterRecovery } from '@/utils/poster-recovery'
import { Film } from '@/vf/utils/films'
import { CATALOG_PAGE_SIZE, loadCatalogDetails, type CatalogSummary } from '../views/film/view/local-catalog'
import { catalogPosterAttributes } from './catalog-prefetch'

export const pluralWorks = (count: number) => ({ one: 'произведение', few: 'произведения', many: 'произведений', other: 'произведения', zero: 'произведений', two: 'произведения' })[new Intl.PluralRules('ru').select(count)]

// Keep the same poster geometry; reveal only after the selected image is decoded.
const decodedPosters = new Set<string>()
function revealPoster(image: HTMLImageElement) {
  const source = image.currentSrc || image.src
  if (!image.complete || !image.naturalWidth) return
  if (decodedPosters.has(source)) { image.dataset.posterReady = 'cached'; return }
  const reveal = () => {
    if (!image.isConnected || (image.currentSrc || image.src) !== source || !image.naturalWidth) return
    decodedPosters.add(source)
    if (decodedPosters.size > 512) decodedPosters.delete(decodedPosters.values().next().value!)
    image.dataset.posterReady = 'true'
  }
  if (typeof image.decode === 'function') void image.decode().then(reveal, reveal)
  else reveal()
}
// Inside one category the kind repeats on every tile, so the genre says more.
const mainGenre = (genres?: string[]) => {
  const genre = genres?.find(item => genreNames[item] && !['Animation', 'Anime', 'TV Movie'].includes(item))
  return genre && genreNames[genre]
}
export const PosterTile = memo(function PosterTile({ data, showReview = false, catalogIndex, showKind = false, onRemove }: { data: CatalogSummary; showReview?: boolean; catalogIndex?: number; showKind?: boolean; onRemove?: () => void }) {
  const openFilm = useWorkspace(state => state.openFilm)
  const entry = useLibrary(state => state.films[data.id])
  const isCatalog = catalogIndex !== undefined
  const [useOriginalPoster, setUseOriginalPoster] = useState(false)
  const film = useMemo(() => new Film(data), [data])
  const primaryPoster = posterUrl(film)
  const { poster, broken, recover, remember } = usePosterRecovery(film, primaryPoster, false)
  useEffect(() => setUseOriginalPoster(false), [data.id, poster])
  const eagerPoster = isCatalog && catalogIndex < 6
  const { srcSet: posterSources, sizes: posterSizes } = catalogPosterAttributes(poster, eagerPoster, isCatalog && !useOriginalPoster)
  const prefetch = useRef<number>(undefined)
  const clearPrefetch = () => window.clearTimeout(prefetch.current)
  const warmFilm = () => {
    void import('../views/film/view/film-card-dialog').catch(() => {})
    void loadCatalogDetails(data.id, AbortSignal.timeout(7000)).catch(() => {})
  }
  const prefetchDetails = () => {
    if (!isCatalog) return
    clearPrefetch()
    prefetch.current = window.setTimeout(warmFilm, 180)
  }
  const openTile = (tile: HTMLElement) => {
    clearPrefetch()
    // Start metadata and the dialog chunk together, including on touch devices.
    warmFilm()
    openFromPoster(tile, data.id, () => openFilm(film))
  }
  useEffect(() => () => window.clearTimeout(prefetch.current), [])
  return <article className='workspace-film-tile' data-collection-item={!!onRemove||undefined}>
    <button type='button' onClick={event=>{if(event.ctrlKey||event.metaKey||event.shiftKey){window.open('/film/'+data.id,'_blank','noopener,noreferrer');return}openTile(event.currentTarget)}} onMouseDown={event=>{if(event.button===1)event.preventDefault()}} onAuxClick={event=>{if(event.button===1){event.preventDefault();clearPrefetch();window.open('/film/'+data.id,'_blank','noopener,noreferrer')}}} aria-label={`Открыть: ${film.title}`} data-catalog-film-id={isCatalog ? data.id : undefined}
      onPointerEnter={event => { if (event.pointerType === 'mouse') prefetchDetails() }} onPointerLeave={clearPrefetch}
      onFocus={prefetchDetails} onBlur={clearPrefetch}>
      <div className='workspace-tile-poster'>
        {!broken && poster ? <img key={poster + ':' + useOriginalPoster} className='workspace-poster-image' ref={image => { if (image) revealPoster(image) }} onLoad={event => { revealPoster(event.currentTarget); remember() }} loading={eagerPoster ? 'eager' : 'lazy'}
          fetchPriority={catalogIndex === 0 ? 'high' : undefined} decoding='async' src={poster}
          srcSet={posterSources} sizes={posterSources ? posterSizes : undefined} width={300} height={450}
          alt='' onError={() => posterSources ? setUseOriginalPoster(true) : recover()} /> : <FilmIcon size={28} />}
        {!!entry?.rating && <span className='workspace-personal-rating'><Star size={10} fill='currentColor' />{entry.rating.toLocaleString('ru')}</span>}
        {isCatalog && Number.isFinite(film.rating) && <span className='workspace-tile-score'><Star size={10} fill='currentColor' aria-hidden='true' />{(film.rating / 10).toLocaleString('ru', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}</span>}
        {(entry?.favorite || !isCatalog && (entry?.watched || entry?.watchlist)) && <span className='workspace-tile-flags'>
          {entry?.favorite && <Heart size={12} fill='currentColor' />}{!isCatalog && entry?.watched && <CheckCheck size={14} />}{!isCatalog && entry?.watchlist && <Bookmark size={12} />}
        </span>}
      </div>
      <h3>{film.title}</h3>
      <p className='workspace-tile-meta'><time>{film.year || '—'}</time><span>·</span> {isCatalog && !showKind && mainGenre(film.genres) || kindNames[film.kind]}{!isCatalog && !entry?.rating && Number.isFinite(film.rating) && <><span>·</span><Star size={10} />{(film.rating / 10).toLocaleString('ru', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}</>}</p>
    </button>
    {isCatalog && <div className='workspace-tile-actions' role='group' aria-label={`Отметки: ${film.title}`}>
      {([{ key: 'watchlist', label: 'Хочу посмотреть', Icon: Bookmark }, { key: 'watched', label: 'Просмотрено', Icon: CheckCheck }] as const)
        .map(({ key, label, Icon }) => <button key={key} type='button' aria-label={label} title={label} aria-pressed={!!entry?.[key]}
          onClick={() => {
            const library = useLibrary.getState()
            const current = library.films[data.id]
            const next = !current?.[key]
            library.updateFilm(data.id, { [key]: next, details: current?.details ?? snapshotFilm(film) })
            if (!useLibrary.getState().error) showToast(key === 'watchlist' ? (next ? 'Добавлено в «Хочу посмотреть»' : 'Убрано из «Хочу посмотреть»') : (next ? 'Отмечено как просмотренное' : 'Отметка просмотра снята'), next ? 'accent' : 'default')
          }}><Icon size={16} aria-hidden='true' fill={key==='watchlist'&&entry?.[key]?'currentColor':'none'} strokeWidth={entry?.[key]?2.8:1.6} /></button>)}
    </div>}
    {showReview && entry?.review && <p className='workspace-review-excerpt'>{entry.review}</p>}
    {onRemove && <button type='button' className='profile-remove-collection-item' aria-label={`Убрать «${film.title}» из коллекции`}
      title='Убрать из коллекции' onClick={onRemove}><X size={15} aria-hidden='true' /></button>}
  </article>
})

export function CatalogPagination({ page, total, onChange, prefetchNext }: { page: number; total: number; onChange: (page: number) => void; prefetchNext?: () => void }) {
  const last = Math.ceil(total / CATALOG_PAGE_SIZE)
  if (last <= 1) return null
  const pages = [...new Set([1, page - 2, page - 1, page, page + 1, page + 2, last])]
    .filter(number => number >= 1 && number <= last).sort((a, b) => a - b)
  return <nav className='workspace-pagination' aria-label='Страницы каталога'>
    <button disabled={page <= 1} onClick={() => onChange(page - 1)}>Назад</button>
    {pages.map((number, index) => <span key={number} className='workspace-page-number'>
      {index > 0 && number - pages[index - 1] > 1 && <span aria-hidden='true'>…</span>}
      <button aria-label={`Страница ${number}`} aria-current={number === page ? 'page' : undefined}
        onClick={() => onChange(number)}>{number}</button>
    </span>)}
    <button disabled={page >= last} onClick={() => onChange(page + 1)} onPointerEnter={prefetchNext} onFocus={prefetchNext}>Далее</button>
  </nav>
}

export function DiaryPoster({ film }: { film: Film }) {
  const [broken, setBroken] = useState(false)
  const src = posterUrl(film)
  return <span className='profile-diary-poster'>
    {src && !broken ? <img src={src} alt='' loading='lazy' onError={() => setBroken(true)} /> : <FilmIcon size={22} aria-hidden='true' />}
  </span>
}

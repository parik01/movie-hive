import * as Dialog from '@radix-ui/react-dialog'
import { ArrowUpRight, Film as FilmIcon, Search, Star, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useWorkspace } from '@/store/workspace'
import { genreNames, kindNames, posterUrl } from '@/utils/film-presentation'
import { Film } from '@/vf/utils/films'
import { loadCatalogPage, type CatalogSummary } from '../views/film/view/local-catalog'
import '../views/film/view/film-card.css'
import './hive-search.css'

const kindTabs = [
  ['all', 'Всё'],
  ['movie', 'Фильмы'],
  ['tv', 'Сериалы'],
  ['cartoon', 'Мультфильмы'],
  ['anime', 'Аниме'],
] as const

function SearchPoster({ src }: { src: string }) {
  const [broken, setBroken] = useState(false)
  useEffect(() => {
    setBroken(false)
  }, [src])
  return (
    <span className='hive-search-poster' aria-hidden='true'>
      {src && !broken
        ? <img src={src} alt='' loading='lazy' decoding='async' onError={() => setBroken(true)} />
        : <FilmIcon size={18} />}
    </span>
  )
}

export function HiveSearch({ onClose }: { onClose: () => void }) {
  const openFilm = useWorkspace(state => state.openFilm)
  const browseCatalog = useWorkspace(state => state.browseCatalog)
  const [query, setQuery] = useState('')
  const [kind, setKind] = useState<string>('all')
  const [items, setItems] = useState<CatalogSummary[]>([])
  const [total, setTotal] = useState<number>()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const trimmed = query.trim()
    const controller = new AbortController()
    setLoading(true)
    setItems([])
    setTotal(undefined)
    setError(false)
    const timer = window.setTimeout(() => {
      void loadCatalogPage(
        { query: trimmed, kind, genre: '', actor: '', director: '', pageNumber: 1 },
        controller.signal,
      )
        .then(page => {
          if (controller.signal.aborted) return
          setItems(page.items.slice(0, 12))
          setTotal(page.total)
        })
        .catch(() => {
          if (!controller.signal.aborted) setError(true)
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false)
        })
    }, trimmed ? 180 : 0)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [query, kind])

  const openSelected = (item: CatalogSummary) => {
    openFilm(new Film(item))
    onClose()
  }

  const goToCatalog = () => {
    browseCatalog({
      query: query.trim(),
      kind: kind === 'all' ? (items[0] ? new Film(items[0]).kind : 'movie') : kind,
    })
    onClose()
  }

  return (
    <Dialog.Root open onOpenChange={open => { if (!open) onClose() }}>
      <Dialog.Portal>
        <Dialog.Overlay className='film-card-overlay' />
        <Dialog.Content
          className='film-card-dialog hive-search-dialog'
          data-voroforce-input-ignore
          onPointerMove={event => event.stopPropagation()}
          onWheel={event => event.stopPropagation()}
          onOpenAutoFocus={event => {
            event.preventDefault()
            inputRef.current?.focus()
          }}
        >
          <Dialog.Close className='film-card-close' aria-label='Закрыть поиск'>
            <X size={18} />
          </Dialog.Close>
          <div className='hive-search-header'>
            <Dialog.Title>Быстрый поиск</Dialog.Title>
          </div>
          <Dialog.Description className='sr-only'>
            Поиск фильмов, сериалов, мультфильмов и аниме по названию, актёру или режиссёру.
          </Dialog.Description>
          <form
            className='hive-search-input-row'
            onSubmit={event => {
              event.preventDefault()
              if (loading) return
              if (items[0]) openSelected(items[0])
              else if (query.trim()) goToCatalog()
            }}
          >
            <Search size={17} aria-hidden='true' />
            <input
              ref={inputRef}
              type='search'
              value={query}
              maxLength={120}
              aria-label='Название, актёр или режиссёр'
              placeholder='Название, актёр или режиссёр…'
              onChange={event => setQuery(event.target.value)}
            />
            {query && (
              <button
                type='button'
                className='hive-search-clear'
                aria-label='Очистить запрос'
                onClick={() => {
                  setQuery('')
                  inputRef.current?.focus()
                }}
              >
                <X size={15} aria-hidden='true' />
              </button>
            )}
          </form>
          <div className='hive-search-kinds' role='group' aria-label='Тип тайтла'>
            {kindTabs.map(([id, label]) => (
              <button
                key={id}
                type='button'
                aria-pressed={kind === id}
                onClick={() => setKind(id)}
              >
                {label}
              </button>
            ))}
          </div>
          <div className='hive-search-body'>
            {error ? (
              <p className='hive-search-status' role='alert'>
                Поиск сейчас недоступен. Попробуйте ещё раз.
              </p>
            ) : loading && !items.length ? (
              <p className='hive-search-status' role='status'>
                Ищем в каталоге…
              </p>
            ) : !items.length ? (
              <p className='hive-search-status' role='status'>
                По запросу «{query.trim()}» ничего не нашлось.
              </p>
            ) : (
              <ul className='hive-search-list' aria-label={query.trim() ? 'Результаты поиска' : 'Популярное сейчас'}>
                {items.map(item => {
                  const film = new Film(item)
                  const poster = posterUrl(film)
                  const subtitle = [
                    film.year || '',
                    kindNames[film.kind],
                    ...(film.genres ?? []).slice(0, 2).map(genre => genreNames[genre] ?? genre),
                  ].filter(Boolean).join(' · ')
                  return (
                    <li key={item.id}>
                      <button
                        type='button'
                        className='hive-search-item'
                        onClick={() => openSelected(item)}
                      >
                        <SearchPoster src={poster} />
                        <span className='hive-search-meta'>
                          <strong>{film.title}</strong>
                          <span>{subtitle}</span>
                        </span>
                        {Number.isFinite(film.rating) && (
                          <span className='hive-search-rating'>
                            <Star size={12} fill='currentColor' aria-hidden='true' />
                            {(film.rating / 10).toLocaleString('ru', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}
                          </span>
                        )}
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
          <div className='hive-search-footer'>
            <span>
              {query.trim()
                ? total !== undefined ? `Найдено: ${total.toLocaleString('ru')}` : 'Поиск по каталогу'
                : 'Популярное из каталога'}
            </span>
            <button type='button' className='hive-search-catalog-btn' onClick={goToCatalog}>
              {kind === 'all' && items[0] ? `Каталог: ${kindNames[new Film(items[0]).kind]}` : 'Открыть в каталоге'} <ArrowUpRight size={14} aria-hidden='true' />
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

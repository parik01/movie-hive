import * as Dialog from '@radix-ui/react-dialog'
import { useEffect, useMemo, useState } from 'react'
import { Clock, RefreshCw, Star, X } from 'lucide-react'
import { moods } from '../../../choice-games'
import { useLibrary } from '@/store/library'
import { useWorkspace } from '@/store/workspace'
import { posterUrl, snapshotFilm } from '@/utils/film-presentation'
import { Film } from '@/vf/utils/films'
import type { CatalogSummary } from '../views/film/view/local-catalog'
import './tonight-picker.css'

type Suggestion = CatalogSummary & { runtime?: number | string; overview?: string }
const kinds = [['movie', 'Фильм'], ['tv', 'Сериал'], ['cartoon', 'Мультфильм'], ['anime', 'Аниме']] as const
const times = [[0, 'Сколько угодно'], [45, 'До 45 минут'], [95, 'До полутора часов'], [130, 'До двух часов']] as const
const newSeed = () => crypto.getRandomValues(new Uint32Array(1))[0]

function Choice<T extends string | number>({ label, options, value, onChange }: {
  label: string; options: readonly (readonly [T, string])[]; value: T; onChange: (value: T) => void
}) {
  return <fieldset className='tonight-choice'><legend>{label}</legend><div>
    {options.map(([id, text]) => <button type='button' key={id} aria-pressed={value === id} onClick={() => onChange(id)}>{text}</button>)}
  </div></fieldset>
}

export function TonightPicker({ onClose }: { onClose: () => void }) {
  const films = useLibrary(state => state.films)
  const [kind, setKind] = useState<string>('movie')
  const [minutes, setMinutes] = useState<number>(0)
  const [mood, setMood] = useState<string>('')
  const [source, setSource] = useState<string>('catalog')
  const [seed, setSeed] = useState(newSeed)
  const [retry, setRetry] = useState(0)
  const [result, setResult] = useState<{ key: string; items: Suggestion[] | null }>()
  const planned = useMemo(() => Object.entries(films).filter(([, entry]) => entry.watchlist && !entry.watched).map(([id]) => Number(id)), [films])
  const key = JSON.stringify([kind, minutes, mood, source, seed, retry])
  const items = result?.key === key ? result.items : undefined

  useEffect(() => {
    const request = new AbortController()
    const entries = useLibrary.getState().films
    const mine = source === 'mine'
    fetch('/api/catalog/tonight', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.any([request.signal, AbortSignal.timeout(12_000)]),
      body: JSON.stringify({ kind, minutes, mood, seed, excluded: Object.keys(entries).filter(id => entries[id].watched).map(Number),
        ...(mine && { only: Object.keys(entries).filter(id => entries[id].watchlist && !entries[id].watched).map(Number) }) }),
    }).then(async response => {
      const data: unknown = await response.json()
      if (!response.ok || !Array.isArray(data)) throw new Error('Suggestions unavailable')
      if (!request.signal.aborted) setResult({ key, items: data as Suggestion[] })
    }).catch(() => { if (!request.signal.aborted) setResult({ key, items: null }) })
    return () => request.abort()
  }, [key, kind, minutes, mood, source, seed])

  const open = (item: Suggestion) => { onClose(); useWorkspace.getState().openFilm(new Film(item)) }
  const plan = (item: Suggestion) => useLibrary.getState().updateFilm(item.id, { watchlist: !films[item.id]?.watchlist, details: films[item.id]?.details ?? snapshotFilm(new Film(item)) })

  return <Dialog.Root open onOpenChange={value => { if (!value) onClose() }}>
    <Dialog.Portal>
      <Dialog.Overlay className='workspace-settings-overlay' />
      <Dialog.Content className='tonight-panel' aria-describedby={undefined}>
        <header><Dialog.Title>Что посмотреть сегодня</Dialog.Title><Dialog.Close type='button' aria-label='Закрыть'><X size={20} aria-hidden='true' /></Dialog.Close></header>
        <div className='tonight-body'>
          <div className='tonight-options'>
            {planned.length > 0 && <Choice label='Где искать' options={[['catalog', 'Во всём каталоге'], ['mine', `В моих планах (${planned.length})`]]} value={source} onChange={setSource} />}
            {source === 'catalog' && <Choice label='Что хочется' options={kinds} value={kind} onChange={setKind} />}
            <Choice label={source === 'catalog' && (kind === 'tv' || kind === 'anime') ? 'Длина серии' : 'Сколько есть времени'} options={times} value={minutes} onChange={setMinutes} />
            <Choice label='Настроение' options={[['', 'Любое'], ...moods]} value={mood} onChange={setMood} />
          </div>
          <div className='tonight-results' aria-live='polite' aria-busy={items === undefined}>
            {items === undefined ? [0, 1, 2].map(index => <div key={index} className='tonight-card tonight-card-loading' aria-hidden='true' />)
              : items === null ? <p>Не удалось подобрать. <button type='button' onClick={() => setRetry(value => value + 1)}>Попробовать ещё раз</button></p>
              : !items.length ? <p>С такими условиями ничего нет. Дайте больше времени или выберите другое настроение.</p>
              : items.map(item => {
                const film = new Film(item)
                const poster = posterUrl(film)
                return <article key={item.id} className='tonight-card'>
                  <button type='button' className='tonight-card-open' onClick={() => open(item)}>
                    <span className='tonight-card-art'>{poster && <img src={poster} alt='' width={200} height={300} />}</span>
                    <span className='tonight-card-text'><strong>{item.title}</strong>
                    <span className='tonight-card-meta'>{film.year || '—'}{Number(item.runtime) > 0 && <><Clock size={12} aria-hidden='true' />{item.runtime} мин</>}
                      {Number.isFinite(film.rating) && film.rating > 0 && <><Star size={12} fill='currentColor' aria-hidden='true' />{(film.rating / 10).toLocaleString('ru', { maximumFractionDigits: 1 })}</>}</span></span>
                  </button>
                  {item.overview && <p>{item.overview}</p>}
                  <button type='button' className='tonight-card-plan' aria-pressed={!!films[item.id]?.watchlist} onClick={() => plan(item)}>{films[item.id]?.watchlist ? 'В планах' : 'Хочу посмотреть'}</button>
                </article>
              })}
          </div>
          <button type='button' className='workspace-primary tonight-again' disabled={!items?.length} onClick={() => setSeed(newSeed())}><RefreshCw size={15} aria-hidden='true' />Показать другие</button>
        </div>
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>
}

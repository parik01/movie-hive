import { useEffect, useMemo, useState } from 'react'
import { useLibrary } from '@/store/library'
import { useWorkspace } from '@/store/workspace'
import { Film } from '@/vf/utils/films'
import { genreNames, posterUrl } from '@/utils/film-presentation'
import { loadCatalogPage, type CatalogSummary } from '../views/film/view/local-catalog'
import { buildTaste, rankTasteCandidates } from './taste-recommendations'

export function PersonalRecommendations() {
  const films = useLibrary(state => state.films)
  const openFilm = useWorkspace(state => state.openFilm)
  const taste = useMemo(() => buildTaste(films), [films])
  const key = JSON.stringify(taste)
  const [result, setResult] = useState<{ key: string; items: CatalogSummary[] }>()
  const [failed, setFailed] = useState('')
  const [retry, setRetry] = useState(0)
  useEffect(() => {
    const preference = JSON.parse(key) as ReturnType<typeof buildTaste>
    if (!preference.genres.length) return
    const controller = new AbortController()
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(12_000)])
    setFailed('')
    Promise.allSettled(preference.genres.map(([genre]) => loadCatalogPage({
      query: '', kind: preference.kind, genre, actor: '', director: '', pageNumber: 1, sort: 'popular',
    }, signal))).then(pages => {
      if (controller.signal.aborted) return
      const successful = pages.flatMap(page => page.status === 'fulfilled' ? [page.value] : [])
      if (!successful.length) setFailed(key)
      else setResult({ key, items: successful.flatMap(page => page.items) })
    })
    return () => controller.abort()
  }, [key, retry])
  const items = useMemo(() => result?.key === key ? rankTasteCandidates(result.items, films, taste) : [], [result, key, films, taste])
  return <section className='profile-taste' aria-labelledby='taste-recommendations-title'>
    <h2 id='taste-recommendations-title'>Для вас</h2>
    {!taste.genres.length ? <p>Добавьте любимые фильмы или поставьте несколько высоких оценок — здесь появятся персональные рекомендации.</p>
      : <>
        <p>На основе ваших любимых жанров: {taste.genres.map(([genre]) => genreNames[genre] || genre).join(', ')}. Уже сохранённые и оценённые произведения исключены.</p>
        {failed === key ? <p role='status'>Не удалось подобрать фильмы. <button type='button' className='friends-button' onClick={() => setRetry(value => value + 1)}>Повторить</button></p>
          : result?.key !== key ? <p role='status'>Подбираем фильмы…</p>
          : !items.length ? <p>В этой подборке пока нет новых произведений.</p>
          : <div className='workspace-film-grid'>{items.map(item => {
            const film = new Film(item)
            return <article className='workspace-film-tile' key={item.id}><button type='button' onClick={() => openFilm(film)}>
              <div className='workspace-tile-poster'><img src={posterUrl(film)} alt='' loading='lazy' decoding='async' width={300} height={450} /></div>
              <h3>{film.title}</h3><p>{film.year || '—'}</p>
            </button></article>
          })}</div>}
      </>}
  </section>
}

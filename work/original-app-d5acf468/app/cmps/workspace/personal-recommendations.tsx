import { useEffect, useMemo, useState } from 'react'
import { useLibrary } from '@/store/library'
import { useWorkspace } from '@/store/workspace'
import { Film } from '@/vf/utils/films'
import { genreNames, posterUrl } from '@/utils/film-presentation'
import { loadCatalogPage, type CatalogSummary } from '../views/film/view/local-catalog'
import { buildTaste, rankTasteCandidates, tasteReason } from './taste-recommendations'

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
    const base={query:'',kind:preference.kind,genre:'',actor:'',director:'',pageNumber:1,sort:'rating'}
    const queries=[...preference.genres.map(([genre])=>({...base,genre})),...preference.directors.slice(0,1).map(([director])=>({...base,director})),...preference.actors.slice(0,1).map(([actor])=>({...base,actor})),...preference.kinds.slice(1,2).map(([kind])=>({...base,kind,genre:preference.genres[0]?.[0]??''}))]
    Promise.allSettled(queries.map(query=>loadCatalogPage(query,signal))).then(pages => {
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
        <p>С учётом оценок, любимых актёров и режиссёров. Предпочитаемые жанры: {taste.genres.map(([genre]) => genreNames[genre] || genre).join(', ')}. Уже сохранённые и оценённые произведения исключены.</p>
        {failed === key ? <p role='status'>Не удалось подобрать фильмы. <button type='button' className='friends-button' onClick={() => setRetry(value => value + 1)}>Повторить</button></p>
          : result?.key !== key ? <p role='status'>Подбираем фильмы…</p>
          : !items.length ? <p>В этой подборке пока нет новых произведений.</p>
          : <div className='workspace-film-grid'>{items.map(item => {
            const film = new Film(item)
            return <article className='workspace-film-tile' key={item.id}><button type='button' onClick={() => openFilm(film)}>
              <div className='workspace-tile-poster'><img src={posterUrl(film)} alt='' loading='lazy' decoding='async' width={300} height={450} /></div>
              <h3>{film.title}</h3><p>{film.year || '—'}</p>{(()=>{const reason=tasteReason(item,taste);return reason?<p className='hive-recommendation-reason'>{reason.type==='genre'?'Любимый жанр: '+(genreNames[reason.value]||reason.value):reason.type==='actor'?'Актёр: '+reason.value:'Режиссёр: '+reason.value}</p>:null})()}
            </button></article>
          })}</div>}
      </>}
  </section>
}

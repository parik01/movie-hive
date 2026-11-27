import { useEffect, useMemo, useState } from 'react'
import { accountClient } from '@/store/account'
import { loadFriends } from './friends'
import { Film } from '@/vf/utils/films'
import { useLibrary } from '@/store/library'
import { useWorkspace } from '@/store/workspace'
import { posterUrl } from '@/utils/film-presentation'
import { loadCatalogPage, loadCatalogSeries, lookupCatalog, type CatalogSummary } from '../views/film/view/local-catalog'
import { loadFranchiseRegistry } from '../views/film/view/franchise-order'
export type HiveMode = 'original' | 'favorites' | 'unwatched' | 'horror' | 'decade' | 'franchise' | 'friends'
export function HiveDiscovery({ mode, decade }: { mode: Exclude<HiveMode, 'original'>; decade: string }) {
  const entries = useLibrary(state => state.films)
  const owner = useLibrary(state => state.ownerId)
  const favorites = useMemo(() => Object.entries(entries).filter(([,entry]) => entry.favorite).map(([id]) => Number(id)), [entries])
  const watched = useMemo(() => Object.entries(entries).filter(([,entry]) => entry.watched).map(([id]) => Number(id)), [entries])
  const favoritesKey = favorites.join(','), watchedKey = watched.join(',')
  const [page, setPage] = useState(1)
  const [retry, setRetry] = useState(0)
  const [items, setItems] = useState<CatalogSummary[]>([])
  const [status, setStatus] = useState('loading')
  const [total, setTotal] = useState(0)
  const [groupTitle, setGroupTitle] = useState('')
  useEffect(() => {
    const controller = new AbortController()
    const signal = controller.signal
    setStatus('loading'); setGroupTitle('')
    async function load() {
      if (mode === 'friends') {
        if (!owner || !accountClient) return {items:[],total:0}
        const state = await loadFriends(undefined,signal)
        const profiles = await Promise.all(state.friends.slice(0,30).map(async friend => {
          const { data, error } = await accountClient!.rpc('read_movie_hive_friend_profile',{friend_code:friend.code}).abortSignal(signal)
          return error || !data ? [] : ((data as {favorites?:number[]}).favorites ?? [])
        }))
        const ids = [...new Set(profiles.flat())]
        return {items:ids.length ? await lookupCatalog(ids.slice((page-1)*48,page*48).join(','),signal) : [],total:ids.length}
      }
      if (mode === 'favorites') {
        const ids = favoritesKey.split(',').filter(Boolean).map(Number)
        const result = ids.length ? await lookupCatalog(ids.slice((page-1)*48,page*48).join(','),signal) : []
        return {items:result,total:ids.length}
      }
      if (mode === 'franchise') {
        const groups = await loadFranchiseRegistry()
        const choice = groups[Math.floor(Math.random()*groups.length)]
        if (!choice) return {items:[],total:0}
        const resolved = await loadCatalogSeries([choice.ids[0]],signal)
        const group = resolved.find(item => item.members.some(member => choice.ids.includes(member.id)) && !item.key.startsWith('universe:'))
        const result = group?.members ?? await lookupCatalog(choice.ids.slice(0,48).join(','),signal)
        if (!signal.aborted) setGroupTitle(choice.title || group?.title || result[0]?.title || 'Киносерия')
        return {items:result,total:result.length}
      }
      return loadCatalogPage({ query:'',kind:'movie',genre:mode === 'horror' ? 'Horror' : '',actor:'',director:'',pageNumber:page,sort:'shuffle',seed:'20261127',decade:mode === 'decade' ? decade : undefined },signal,mode === 'unwatched' ? watchedKey.split(',').filter(Boolean).map(Number) : [])
    }
    load().then(result => { if (!signal.aborted) { setItems(result.items); setTotal(result.total); setStatus('ready') } }).catch(() => { if (!signal.aborted) setStatus('error') })
    return () => controller.abort()
  }, [mode, decade, page, favoritesKey, watchedKey, owner, retry])
  return <section className='hive-discovery' aria-label='Тематический Улей' data-voroforce-input-ignore>
    {groupTitle && <h2>{groupTitle}</h2>}
    {status === 'loading' && <p role='status'>Собираем соты…</p>}
    {status === 'error' && <p role='status'>Не удалось загрузить подборку. <button onClick={() => setRetry(p=>p+1)}>Повторить</button></p>}
    {status === 'ready' && !items.length && <p>{mode === 'friends' && !owner ? 'Войдите в аккаунт, чтобы увидеть разрешённые любимые фильмы друзей.' : 'В этой подборке пока нет фильмов.'}</p>}
    <div className='hive-discovery-cells'>{items.map(item => {
      const film = new Film(item), image = posterUrl(film)
      return <button type='button' key={item.id} data-watched={entries[item.id]?.watched || undefined} title={film.title} aria-label={'Открыть: '+film.title} onClick={() => useWorkspace.getState().openFilm(film)}>
        {image && <img src={image} alt='' loading='lazy' decoding='async'/>}<span>{film.title}</span>
      </button>
    })}</div>
    {mode === 'franchise' ? <button type='button' className='workspace-primary' onClick={() => setPage(p=>p+1)}>Другая франшиза</button> : total > 48 && <div className='profile-franchise-filters'><button type='button' disabled={page<=1} onClick={() => setPage(p=>p-1)}>Назад</button><span>{page} / {Math.ceil(total/48)}</span><button type='button' disabled={page*48>=total} onClick={() => setPage(p=>p+1)}>Далее</button></div>}
  </section>
}

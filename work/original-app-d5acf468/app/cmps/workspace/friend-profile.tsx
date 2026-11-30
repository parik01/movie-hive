import * as Dialog from '@radix-ui/react-dialog'
import { X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { accountClient } from '@/store/account'
import { useLibrary } from '@/store/library'
import { useWorkspace } from '@/store/workspace'
import { Film } from '@/vf/utils/films'
import { posterUrl } from '@/utils/film-presentation'
import { CATALOG_PAGE_SIZE, lookupCatalog, type CatalogSummary } from '../views/film/view/local-catalog'

type FriendProfile = {
  name: string
  avatarPath?: string
  favorites?: number[]
  watchlist?: number[]
  stats?: { watched: number; tickets: number }
}

export function FriendProfileLink({ code, name }: { code: string; name: string }) {
  return <Dialog.Root>
    <Dialog.Trigger type='button' className='friend-profile-link'>{name}</Dialog.Trigger>
    <Dialog.Portal>
      <Dialog.Overlay className='workspace-settings-overlay' />
      <Dialog.Content className='workspace-settings-panel friend-profile-panel hive-settings-panel' aria-describedby={undefined}>
        <Dialog.Title>Профиль друга</Dialog.Title>
        <Dialog.Close type='button' className='workspace-settings-close' aria-label='Закрыть профиль друга'><X size={20} /></Dialog.Close>
        <FriendProfileView code={code} fallbackName={name} />
        <FriendCollections code={code} />
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>
}

function FriendProfileView({ code,fallbackName }: { code: string;fallbackName:string }) {
  const [profile, setProfile] = useState<FriendProfile | null>()
  const [avatar, setAvatar] = useState('')
  const myFilms = useLibrary(state => state.films)

  useEffect(() => {
    const client = accountClient
    if (!client) { setProfile(null); return }
    const request = new AbortController()
    let avatarUrl: string | undefined
    async function load() {
      const { data, error } = await client!.rpc('read_movie_hive_friend_profile', { friend_code: code })
        .abortSignal(request.signal)
      if (request.signal.aborted) return
      if (error || !data) { setProfile(null); return }
      const profile = data as FriendProfile
      setProfile(profile)
      if (!profile.avatarPath) return
      const image = await client!.storage.from('avatars').download(profile.avatarPath)
      if (image.data && !request.signal.aborted) {
        avatarUrl = URL.createObjectURL(image.data)
        setAvatar(avatarUrl)
      }
    }
    void load().catch(() => {
      if (!request.signal.aborted) setProfile(current => current ?? null)
    })
    return () => {
      request.abort()
      if (avatarUrl) URL.revokeObjectURL(avatarUrl)
    }
  }, [code])

  if (profile === undefined) return <p role='status'>Загружаем профиль…</p>
  if (!profile) return <div className='friend-profile-identity'><strong>{fallbackName}</strong></div>
  return <>
    <div className='friend-profile-identity'>
      <div className='workspace-profile-avatar' aria-hidden='true'>
        {avatar ? <img src={avatar} alt='' onError={() => setAvatar('')} /> : profile.name[0]?.toUpperCase()}
      </div>
      <strong>{profile.name}</strong>
    </div>
    {profile.stats && <section className='friend-profile-section'>
      <h3>Статистика</h3>
      <p>Просмотрено {profile.stats.watched} · Билетов {profile.stats.tickets}</p>
    </section>}
    {profile.favorites && (() => {
      const shared = profile.favorites.filter(id => myFilms[id]?.favorite)
      const suggested = profile.favorites.filter(id => !myFilms[id]?.watched && !myFilms[id]?.rating && !myFilms[id]?.favorite && !myFilms[id]?.watchlist)
      return <>
        <p>Общие любимые: {shared.length} · Новых рекомендаций: {suggested.length}</p>
        {shared.length > 0 && <FriendFilmList title='Наши общие любимые' ids={shared} />}
        {suggested.length > 0 && <FriendFilmList title='Рекомендации от друга' ids={suggested} />}
        <FriendFilmList title='Любимое' ids={profile.favorites} />
      </>
    })()}
    {profile.watchlist && <FriendFilmList title='Хочу посмотреть' ids={profile.watchlist} />}
  </>
}

function FriendFilmList({ title, ids }: { title: string; ids: number[] }) {
  const [page, setPage] = useState(1)
  const openFilm = useWorkspace(state => state.openFilm)
  const lastPage = Math.ceil(ids.length / CATALOG_PAGE_SIZE)
  const pageIds = ids.slice((page - 1) * CATALOG_PAGE_SIZE, page * CATALOG_PAGE_SIZE).join(',')
  const [result, setResult] = useState<{ key: string; films: CatalogSummary[] | null }>()
  const films = result?.key === pageIds ? result.films : undefined

  useEffect(() => {
    if (!pageIds) return
    const request = new AbortController()
    void lookupCatalog(pageIds, request.signal).then(films => {
      if (!request.signal.aborted) setResult({ key: pageIds, films })
    }).catch(() => {
      if (!request.signal.aborted) setResult({ key: pageIds, films: null })
    })
    return () => request.abort()
  }, [pageIds])

  return <section className='friend-profile-section'>
    <h3>{title}</h3>
    {!pageIds ? <p>Список пока пуст.</p> : films === undefined ? <p role='status'>Загружаем список…</p> : !films
      ? <p role='status'>Не удалось загрузить список.</p> : !films.length ? <p>Фильмы пока недоступны в Каталоге.</p> :
      <ul className='friend-profile-films'>{films.map(item => {
        const film = new Film(item)
        const poster = posterUrl(film)
        return <li key={item.id}><Dialog.Close asChild>
          <button type='button' onClick={() => openFilm(film)}>
            <FeedArt src={poster} /><span>{item.title}</span>
          </button>
        </Dialog.Close></li>
      })}</ul>}
    {lastPage > 1 && <nav className='friend-profile-pages' aria-label={`Страницы раздела «${title}»`}>
      <button type='button' className='friends-button' disabled={page === 1} onClick={() => setPage(page - 1)}>Назад</button>
      <span>{page} из {lastPage}</span>
      <button type='button' className='friends-button' disabled={page === lastPage} onClick={() => setPage(page + 1)}>Далее</button>
    </nav>}
  </section>
}

function FeedArt({ src }: { src?: string }) {
  const [broken, setBroken] = useState(false)
  return <span className='friend-profile-film-art' aria-hidden='true'>
    {src && !broken && <img src={src} loading='lazy' alt='' onError={() => setBroken(true)} />}
  </span>
}

function FriendCollections({code}:{code:string}){
  const [collections,setCollections]=useState<{id:string;name:string;description?:string;films:number[]}[]>()
  const [failed,setFailed]=useState(false)
  useEffect(()=>{
    const request=new AbortController()
    if(!accountClient)return
    const load=()=>void Promise.resolve(accountClient!.rpc('read_movie_hive_friend_collections',{friend_code:code}).abortSignal(request.signal)).then(({data,error})=>{
      if(request.signal.aborted)return
      if(error){setCollections([]);setFailed(true);return}
      setFailed(false);setCollections(Array.isArray(data)?data:[])
    }).catch(()=>{if(!request.signal.aborted){setCollections([]);setFailed(true)}})
    load()
    window.addEventListener('focus',load)
    return ()=>{request.abort();window.removeEventListener('focus',load)}
  },[code])
  if(failed)return <p role='status'>Коллекции пока недоступны.</p>
  if(!collections?.length)return null
  return <section className='friend-profile-section'><h3>Коллекции друга</h3>{collections.map(c=><details key={c.id} className='friend-collection'><summary>{c.name} · {c.films.length}</summary>{c.description&&<p>{c.description}</p>}<FriendFilmList title={c.name} ids={c.films.filter(Number.isSafeInteger)}/></details>)}</section>
}

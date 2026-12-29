import { useEffect, useState } from 'react'
import { Film as FilmIcon, Plus, Settings, X } from 'lucide-react'
import { accountClient } from '@/store/account'
import { useWorkspace } from '@/store/workspace'
import { Film } from '@/vf/utils/films'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/cmps/ui/select'
import { CATALOG_PAGE_SIZE, loadCatalogPage, lookupCatalog, type CatalogSummary } from '../views/film/view/local-catalog'
import { loadFriends } from './friends'
import { posterUrl, kindNames } from '@/utils/film-presentation'

interface SharedCollection {
  id: string
  title: string
  owner_id: string
  shared_collection_members: { account_id: string; accepted: boolean; label: string }[]
  shared_collection_films: { film_id: number }[]
}

export function SharedCollections({ userId, showDetail, onOpen, shelfOnly=false,initialId='' }: { userId: string; showDetail: boolean; onOpen: (id:string)=>void; shelfOnly?:boolean;initialId?:string }) {
  const [rows, setRows] = useState<SharedCollection[]>()
  const [activeId, setActiveId] = useState(initialId)
  useEffect(()=>{if(initialId)setActiveId(initialId)},[initialId])
  const [name, setName] = useState('')
  const [creating, setCreating] = useState(false)
  const [adding, setAdding] = useState(false)
  const [inviting, setInviting] = useState(false)
  const [rename, setRename] = useState<{ id: string; title: string }>()
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<CatalogSummary[]>([])
  const [titles, setTitles] = useState<Record<number, CatalogSummary>>({})
  const [friends, setFriends] = useState<{ name: string; code: string }[]>([])
  const [friend, setFriend] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const openFilm = useWorkspace(state => state.openFilm)
  const active = rows?.find(row => row.id === activeId)
  const owned = active?.owner_id === userId
  const editable = !!active && (owned || active.shared_collection_members.some(member => member.account_id === userId && member.accepted))
  const filmKey = [...new Set([...(active&&editable?active.shared_collection_films.map(item=>item.film_id):[]),...(rows??[]).flatMap(row=>row.shared_collection_films.slice(0,1).map(item=>item.film_id))])].join(',')

  async function refresh() {
    const { data, error: failure } = await accountClient!.from('shared_collections')
      .select('id,title,owner_id,shared_collection_members(account_id,accepted,label),shared_collection_films(film_id)').order('title')
    if (failure) throw failure
    setRows(data as SharedCollection[])
  }

  useEffect(() => {
    if (!accountClient) return
    void refresh().catch(() => setError('Общие коллекции пока недоступны.'))
    const request = new AbortController()
    const reloadFilms = () => { void refresh().catch(() => setError('Не удалось обновить общие коллекции.')) }
    window.addEventListener('movie-hive-shared-collection-changed', reloadFilms)
    if(!shelfOnly) void loadFriends(undefined, request.signal).then(data => setFriends(data.friends)).catch(() => {})
    return () => {
      request.abort()
      window.removeEventListener('movie-hive-shared-collection-changed', reloadFilms)
    }
  }, [])

  useEffect(() => {
    setResults([])
    if (!showDetail || !adding || !editable || query.trim().length < 2) return
    const request = new AbortController()
    const timer = window.setTimeout(() => {
      void loadCatalogPage({ query, kind: 'all', genre: '', actor: '', director: '', pageNumber: 1 }, request.signal)
        .then(data => { if (!request.signal.aborted) setResults(data.items.slice(0, 8)) })
        .catch(() => { if (!request.signal.aborted) setError('Поиск по каталогу недоступен.') })
    }, 180)
    return () => { request.abort(); window.clearTimeout(timer) }
  }, [showDetail, adding, editable, query])

  useEffect(() => {
    setTitles({})
    if (!filmKey) return
    const request = new AbortController()
    const ids = filmKey.split(',')
    const batches = []
    for (let start = 0; start < ids.length; start += CATALOG_PAGE_SIZE) {
      batches.push(lookupCatalog(ids.slice(start, start + CATALOG_PAGE_SIZE).join(','), request.signal))
    }
    void Promise.all(batches).then(data => {
      if (!request.signal.aborted) setTitles(Object.fromEntries(data.flat().map(item => [item.id, item])))
    }).catch(() => { if (!request.signal.aborted) setError('Не удалось загрузить названия фильмов.') })
    return () => request.abort()
  }, [filmKey])

  async function change(action: () => PromiseLike<{ error: unknown }>, success?: string) {
    if (busy) return
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const result = await action()
      if (result.error) throw result.error
      await refresh()
      setNotice(success ?? '')
    } catch { setError('Не удалось сохранить изменения. Обновите список и попробуйте снова.') }
    finally { setBusy(false) }
  }

  if (!accountClient) return null
  const db = accountClient
  return <section className={'shared-library profile-shared-collections'+(shelfOnly?' profile-shared-diary-shelf':'')} aria-label='Общие коллекции'>
    <div className='profile-collection-shelf profile-shared-shelf'>
    <h3>{shelfOnly?'Общие':'Общие коллекции'}</h3>
    {error && <p role='alert'>{error}</p>}
    {notice && <p role='status'>{notice}</p>}
    {creating && <form onSubmit={event => {
      event.preventDefault()
      const title = name.trim()
      if (!title) return
      void change(async () => {
        const result = await db.from('shared_collections').insert({ title }).select('id').single()
        if (result.data) { setActiveId(result.data.id); setName(''); setCreating(false); onOpen(result.data.id) }
        return result
      })
    }}>
      <input aria-label='Название общей коллекции' placeholder='Название общей коллекции' value={name} maxLength={60} onChange={event => setName(event.target.value)} />
      <button type='submit' disabled={busy || !name.trim()}>Создать</button>
    </form>}
    <ul className='workspace-vhs-shelf'>{rows?.map(row => {
      const pending = row.owner_id !== userId && row.shared_collection_members.some(member => member.account_id === userId && !member.accepted)
      const participants = 1 + row.shared_collection_members.filter(member => member.account_id !== row.owner_id && member.accepted).length
      const label = pending ? 'Приглашение' : `Участников: ${participants}`
      return <li key={row.id}><button type='button' className='workspace-vhs' aria-pressed={showDetail && activeId === row.id}
        aria-label={`${row.title}. ${label}`} title={`${row.title}. ${label}`}
        onClick={() => { onOpen(row.id); setActiveId(row.id); setQuery(''); setFriend(''); setRename(undefined); setAdding(false); setInviting(false) }}>
        {(()=>{const item=titles[row.shared_collection_films[0]?.film_id];const image=item&&posterUrl(new Film(item));return image?<img src={image} alt='' loading='lazy'/>:null})()}
        <span className='workspace-vhs-format' aria-hidden='true'>VHS</span>
        <strong>{row.title}</strong>
        <span className='workspace-vhs-index' aria-hidden='true'>{pending ? '✉' : participants}</span>
      </button></li>
    })}
      {!shelfOnly&&<li><button className='workspace-vhs workspace-vhs-new' type='button' aria-label='Новая общая коллекция' aria-expanded={creating}
        onClick={() => setCreating(value => !value)}><Plus aria-hidden='true' />Новая</button></li>}
    </ul>
    {shelfOnly&&rows?.length===0&&<p>Пока нет общих коллекций.</p>}
    </div>
    {showDetail && active && <div className='shared-library-detail profile-collection-cover'>
      <div className='shared-library-actions profile-collection-cover-heading'>
        <h3>{active.title}</h3>
        {editable && <>
          <div className='profile-collection-members' aria-label='Участники'>
            <span title={owned ? 'Вы · владелец' : 'Владелец'}>{owned ? 'Вы' : 'В'}</span>
            {active.shared_collection_members.filter(member => member.accepted && member.account_id !== active.owner_id)
              .map(member => <span key={member.account_id} title={member.label}>
                {member.label.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase()}</span>)}
          </div>
          {owned && <button type='button' aria-expanded={inviting} onClick={() => setInviting(value => !value)}>
            + Позвать</button>}
          <details className='profile-collection-actions'>
          <summary aria-label='Настройки коллекции' title='Настройки коллекции'><Settings size={18} aria-hidden='true'/></summary>
          {owned && rename?.id !== active.id && <button type='button' disabled={busy}
            onClick={() => setRename({ id: active.id, title: active.title })}>Переименовать</button>}
          <button type='button' disabled={busy} onClick={() => {
            if (owned && !window.confirm('Удалить общую коллекцию для всех участников?')) return
            void change(async () => {
              const result = await (owned
                ? db.from('shared_collections').delete().eq('id', active.id).select('id').single()
                : db.from('shared_collection_members').delete().eq('collection_id', active.id)
                  .eq('account_id', userId).select('collection_id').single())
              if (!result.error) { setActiveId(''); setRename(undefined) }
              return result
            }, owned ? 'Коллекция удалена.' : 'Вы покинули коллекцию.')
          }}>{owned ? 'Удалить коллекцию' : 'Покинуть коллекцию'}</button>
          </details>
        </>}
      </div>
      {owned && rename?.id === active.id && <form onSubmit={event => {
        event.preventDefault()
        const title = rename.title.trim()
        if (!title || title === active.title) return
        void change(async () => {
          const result = await db.from('shared_collections').update({ title })
            .eq('id', active.id).select('id').single()
          if (!result.error) setRename(undefined)
          return result
        }, 'Название сохранено.')
      }}>
        <input aria-label='Новое название коллекции' value={rename.title} maxLength={60} disabled={busy}
          onChange={event => setRename({ id: active.id, title: event.target.value })} />
        <button type='submit' disabled={busy || !rename.title.trim() || rename.title.trim() === active.title}>Сохранить</button>
        <button type='button' disabled={busy} onClick={() => setRename(undefined)}>Отмена</button>
      </form>}
      {!editable ? <div>
        <button type='button' disabled={busy} onClick={() => void change(() => db.from('shared_collection_members')
          .update({ accepted: true }).eq('collection_id', active.id).eq('account_id', userId))}>Принять</button>
        <button type='button' disabled={busy} onClick={() => void change(() => db.from('shared_collection_members')
          .delete().eq('collection_id', active.id).eq('account_id', userId))}>Отклонить</button>
      </div> : <>
        {owned && inviting && <>
          <form onSubmit={event => {
            event.preventDefault()
            if (!friend) return
            void change(async () => {
              await loadFriends({ action: 'collection-invite', collectionId: active.id, code: friend })
              setFriend('')
              return { error: null }
            }, 'Приглашение отправлено.')
          }}>
            <Select value={friend} onValueChange={setFriend}>
              <SelectTrigger aria-label='Кого пригласить'><SelectValue placeholder='Выбрать друга' /></SelectTrigger>
              <SelectContent className='workspace-genre-menu'>
                {friends.map(person => <SelectItem key={person.code} value={person.code}>{person.name}</SelectItem>)}
              </SelectContent>
            </Select>
            <button type='submit' disabled={busy || !friend}>Пригласить</button>
          </form>
          <ul>{active.shared_collection_members.map(member => <li key={member.account_id}>
            {member.label} {member.accepted ? '· Участник' : '· Ждём ответа'}
            <button type='button' disabled={busy} onClick={() => void change(() => db.from('shared_collection_members')
              .delete().eq('collection_id', active.id).eq('account_id', member.account_id))}>Убрать</button>
          </li>)}</ul>
        </>}
        {adding && <><input autoFocus type='search' aria-label='Найти фильм для общей коллекции' placeholder='Найти фильм' value={query} onChange={event => setQuery(event.target.value)} />
        {!!results.length && <ul>{results.map(item => <li key={item.id}>
          {item.title}
          <button type='button' disabled={busy || active.shared_collection_films.some(row => row.film_id === item.id)}
            onClick={() => void change(async () => {
              const result = await db.from('shared_collection_films').insert({ collection_id: active.id, film_id: item.id })
              if (!result.error) setQuery('')
              return result
            })}>Добавить</button>
        </li>)}</ul>}</>}
        <div className='workspace-film-grid profile-collection-grid'>
          <button type='button' className='profile-collection-add' aria-expanded={adding}
            onClick={() => setAdding(value => !value)}><Plus aria-hidden='true' />Добавить фильм</button>
          {active.shared_collection_films.map(({ film_id: id }) => {
            const item = titles[id]
            const title = item?.title ?? `Фильм №${id}`
            const film = item && new Film(item)
            const poster = film && posterUrl(film)
            return <article className='workspace-film-tile profile-shared-tile' data-collection-item='true' key={id}>
              <button className='profile-shared-poster' type='button' disabled={!film} onMouseDown={event=>{if(event.button===1)event.preventDefault()}} onAuxClick={event=>{if(event.button===1&&film){event.preventDefault();window.open('/film/'+id,'_blank','noopener,noreferrer')}}} onClick={() => { if (film) openFilm(film) }}>
                <div className='workspace-tile-poster'>{poster ? <img src={poster} loading='lazy' decoding='async' alt='' /> : <FilmIcon aria-hidden='true' />}</div>
                <h3>{title}</h3>{film&&<p className='workspace-tile-meta'>{film.year||'—'} · {kindNames[film.kind]}</p>}
              </button>
              <button type='button' className='profile-shared-remove' disabled={busy} aria-label={`Убрать из коллекции: ${title}`}
                onClick={() => void change(() => db.from('shared_collection_films')
                  .delete().eq('collection_id', active.id).eq('film_id', id).select('film_id').single(),
                'Фильм убран из коллекции.')}><X size={15} aria-hidden='true' /></button>
            </article>
          })}
        </div>
      </>}
    </div>}
  </section>
}

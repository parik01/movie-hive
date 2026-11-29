import * as Dialog from '@radix-ui/react-dialog'
import { X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { accountClient } from '@/store/account'
import { selectShowcaseTicket, useLibrary, type Collection } from '@/store/library'
import { ticketIds } from '@/store/achievement-tickets'
import { Film } from '@/vf/utils/films'
import { posterUrl } from '@/utils/film-presentation'
import { CATALOG_PAGE_SIZE, lookupCatalog, type CatalogSummary } from '../views/film/view/local-catalog'
import { TicketArt } from './first-session-ticket'
import './workspace.css'

const showcasePath = (token: string) => '/showcase/' + token
const avatarPattern = /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/
type ShowcaseRow = { token: string; show_stats: boolean; avatar_data: string | null }

async function publishedAvatar(userId: string) {
  const db = accountClient
  if (!db) return null
  const { data, error } = await db.from('profiles').select('avatar_path').eq('id', userId).single()
  if (error) throw error
  if (!data?.avatar_path) return null
  const image = await db.storage.from('avatars').download(data.avatar_path)
  if (image.error) throw image.error
  const source = await createImageBitmap(image.data)
  try {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 160
    const context = canvas.getContext('2d')
    if (!context) throw new Error('Canvas unavailable')
    const side = Math.min(source.width, source.height)
    context.fillStyle = '#17191e'
    context.fillRect(0, 0, 160, 160)
    context.drawImage(source, (source.width - side) / 2, (source.height - side) / 2, side, side, 0, 0, 160, 160)
    const avatar = canvas.toDataURL('image/jpeg', 0.8)
    if (avatar.length > 48_000 || !avatarPattern.test(avatar)) throw new Error('Avatar encoding unavailable')
    return avatar
  } finally { source.close() }
}

function LinkActions({ token, onRevoke, status, busy }: {
  token: string; onRevoke: () => void; status: (message: string) => void; busy: boolean
}) {
  return <>
    <a href={showcasePath(token)} target='_blank' rel='noreferrer'>Открыть</a>
    <button type='button' onClick={async () => {
      try {
        await navigator.clipboard.writeText(new URL(showcasePath(token), location.origin).href)
        status('Ссылка скопирована')
      } catch { status('Не удалось скопировать ссылку') }
    }}>Скопировать ссылку</button>
    <button type='button' disabled={busy} onClick={onRevoke}>Отозвать ссылку</button>
  </>
}

export function ShowcaseSettings({ userId, inline = false }: { userId: string; inline?: boolean }) {
  const [token, setToken] = useState<string | null>()
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)
  const [showAvatar, setShowAvatar] = useState(false)
  const [showStats, setShowStats] = useState(false)

  useEffect(() => {
    if (!accountClient) return
    const request = new AbortController()
    void accountClient.from('profile_showcases').select('token,show_stats,avatar_data').eq('owner_id', userId)
      .abortSignal(request.signal).maybeSingle<ShowcaseRow>().then(({ data, error }) => {
        if (request.signal.aborted) return
        if (error) { setStatus('Витрина пока недоступна'); return }
        setToken(data?.token ?? null)
        setShowStats(!!data?.show_stats)
        setShowAvatar(!!data?.avatar_data)
      })
    return () => request.abort()
  }, [userId])

  async function change(revoke = false) {
    const db = accountClient
    if (!db || busy || token === undefined) return
    setBusy(true)
    const table = db.from('profile_showcases')
    try {
      if (revoke && token) {
        const { error } = await table.delete().eq('owner_id', userId).eq('token', token)
        if (error) throw error
        setToken(null)
        setStatus('Ссылка отозвана')
        return
      }
      const library = useLibrary.getState()
      if (library.ownerId !== userId) throw new Error('Profile changed')
      const favorites = Object.entries(library.films).filter(([, item]) => item.favorite)
        .map(([id]) => Number(id)).filter(Number.isSafeInteger).slice(0, 5)
      const fields = { favorites, ticket: selectShowcaseTicket(library) ?? null, show_stats: showStats,
        avatar_data: showAvatar ? await publishedAvatar(userId) : null }
      if (useLibrary.getState().ownerId !== userId) throw new Error('Profile changed')
      const result = token ? await table.update(fields).eq('owner_id', userId).eq('token', token).select('token').maybeSingle()
        : await table.insert({ ...fields, owner_id: userId }).select('token').single()
      if (result.error || !result.data) throw result.error ?? new Error('Link changed')
      setToken(result.data.token)
      setStatus('Витрина сохранена')
    } catch { setStatus('Не удалось изменить витрину') }
    finally { setBusy(false) }
  }

  const fields = <>
        <p>По активной ссылке видны имя, закреплённый билет и до пяти любимых тайтлов. Билет и тайтлы обновляются после синхронизации.</p>
        <label><input type='checkbox' checked={showAvatar} onChange={event => setShowAvatar(event.target.checked)} /> Показать фото профиля</label>
        <label><input type='checkbox' checked={showStats} onChange={event => setShowStats(event.target.checked)} /> Показать число просмотров и билетов</label>
        <div className='shared-library-actions'>
          <button type='button' disabled={busy || token === undefined} onClick={() => void change()}>{token ? 'Сохранить настройки' : 'Создать ссылку'}</button>
          {token && <LinkActions token={token} busy={busy} status={setStatus} onRevoke={() => void change(true)} />}
        </div>
        {status && <p role='status'>{status}</p>}
  </>
  if(inline) return <section className='profile-settings-form'>{fields}</section>
  return <Dialog.Root>
    <Dialog.Trigger type='button' className='friends-button'>Поделиться витриной</Dialog.Trigger>
    <Dialog.Portal>
      <Dialog.Overlay className='workspace-settings-overlay' />
      <Dialog.Content className='workspace-settings-panel profile-showcase-dialog'>
        <Dialog.Title>Витрина по ссылке</Dialog.Title>
        <Dialog.Close type='button' className='workspace-settings-close' aria-label='Закрыть витрину'>
          <X size={20} aria-hidden='true' />
        </Dialog.Close>
        {fields}
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>
}

export function CollectionShare({ owner, collection }: { owner: string; collection: Collection }) {
  const [token, setToken] = useState<string | null>()
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState('')
  useEffect(() => {
    if (!open || !accountClient) return
    const request = new AbortController()
    void accountClient.from('personal_collection_shares').select('token').eq('owner_id', owner).eq('collection_id', collection.id)
      .abortSignal(request.signal).maybeSingle().then(({ data, error }) => {
        if (request.signal.aborted) return
        if (error) setStatus('Публичная ссылка недоступна')
        else setToken(data?.token ?? null)
      })
    return () => request.abort()
  }, [owner, collection.id, open])

  async function change(revoke = false) {
    const db = accountClient
    if (!db || busy || token === undefined || useLibrary.getState().ownerId !== owner) return
    setBusy(true)
    const table = db.from('personal_collection_shares')
    try {
      if (revoke && token) {
        const { error } = await table.delete().eq('owner_id', owner).eq('collection_id', collection.id).eq('token', token)
        if (error) throw error
        setToken(null)
        setStatus('Ссылка отозвана')
        return
      }
      const ids = collection.films.slice(0, 240)
      const fields = { title: collection.name, description: collection.description ?? null, film_ids: ids,
        cover_id: collection.coverId !== undefined && ids.includes(collection.coverId) ? collection.coverId : null }
      const result = token ? await table.update(fields).eq('owner_id', owner).eq('token', token).select('token').maybeSingle()
        : await table.insert({ ...fields, owner_id: owner, collection_id: collection.id }).select('token').single()
      if (result.error || !result.data) throw result.error ?? new Error('Link changed')
      setToken(result.data.token)
      setStatus('Коллекция доступна по ссылке')
    } catch { setStatus('Не удалось изменить ссылку') }
    finally { setBusy(false) }
  }

  return <details className='profile-share-panel' onToggle={event => setOpen(event.currentTarget.open)}>
    <summary>Поделиться коллекцией</summary>
    <p>По ссылке видна копия названия, описания, обложки и первых 240 тайтлов. Оценки и отзывы остаются личными.</p>
    <div className='shared-library-actions'>
      <button type='button' disabled={busy || token === undefined} onClick={() => void change()}>{token ? 'Обновить копию' : 'Опубликовать по ссылке'}</button>
      {token && <LinkActions token={token} busy={busy} status={setStatus} onRevoke={() => void change(true)} />}
    </div>
    {status && <p role='status'>{status}</p>}
  </details>
}

type PublicView = { name?: string; ticket?: string; films: CatalogSummary[]; collectionTitle?: string; description?: string;
  avatar?: string; stats?: { watched: number; tickets: number }; cover?: number }

export function PublicShowcase({ token }: { token: string }) {
  const [view, setView] = useState<PublicView | null>()
  useEffect(() => {
    document.title = 'Киновитрина · Что смотреть будем?'
    const request = new AbortController()
    const db = accountClient
    if (!db) { setView(null); return }
    async function load() {
      try {
        const { data, error } = await db!.rpc('read_movie_hive_showcase', { link: token }).abortSignal(request.signal)
        if (error || !data || (typeof data.name !== 'string' && typeof data.collectionTitle !== 'string')) throw new Error('No showcase')
        const ids = Array.isArray(data.favorites) ? data.favorites.filter(Number.isSafeInteger).slice(0, data.collectionTitle ? 240 : 5) as number[] : []
        const chunks = Array.from({ length: Math.ceil(ids.length / CATALOG_PAGE_SIZE) }, (_, index) =>
          ids.slice(index * CATALOG_PAGE_SIZE, (index + 1) * CATALOG_PAGE_SIZE))
        const found = (await Promise.all(chunks.map(chunk => lookupCatalog(chunk.join(','), request.signal)))).flat()
        const index = new Map(found.map(item => [item.id, item]))
        const films = ids.flatMap(id => index.get(id) ?? [])
        const avatar = typeof data.avatar === 'string' && avatarPattern.test(data.avatar) ? data.avatar : undefined
        if (!request.signal.aborted) setView({ name: data.name, ticket: data.ticket, films, collectionTitle: data.collectionTitle,
          description: data.description, avatar, stats: data.stats, cover: data.cover })
      } catch { if (!request.signal.aborted) setView(null) }
    }
    void load()
    return () => request.abort()
  }, [token])
  const ticket = ticketIds.find(id => id === view?.ticket)
  const coverId = view?.cover
  const cover = view?.films.find(item => item.id === coverId)
  return <main className='workspace-page'>
    <div className='workspace-content'>
      <a href='/hive'>Что смотреть будем?</a>
      {view === undefined ? <p role='status'>Загружаем витрину…</p> : view === null ? <h1>Ссылка недоступна</h1> : <>
        {view.avatar && <img className='profile-public-avatar' src={view.avatar} alt='' />}
        <h1>{view.collectionTitle ?? 'Киновитрина · ' + view.name}</h1>
        {view.description && <p>{view.description}</p>}
        {cover && posterUrl(new Film(cover)) && <img className='profile-public-cover' src={posterUrl(new Film(cover))} alt='' referrerPolicy='no-referrer' />}
        {view.stats && <p>Просмотрено {view.stats.watched} · Билетов {view.stats.tickets}</p>}
        {ticket && <div className='shared-library-ticket'><TicketArt ticket={ticket} /></div>}
        {!!view.films.length && <section>
          <h2>{view.collectionTitle ? 'В коллекции' : 'Любимое кино'}</h2>
          <div className='workspace-film-grid'>{view.films.map(item => <a key={item.id} href={'/film/' + item.id}>
            {posterUrl(new Film(item)) && <img src={posterUrl(new Film(item))} alt='' loading='lazy' referrerPolicy='no-referrer' />}
            <span>{item.title}</span>
          </a>)}</div>
        </section>}
      </>}
    </div>
  </main>
}

import { useEffect, useRef, useState } from 'react'
import { Bookmark, Film as FilmIcon, Plus, Star } from 'lucide-react'
import type { FriendsState } from '../../../friends-api'
import { useLibrary } from '@/store/library'
import { useWorkspace } from '@/store/workspace'
import { Film } from '@/vf/utils/films'
import { posterUrl, snapshotFilm } from '@/utils/film-presentation'
import { loadCatalogPage, type CatalogSummary } from '../views/film/view/local-catalog'
import './friends.css'

const identityKey = 'movie-hive-friends-key'
function getIdentity() {
  const key = localStorage.getItem(identityKey) ?? crypto.randomUUID()
  localStorage.setItem(identityKey, key)
  return key
}

async function loadFriends(key: string, data?: object, signal?: AbortSignal): Promise<FriendsState> {
  const response = await fetch('/api/friends', {
    method: data ? 'POST' : 'GET', signal,
    headers: { 'X-Friends-Key': key, 'Content-Type': 'application/json' },
    body: data && JSON.stringify(data),
  })
  if (!response.headers.get('Content-Type')?.includes('application/json')) throw new Error('Лента пока недоступна.')
  const result = await response.json()
  if (!response.ok) throw new Error(result.error ?? 'Действие не выполнено.')
  return result
}

function FeedPoster({ film }: { film: CatalogSummary }) {
  const [broken, setBroken] = useState(false)
  const src = posterUrl(new Film(film))
  return <span className='friends-poster'>
    {src && !broken ? <img src={src} alt='' loading='lazy' onError={() => setBroken(true)} /> : <FilmIcon aria-hidden='true' />}
  </span>
}

export function Friends() {
  const [key] = useState(getIdentity)
  const [state, setState] = useState<FriendsState>()
  const [name, setName] = useState('')
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [shareId, setShareId] = useState('')
  const [recipient, setRecipient] = useState('')
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<CatalogSummary[]>([])
  const [chosen, setChosen] = useState<CatalogSummary>()
  const [searchFailed, setSearchFailed] = useState(false)
  const library = useLibrary(value => value.films)
  const openFilm = useWorkspace(value => value.openFilm)
  const inviteFilm = useWorkspace(value => value.inviteFilm)
  const clearInvite = useWorkspace(value => value.clearInvite)
  const inviteForm = useRef<HTMLFormElement>(null)
  const me = state?.profile
  const hasFriends = !!state?.friends.length
  const shareable = Object.entries(library).filter(([, item]) => item.details?.title && (item.watched || item.rating || item.review?.trim()))
    .sort(([, a], [, b]) => String(a.details?.title).localeCompare(String(b.details?.title), 'ru'))
  const entry = library[shareId]

  useEffect(() => {
    if (!inviteFilm) return
    setChosen({ ...snapshotFilm(inviteFilm), id: inviteFilm.tmdbId, title: inviteFilm.title })
    setQuery(inviteFilm.title)
    setResults([])
    setSearchFailed(false)
  }, [inviteFilm])

  useEffect(() => {
    if (inviteFilm && me) inviteForm.current?.scrollIntoView({ block: 'nearest' })
  }, [inviteFilm, me?.code, hasFriends])

  useEffect(() => {
    if (busy) return
    const controller = new AbortController()
    let timer: ReturnType<typeof setTimeout>
    async function refresh() {
      try {
        const next = await loadFriends(key, undefined, controller.signal)
        if (!controller.signal.aborted) setState(next)
      } catch (cause) {
        if (!controller.signal.aborted && !state) setError(cause instanceof Error ? cause.message : 'Лента пока недоступна.')
      } finally {
        if (!controller.signal.aborted) timer = setTimeout(refresh, 3000)
      }
    }
    void refresh()
    return () => { controller.abort(); clearTimeout(timer) }
  }, [key, busy, !!state])

  useEffect(() => {
    if (query.trim().length < 2 || chosen) return
    const controller = new AbortController()
    const timer = setTimeout(() => {
      loadCatalogPage({ query: query.trim(), kind: 'all', genre: '', actor: '', director: '', pageNumber: 1 }, controller.signal)
        .then(page => { if (!controller.signal.aborted) setResults(page.items.slice(0, 6)) })
        .catch(() => { if (!controller.signal.aborted) setSearchFailed(true) })
    }, 250)
    return () => { controller.abort(); clearTimeout(timer) }
  }, [query, chosen])

  async function act(data: object, message?: string) {
    if (busy) return false
    setBusy(true); setError(''); setNotice('')
    try {
      setState(await loadFriends(key, data))
      setNotice(message ?? '')
      return true
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Действие не выполнено.')
      return false
    } finally { setBusy(false) }
  }

  return <section className={`friends-page${state && !me ? ' friends-onboarding' : ''}`} aria-labelledby='friends-heading'>
    <header className='friends-title'><h1 id='friends-heading'>Друзья</h1>
      {me && <span>Мой код <strong>{me.code}</strong></span>}
    </header>
    {error && <p role='alert' className='friends-status'>{error}</p>}
    {notice && <p role='status' className='friends-status'>{notice}</p>}
    {!state ? <p>Загружаем ленту…</p> : !me ? <form className='friends-panel friends-setup' onSubmit={event => {
      event.preventDefault(); void act({ action: 'register', name })
    }}>
      <h2>Как вас видят друзья?</h2>
      <p>Укажите имя, чтобы получить код для добавления в друзья.</p>
      <label>Имя <input value={name} maxLength={36} required onChange={event => setName(event.target.value)} /></label>
      <button type='submit' className='workspace-primary' disabled={busy || !name.trim()}>Получить код</button>
    </form> : <div className='friends-layout'>
      <div className='friends-feed'>
        <h2>Лента друзей</h2>
        {state.feed.length === 0 && <div className='friends-panel'>Здесь появятся просмотры, оценки и рецензии, которыми поделитесь вы и ваши друзья.</div>}
        {state.feed.map(post => <article className='friends-post friends-panel' key={post.id}>
          <button type='button' className='friends-film-link' onClick={() => openFilm(new Film(post.film))} aria-label={`Открыть «${post.film.title}»`}>
            <FeedPoster film={post.film} />
          </button>
          <div>
            <div className='friends-byline'><strong>{post.author.code === me.code ? 'Вы' : post.author.name}</strong>
              <time dateTime={new Date(post.createdAt).toISOString()}>{new Date(post.createdAt).toLocaleDateString('ru', { day: 'numeric', month: 'long' })}</time>
            </div>
            <button type='button' className='friends-film-title' onClick={() => openFilm(new Film(post.film))}>{post.film.title}</button>
            <div className='friends-post-meta'>
              {post.watched && <span>Просмотрено</span>}
              {post.rating && <span><Star size={13} aria-hidden='true' /> {post.rating.toLocaleString('ru')} из 5</span>}
            </div>
            {post.review && <p className='friends-review'>{post.review}</p>}
            <button type='button' className='friends-button friends-watchlist' aria-pressed={!!library[post.film.id]?.watchlist}
              onClick={() => {
                const store = useLibrary.getState()
                const saved = store.films[post.film.id]
                store.updateFilm(post.film.id, { watchlist: !saved?.watchlist, ...(saved?.details ? {} : { details: snapshotFilm(new Film(post.film)) }) })
                setError(useLibrary.getState().error)
              }}><Bookmark size={14} aria-hidden='true' />{library[post.film.id]?.watchlist ? 'В списке просмотра' : 'Хочу посмотреть'}</button>
          </div>
        </article>)}
      </div>
      <aside className='friends-sidebar'>
        <form className='friends-panel' onSubmit={event => {
          event.preventDefault(); void act({ action: 'add', code }, 'Друг добавлен.').then(ok => { if (ok) setCode('') })
        }}>
          <h2>Мои друзья</h2>
          {state.friends.length > 0 && <ul>{state.friends.map(friend => <li key={friend.code}>{friend.name}</li>)}</ul>}
          <label>Код друга <input value={code} maxLength={8} placeholder='8 символов' onChange={event => setCode(event.target.value.toUpperCase())} /></label>
          <button type='submit' className='friends-button' disabled={busy || !/^[A-F0-9]{8}$/.test(code)}><Plus size={14} />Добавить друга</button>
        </form>
        <form className='friends-panel' onSubmit={event => {
          event.preventDefault()
          if (!entry) return
          void act({ action: 'share', filmId: Number(shareId), watched: entry.watched, rating: entry.rating, review: entry.review }, 'Запись появилась в ленте.').then(ok => { if (ok) setShareId('') })
        }}>
          <h2>Поделиться просмотром</h2>
          {shareable.length ? <>
            <label>Из моей библиотеки <select value={shareId} onChange={event => setShareId(event.target.value)}>
              <option value=''>Выберите фильм</option>
              {shareable.map(([id, item]) => <option key={id} value={id}>{item.details!.title}</option>)}
            </select></label>
            {entry && <p>В ленту попадут отметка о просмотре, оценка и рецензия, если они есть у выбранного фильма.</p>}
            <button className='friends-button' disabled={busy || !entry}>Опубликовать для друзей</button>
          </> : <p>Сначала отметьте просмотр, поставьте оценку или напишите рецензию в карточке фильма.</p>}
        </form>
        <form ref={inviteForm} className='friends-panel' onSubmit={event => {
          event.preventDefault()
          if (!chosen) return
          void act({ action: 'invite', code: recipient, filmId: chosen.id }, 'Приглашение отправлено.').then(ok => {
            if (ok) { clearInvite(); setChosen(undefined); setQuery(''); setResults([]) }
          })
        }}>
          <h2>Позвать на просмотр</h2>
          {!state.friends.length ? <p>{chosen && <>Выбран фильм «{chosen.title}». </>}Добавьте друга по коду, чтобы пригласить его.</p> : <>
            <label>Кого позвать <select value={recipient} onChange={event => setRecipient(event.target.value)}>
              <option value=''>Выберите друга</option>
              {state.friends.map(friend => <option key={friend.code} value={friend.code}>{friend.name}</option>)}
            </select></label>
            <label>Что посмотреть <input value={query} placeholder='Поиск по каталогу' onChange={event => {
              clearInvite(); setQuery(event.target.value); setChosen(undefined); setResults([]); setSearchFailed(false)
            }} /></label>
            {searchFailed && <p role='status'>Поиск недоступен.</p>}
            {!chosen && results.length > 0 && <ul className='friends-search'>{results.map(film => <li key={film.id}>
              <button type='button' onClick={() => { setChosen(film); setQuery(film.title) }}>{film.title} {film.release_year ? `(${film.release_year})` : ''}</button>
            </li>)}</ul>}
            <button className='friends-button' disabled={busy || !recipient || !chosen}>Пригласить</button>
          </>}
        </form>
        {!!state.invitations.length && <section className='friends-panel'>
          <h2>Приглашения</h2>
          {state.invitations.map(invite => {
            const incoming = invite.recipient.code === me.code
            return <div className='friends-invite' key={invite.id}>
              <strong>{invite.film.title}</strong>
              <p>{incoming ? `Приглашает ${invite.sender.name}` : `Для ${invite.recipient.name}`} · {
                invite.status === 'accepted' ? 'Принято' : invite.status === 'declined' ? 'Отклонено' : 'Ожидает ответа'
              }</p>
              {invite.status === 'pending' && incoming && <div className='friends-actions'>
                <button type='button' className='friends-button' disabled={busy} onClick={() => void act({ action: 'reply', id: invite.id, status: 'accepted' })}>Принять</button>
                <button type='button' className='friends-button' disabled={busy} onClick={() => void act({ action: 'reply', id: invite.id, status: 'declined' })}>Отклонить</button>
              </div>}
              {invite.status === 'accepted' && <button type='button' className='friends-button' onClick={() => openFilm(new Film(invite.film))}>Открыть фильм</button>}
            </div>
          })}
        </section>}
      </aside>
    </div>}
  </section>
}

import { useEffect, useRef, useState } from 'react'
import { Bookmark, Copy, Film as FilmIcon, Plus, Star, Trash2, UserMinus } from 'lucide-react'
import type { FriendsState } from '../../../friends-api'
import { accountClient } from '@/store/account'
import { useLibrary } from '@/store/library'
import { useWorkspace } from '@/store/workspace'
import { Film } from '@/vf/utils/films'
import { posterUrl, snapshotFilm } from '@/utils/film-presentation'
import { loadCatalogPage, type CatalogSummary } from '../views/film/view/local-catalog'
import { countWaiting } from '@/store/friend-news'
import { FriendProfileLink } from './friend-profile'
import './friends.css'

export async function loadFriends(data?: object, signal?: AbortSignal): Promise<FriendsState> {
  const auth = await accountClient?.auth.getSession()
  const token = auth?.data.session?.access_token
  if (!token) throw new Error('Войдите, чтобы открыть раздел «Друзья».')
  const response = await fetch('/api/friends', {
    method: data ? 'POST' : 'GET', signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(15_000)]) : AbortSignal.timeout(15_000),
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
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
  const [state, setState] = useState<FriendsState>()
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
  const navigate = useWorkspace(value => value.navigate)
  const inviteFilm = useWorkspace(value => value.inviteFilm)
  const clearInvite = useWorkspace(value => value.clearInvite)
  const inviteForm = useRef<HTMLFormElement>(null)
  const me = state?.profile
  useEffect(() => { if (state) countWaiting(state) }, [state])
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
    let inFlight = false
    let failures = 0
    async function refresh() {
      if (controller.signal.aborted || document.hidden || navigator.onLine === false || inFlight) return
      clearTimeout(timer)
      inFlight = true
      try {
        const next = await loadFriends(undefined, controller.signal)
        if (!controller.signal.aborted) {
          failures = 0
          if (!state) setError('')
          setState(next)
        }
      } catch (cause) {
        failures++
        if (!controller.signal.aborted && !state) setError(cause instanceof Error ? cause.message : 'Лента пока недоступна.')
      } finally {
        inFlight = false
        if (!controller.signal.aborted && !document.hidden && navigator.onLine)
          timer = setTimeout(refresh, Math.min(60_000, 15_000 * 2 ** Math.min(failures, 2)))
      }
    }
    const wake = () => { clearTimeout(timer); void refresh() }
    document.addEventListener('visibilitychange', wake)
    window.addEventListener('online', wake)
    window.addEventListener('offline', wake)
    void refresh()
    return () => {
      controller.abort(); clearTimeout(timer)
      document.removeEventListener('visibilitychange', wake)
      window.removeEventListener('online', wake)
      window.removeEventListener('offline', wake)
    }
  }, [busy, !!state])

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

  const [removing, setRemoving] = useState('')
  async function act(data: object, message?: string) {
    if (busy) return false
    setBusy(true); setError(''); setNotice('')
    try {
      const next = await loadFriends(data)
      setState(next)
      setNotice(next.notice ?? message ?? '')
      return true
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Действие не выполнено.')
      return false
    } finally { setBusy(false) }
  }

  return <section className={`friends-page${state && !me ? ' friends-onboarding' : ''}`} aria-labelledby='friends-heading'>
    <header className='friends-title'><h1 id='friends-heading'>Друзья</h1>
      {me && <div className='friends-code-ticket'>
        <div><span>Код дружбы</span><strong>{me.code}</strong></div>
        <button type='button' aria-label='Скопировать код дружбы' title='Скопировать код'
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(me.code)
              setNotice('Код дружбы скопирован.')
            } catch {
              setNotice('Не удалось скопировать автоматически. Выделите код и скопируйте вручную.')
            }
          }}><Copy size={16} aria-hidden='true' /></button>
      </div>}
    </header>
    {error && <p role='alert' className='friends-status'>{error}</p>}
    {notice && <p role='status' className='friends-status'>{notice}</p>}
    {!state ? !error && <p>Загружаем ленту…</p> : !me ? <div className='friends-panel friends-setup'>
      <p>Укажите имя в профиле, чтобы открыть раздел «Друзья».</p>
      <button type='button' className='workspace-primary' onClick={() => navigate('profile')}>Мой профиль</button>
    </div> : <div className='friends-layout'>
      {!!state.requests?.length && <section className='friends-panel friends-requests' aria-labelledby='friends-requests-title'><h2 id='friends-requests-title'>Заявки в друзья</h2><ul>{state.requests.map(request => <li key={request.id}>
            <span><strong>{request.name}</strong><small>{request.incoming ? 'Хочет добавить вас в друзья' : 'Ждёт ответа'}</small></span>
            <span className='friends-actions'>{request.incoming && <button type='button' className='friends-button' disabled={busy} onClick={() => void act({ action: 'answer-request', id: request.id, accept: true }, `${request.name}: теперь в друзьях.`)}>Принять</button>}
              <button type='button' className='friends-button' disabled={busy} onClick={() => void act({ action: 'answer-request', id: request.id, accept: false }, request.incoming ? 'Заявка отклонена.' : 'Заявка отозвана.')}>{request.incoming ? 'Отклонить' : 'Отозвать'}</button></span>
          </li>)}</ul></section>}
      <div className='friends-feed'>
        <h2>Лента друзей</h2>
        {state.feed.length === 0 && <div className='friends-panel'>Здесь появятся просмотры, оценки и рецензии, которыми поделитесь вы и ваши друзья.</div>}
        {state.feed.map(post => <article className='friends-post friends-panel' key={post.id}>
          <button type='button' className='friends-film-link' onClick={() => openFilm(new Film(post.film))} aria-label={`Открыть «${post.film.title}»`}>
            <FeedPoster film={post.film} />
          </button>
          <div>
            <div className='friends-byline'>
              {post.author.code === me.code ? <strong>Вы</strong> : <FriendProfileLink {...post.author} />}
              <time dateTime={new Date(post.createdAt).toISOString()}>{new Date(post.createdAt).toLocaleDateString('ru', { day: 'numeric', month: 'long' })}</time>
              {post.author.code === me.code && <button type='button' className='friends-icon-button friends-unshare' aria-label={`Убрать из ленты: ${post.film.title}`} title='Убрать из ленты' disabled={busy}
                onClick={() => void act({ action: 'unshare', filmId: post.film.id }, 'Запись убрана из ленты.')}><Trash2 size={15} aria-hidden='true' /></button>}
            </div>
            <button type='button' className='friends-film-title' onClick={() => openFilm(new Film(post.film))}>{post.film.title}</button>
            <div className='friends-post-meta'>
              {post.watched && <span>Просмотрено</span>}
              {post.rating && <span><Star size={13} aria-hidden='true' /> {post.rating.toLocaleString('ru')} из 5</span>}
            </div>
            {post.review && <p className='friends-review'>{post.review}</p>}
            {post.author.code !== me.code && <button type='button' className='friends-button friends-watchlist' aria-pressed={!!library[post.film.id]?.watchlist}
              onClick={() => {
                const store = useLibrary.getState()
                const saved = store.films[post.film.id]
                store.updateFilm(post.film.id, { watchlist: !saved?.watchlist, ...(saved?.details ? {} : { details: snapshotFilm(new Film(post.film)) }) })
                setError(useLibrary.getState().error)
              }}><Bookmark size={14} aria-hidden='true' />{library[post.film.id]?.watchlist ? 'В списке просмотра' : 'Хочу посмотреть'}</button>}
          </div>
        </article>)}
      </div>
      <aside className='friends-sidebar'>
        <form className='friends-panel' onSubmit={event => {
          event.preventDefault(); void act({ action: 'add', code }).then(ok => { if (ok) setCode('') })
        }}>
          <h2>Мои друзья</h2>
          {state.friends.length > 0 && <ul className='friends-list'>{state.friends.map(friend => <li key={friend.code}>
            <FriendProfileLink {...friend} />
            {removing === friend.code ? <span className='friends-confirm'><span>Удалить?</span>
              <button type='button' disabled={busy} onClick={() => void act({ action: 'remove-friend', code: friend.code }, `${friend.name}: больше не в друзьях.`).then(() => setRemoving(''))}>Да</button>
              <button type='button' onClick={() => setRemoving('')}>Нет</button></span>
              : <button type='button' className='friends-icon-button' aria-label={`Удалить из друзей: ${friend.name}`} title='Удалить из друзей' onClick={() => setRemoving(friend.code)}><UserMinus size={16} aria-hidden='true' /></button>}
          </li>)}</ul>}
          <label>Код друга <input value={code} maxLength={8} placeholder='8 символов' onChange={event => setCode(event.target.value.toUpperCase())} /></label>
          <button type='submit' className='friends-button' disabled={busy || !/^[A-F0-9]{8}$/.test(code)}><Plus size={14} />Отправить заявку</button>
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

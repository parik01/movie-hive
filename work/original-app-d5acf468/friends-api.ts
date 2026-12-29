import type { IncomingMessage, ServerResponse } from 'node:http'
import type { CatalogFilm, CatalogSummary } from './app/cmps/views/film/view/local-catalog'

type Person = { code: string; name: string }
type Activity = { id: string; author: Person; film: CatalogSummary; watched: boolean; rating?: number; review?: string; createdAt: number }
type Invite = { id: string; sender: Person; recipient: Person; film: CatalogSummary; status: 'pending' | 'accepted' | 'declined' }
export interface FriendRequest { id: string; name: string; incoming: boolean }
export interface FriendsState { profile: Person | null; friends: Person[]; requests: FriendRequest[]; feed: Activity[]; invitations: Invite[]; notice?: string }
type FriendRecord = Person & { account_id: string }
type ActivityRow = { author_id: string; film_id: number; film: CatalogSummary; watched: boolean; rating: number | null; review: string | null; created_at: string }
type InviteRow = { id: string; sender_id: string; recipient_id: string; film: CatalogSummary; status: Invite['status'] }

export function createFriendsApi(catalog: CatalogFilm[], authUrl?: string, publishableKey?: string) {
  const catalogById = new Map(catalog.map(film => [film.id, film]))
  const publicPerson = ({ code, name }: Person): Person => ({ code, name })
  const filmSummary = ({ id, title, kind, release_year, poster_path, poster_url, tmdb_type, tmdb_id }: CatalogFilm): CatalogSummary =>
    ({ id, title, kind, release_year, poster_path, poster_url, tmdb_type, tmdb_id })

  return async (request: IncomingMessage, response: ServerResponse, next: () => void) => {
    if (request.url?.split('?')[0] !== '/api/friends') return next()
    const send = (status: number, payload: unknown) => {
      response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
      response.end(JSON.stringify(payload))
    }
    const fail = (status: number, error: string) => send(status, { error })
    const authorization = request.headers.authorization
    if (!authorization?.startsWith('Bearer ')) return fail(401, 'Войдите, чтобы открыть раздел «Друзья».')
    if (!authUrl || !publishableKey) return fail(503, 'Вход сейчас недоступен.')
    const options = {
      headers: { Authorization: authorization, apikey: publishableKey },
      redirect: 'error' as const,
    }
    function database(path: string, { method = 'GET', body, prefer }: { method?: string; body?: object; prefer?: string } = {}) {
      return fetch(new URL(`/rest/v1/${path}`, authUrl), {
        ...options, method, headers: { ...options.headers, 'Content-Type': 'application/json', ...(prefer && { Prefer: prefer }) },
        body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(5000),
      })
    }
    async function rpc<T>(procedure: string, args: object): Promise<T> {
      const result = await database(`rpc/${procedure}`, { method: 'POST', body: args })
      if (!result.ok) throw new Error('Friends database request failed')
      return result.json() as Promise<T>
    }
    /** Functions from the newest migration; undefined while the database has not been updated yet. */
    async function newerRpc<T>(procedure: string, args: object): Promise<T | undefined> {
      const result = await database(`rpc/${procedure}`, { method: 'POST', body: args })
      if (result.status === 404) return undefined
      if (!result.ok) throw new Error('Friends database request failed')
      return result.json() as Promise<T>
    }
    const updateNeeded = () => fail(503, 'Это действие появится после обновления базы.')
    let identity: string
    let directory: FriendRecord[]
    try {
      const user = await fetch(new URL('/auth/v1/user', authUrl), { ...options, signal: AbortSignal.timeout(5000) })
      if ([401, 403].includes(user.status)) return fail(401, 'Войдите снова, чтобы открыть раздел «Друзья».')
      if (!user.ok) return fail(503, 'Не удалось проверить вход.')
      const { id } = await user.json() as { id?: string }
      if (!id) return fail(401, 'Не удалось проверить вход.')
      identity = id

      directory = await rpc<FriendRecord[]>('get_friends_directory', {})
    } catch { return fail(503, 'Не удалось загрузить список друзей.') }

    const profile = directory.find(person => person.account_id === identity)
    async function sendState(notice?: string) {
      if (!profile) return send(200, { profile: null, friends: [], requests: [], feed: [], invitations: [] } satisfies FriendsState)
      try {
        const [posts, invites, requests] = await Promise.all([
          database('friend_activity?select=author_id,film_id,film,watched,rating,review,created_at&order=created_at.desc&limit=50'),
          database('friend_watch_invites?select=id,sender_id,recipient_id,film,status&order=created_at.desc&limit=25'),
          newerRpc<FriendRequest[]>('get_friend_requests', {}).catch(() => undefined),
        ])
        if (!posts.ok || !invites.ok) return fail(503, 'Не удалось загрузить ленту и приглашения.')
        const [activity, invitations] = await Promise.all([posts.json() as Promise<ActivityRow[]>, invites.json() as Promise<InviteRow[]>])
        const people = new Map(directory.map(person => [person.account_id, publicPerson(person)]))
        return send(200, {
          profile: publicPerson(profile),
          friends: directory.filter(person => person.account_id !== identity).map(publicPerson),
          requests: (Array.isArray(requests) ? requests : []).map(({ id, name, incoming }) => ({ id, name, incoming })),
          ...(notice && { notice }),
          feed: activity.flatMap(row => {
            const author = people.get(row.author_id)
            return author ? [{ id: `${author.code}:${row.film_id}`, author, film: row.film, watched: row.watched,
              rating: row.rating ?? undefined, review: row.review ?? undefined, createdAt: Date.parse(row.created_at) }] : []
          }),
          invitations: invitations.flatMap(row => {
            const sender = people.get(row.sender_id)
            const recipient = people.get(row.recipient_id)
            return sender && recipient ? [{ id: row.id, sender, recipient, film: row.film, status: row.status }] : []
          }),
        } satisfies FriendsState)
      } catch { return fail(503, 'Не удалось загрузить ленту и приглашения.') }
    }
    if (request.method === 'GET') return sendState()
    if (request.method !== 'POST') return fail(405, 'Действие недоступно.')
    if (!profile) return fail(409, 'Сначала укажите имя в «Моём профиле».')
    let data: Record<string, unknown>
    try {
      let body = ''
      request.setEncoding('utf8')
      for await (const chunk of request) {
        body += chunk
        if (body.length > 12_000) return fail(413, 'Запись слишком длинная.')
      }
      data = JSON.parse(body)
      if (!data || typeof data !== 'object' || Array.isArray(data)) return fail(400, 'Не удалось прочитать запрос.')
    } catch { return fail(400, 'Не удалось прочитать запрос.') }
    const code = typeof data.code === 'string' ? data.code.trim().toUpperCase() : ''
    const target = directory.find(person => person.code === code && person.account_id !== identity)
    const film = typeof data.filmId === 'number' ? catalogById.get(data.filmId) : undefined
    if (data.action === 'add') {
      if (!/^[0-9A-F]{8}$/.test(code) || code === profile.code) return fail(404, 'Проверьте код друга.')
      try {
        const outcome = await newerRpc<string>('request_friend_by_code', { friend_code: code })
          ?? (await rpc<boolean>('add_friend_by_code', { friend_code: code }) ? 'friends' : 'not_found')
        if (outcome === 'limit') return fail(429, 'Слишком много заявок без ответа. Отзовите старые и попробуйте снова.')
        if (outcome !== 'requested' && outcome !== 'friends') return fail(404, 'Проверьте код друга.')
        directory = await rpc<FriendRecord[]>('get_friends_directory', {})
        return sendState(outcome === 'friends' ? 'Вы теперь друзья.' : 'Заявка отправлена. Друг появится в списке, когда её примет.')
      } catch { return fail(503, 'Не удалось обновить список друзей. Попробуйте ещё раз.') }
    } else if (data.action === 'answer-request') {
      if (typeof data.id !== 'string' || !/^[a-f0-9-]{36}$/i.test(data.id) || typeof data.accept !== 'boolean') return fail(400, 'Не удалось прочитать запрос.')
      try {
        const answered = await newerRpc<boolean>('answer_friend_request', { request_id: data.id, accept: data.accept })
        if (answered === undefined) return updateNeeded()
        if (!answered) return fail(404, 'Заявка уже обработана.')
        directory = await rpc<FriendRecord[]>('get_friends_directory', {})
      } catch { return fail(503, 'Не удалось ответить на заявку. Попробуйте ещё раз.') }
    } else if (data.action === 'remove-friend') {
      if (!target) return fail(404, 'Друг не найден.')
      try {
        if (await newerRpc<boolean>('remove_friend', { friend_code: target.code }) === undefined) return updateNeeded()
        directory = await rpc<FriendRecord[]>('get_friends_directory', {})
      } catch { return fail(503, 'Не удалось удалить друга. Попробуйте ещё раз.') }
    } else if (data.action === 'unshare') {
      if (typeof data.filmId !== 'number' || !Number.isSafeInteger(data.filmId)) return fail(400, 'Не удалось прочитать запрос.')
      try {
        const result = await database(`friend_activity?author_id=eq.${identity}&film_id=eq.${data.filmId}`, { method: 'DELETE' })
        if (result.status === 401 || result.status === 403) return updateNeeded()
        if (!result.ok) return fail(503, 'Не удалось убрать запись.')
      } catch { return fail(503, 'Не удалось убрать запись.') }
    } else if (data.action === 'collection-invite') {
      if (!target) return fail(404, 'Друг не найден.')
      if (typeof data.collectionId !== 'string' || !/^[a-f0-9-]{36}$/i.test(data.collectionId)) {
        return fail(400, 'Не удалось найти коллекцию.')
      }
      try {
        const result = await fetch(new URL('/rest/v1/shared_collection_members', authUrl), {
          method: 'POST',
          headers: { Authorization: authorization, apikey: publishableKey, 'Content-Type': 'application/json' },
          body: JSON.stringify({ collection_id: data.collectionId, account_id: target.account_id, label: target.name }),
          signal: AbortSignal.timeout(5000), redirect: 'error',
        })
        if (result.status === 409) return fail(409, 'Друг уже приглашён или входит в коллекцию.')
        if (!result.ok) return fail(403, 'Приглашение не отправлено. Проверьте доступ к коллекции.')
      } catch { return fail(503, 'Не удалось отправить приглашение.') }
    } else if (data.action === 'share') {
      if (!film) return fail(404, 'Фильм не найден в каталоге.')
      const watched = data.watched === true
      const rating = typeof data.rating === 'number' && data.rating > 0 && data.rating <= 5 ? data.rating : undefined
      const review = typeof data.review === 'string' ? data.review.trim().slice(0, 2000) : undefined
      if (!watched && !rating && !review) return fail(400, 'Добавьте отметку, оценку или рецензию.')
      try {
        const result = await database('friend_activity?on_conflict=author_id,film_id', {
          method: 'POST', prefer: 'resolution=merge-duplicates',
          body: { author_id: identity, film_id: film.id, film: filmSummary(film), watched, rating: rating ?? null,
            review: review || null, created_at: new Date().toISOString() },
        })
        if (!result.ok) return fail(503, 'Не удалось сохранить публикацию.')
      } catch { return fail(503, 'Не удалось сохранить публикацию.') }
    } else if (data.action === 'invite') {
      if (!target) return fail(404, 'Друг не найден.')
      if (!film) return fail(404, 'Фильм не найден в каталоге.')
      try {
        const result = await database('friend_watch_invites', {
          method: 'POST', body: { recipient_id: target.account_id, film_id: film.id, film: filmSummary(film) },
        })
        if (!result.ok && result.status !== 409) return fail(503, 'Не удалось отправить приглашение.')
      } catch { return fail(503, 'Не удалось отправить приглашение.') }
    } else if (data.action === 'reply') {
      if (typeof data.id !== 'string' || !/^[a-f0-9-]{36}$/i.test(data.id)) return fail(404, 'Приглашение недоступно.')
      if (data.status !== 'accepted' && data.status !== 'declined') return fail(400, 'Выберите ответ.')
      try {
        const result = await database(`friend_watch_invites?id=eq.${data.id}&status=eq.pending&select=id`, {
          method: 'PATCH', prefer: 'return=representation', body: { status: data.status },
        })
        if (!result.ok) return fail(503, 'Не удалось сохранить ответ.')
        const rows = await result.json() as { id: string }[]
        if (!rows.length) return fail(404, 'Приглашение уже обработано или недоступно.')
      } catch { return fail(503, 'Не удалось сохранить ответ.') }
    } else return fail(400, 'Действие недоступно.')
    return sendState()
  }
}

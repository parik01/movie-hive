import { randomBytes, randomUUID } from 'node:crypto'
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { CatalogFilm, CatalogSummary } from './app/cmps/views/film/view/local-catalog'

type Person = { code: string; name: string }
type Activity = { id: string; author: Person; film: CatalogSummary; watched: boolean; rating?: number; review?: string; createdAt: number }
type Invite = { id: string; sender: Person; recipient: Person; film: CatalogSummary; status: 'pending' | 'accepted' | 'declined' }
export interface FriendsState { profile: Person | null; friends: Person[]; feed: Activity[]; invitations: Invite[] }
interface Profile extends Person { friends: Set<string> }

export function createFriendsApi(catalog: CatalogFilm[]) {
  const catalogById = new Map(catalog.map(film => [film.id, film]))
  const profiles = new Map<string, Profile>()
  const keysByCode = new Map<string, string>()
  const activity = new Map<string, Activity>()
  const invitations: Invite[] = []
  const publicPerson = ({ code, name }: Profile): Person => ({ code, name })
  const filmSummary = ({ id, title, kind, release_year, poster_path, poster_url, tmdb_type, tmdb_id }: CatalogFilm): CatalogSummary =>
    ({ id, title, kind, release_year, poster_path, poster_url, tmdb_type, tmdb_id })
  const state = (profile?: Profile): FriendsState => {
    if (!profile) return { profile: null, friends: [], feed: [], invitations: [] }
    const friends = [...profile.friends].flatMap(key => {
      const friend = profiles.get(key)
      return friend ? [publicPerson(friend)] : []
    })
    const visible = new Set([profile.code, ...friends.map(friend => friend.code)])
    return {
      profile: publicPerson(profile), friends,
      feed: [...activity.values()].filter(post => visible.has(post.author.code)).sort((a, b) => b.createdAt - a.createdAt).slice(0, 50),
      invitations: invitations.filter(invite => invite.sender.code === profile.code || invite.recipient.code === profile.code).slice(-25).reverse(),
    }
  }

  return async (request: IncomingMessage, response: ServerResponse, next: () => void) => {
    if (request.url?.split('?')[0] !== '/api/friends') return next()
    const send = (status: number, payload: unknown) => {
      response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
      response.end(JSON.stringify(payload))
    }
    const fail = (status: number, error: string) => send(status, { error })
    const identity = request.headers['x-friends-key']
    if (typeof identity !== 'string' || !/^[a-f0-9-]{36}$/i.test(identity)) return fail(400, 'Не удалось открыть профиль друзей.')
    const profile = profiles.get(identity)
    if (request.method === 'GET') return send(200, state(profile))
    if (request.method !== 'POST') return fail(405, 'Действие недоступно.')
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
    if (data.action === 'register') {
      if (profile) return send(200, state(profile))
      const name = typeof data.name === 'string' ? data.name.trim().slice(0, 36) : ''
      if (!name) return fail(400, 'Введите имя.')
      if (profiles.size >= 250) return fail(409, 'Все места для пробных профилей заняты.')
      let code: string
      do { code = randomBytes(4).toString('hex').toUpperCase() } while (keysByCode.has(code))
      const created = { code, name, friends: new Set<string>() }
      profiles.set(identity, created)
      keysByCode.set(code, identity)
      return send(201, state(created))
    }
    if (!profile) return fail(409, 'Сначала укажите имя.')
    const targetKey = typeof data.code === 'string' ? keysByCode.get(data.code.trim().toUpperCase()) : undefined
    const target = targetKey && profiles.get(targetKey)
    const film = typeof data.filmId === 'number' ? catalogById.get(data.filmId) : undefined
    if (data.action === 'add') {
      if (!target || !targetKey || targetKey === identity) return fail(404, 'Проверьте код друга.')
      profile.friends.add(targetKey)
      target.friends.add(identity)
    } else if (data.action === 'share') {
      if (!film) return fail(404, 'Фильм не найден в каталоге.')
      const watched = data.watched === true
      const rating = typeof data.rating === 'number' && data.rating > 0 && data.rating <= 5 ? data.rating : undefined
      const review = typeof data.review === 'string' ? data.review.trim().slice(0, 2000) : undefined
      if (!watched && !rating && !review) return fail(400, 'Добавьте отметку, оценку или рецензию.')
      const id = profile.code + ':' + film.id
      activity.set(id, { id, author: publicPerson(profile), film: filmSummary(film), watched, rating, review, createdAt: Date.now() })
      if (activity.size > 2500) activity.delete(activity.keys().next().value!)
    } else if (data.action === 'invite') {
      if (!target || !targetKey || !profile.friends.has(targetKey)) return fail(404, 'Друг не найден.')
      if (!film) return fail(404, 'Фильм не найден в каталоге.')
      if (!invitations.some(i => i.sender.code === profile.code && i.recipient.code === target.code && i.film.id === film.id && i.status === 'pending')) {
        invitations.push({ id: randomUUID(), sender: publicPerson(profile), recipient: publicPerson(target), film: filmSummary(film), status: 'pending' })
        if (invitations.length > 1000) invitations.shift()
      }
    } else if (data.action === 'reply') {
      const invite = invitations.find(item => item.id === data.id && item.recipient.code === profile.code)
      if (!invite || invite.status !== 'pending') return fail(404, 'Приглашение уже обработано или недоступно.')
      if (data.status !== 'accepted' && data.status !== 'declined') return fail(400, 'Выберите ответ.')
      invite.status = data.status
    } else return fail(400, 'Действие недоступно.')
    return send(200, state(profile))
  }
}

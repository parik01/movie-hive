import type { IncomingMessage, ServerResponse } from 'node:http'
import type { CatalogFilm } from './app/cmps/views/film/view/local-catalog'
import { createVoteRoom, type RoomAction, type Taste } from './vote-room'
import { createVotePractice } from './vote-practice'
import { createVoteDraw } from './vote-recommendations'

async function readTaste(request: IncomingMessage): Promise<Taste> {
  let body = ''
  request.setEncoding('utf8')
  for await (const chunk of request) {
    body += chunk
    if (body.length > 8192) throw new Error('Слишком большой список предпочтений.')
  }
  if (!body) return []
  const data: unknown = JSON.parse(body)
  if (!Array.isArray(data) || data.length > 256) throw new Error('Неверный список предпочтений.')
  const taste = new Map<number, number>()
  for (const entry of data) {
    if (!Array.isArray(entry) || entry.length !== 2) continue
    const [id, strength] = entry
    if (!Number.isSafeInteger(id) || typeof strength !== 'number' || strength < 1 || strength > 5) continue
    taste.set(id, Math.max(taste.get(id) ?? 0, strength))
  }
  return [...taste]
}

export function createVoteRoomApi(catalog: CatalogFilm[]) {
  const films = catalog.filter(film => film.tmdb_type === 'movie' || film.kind === 'movie').map(film => {
    const { id, title, kind, genres, release_year, poster_path, poster_url, vote_average, tmdb_type, tmdb_id } = film
    return { id, title, kind, genres, release_year, poster_path, poster_url, vote_average, tmdb_type, tmdb_id }
  })
  const draw = createVoteDraw(films, Math.random, catalog)
  const room = createVoteRoom(draw)
  const practices = new Map<string, { session: ReturnType<typeof createVotePractice>; touched: number }>()
  return async (request: IncomingMessage, response: ServerResponse, next: () => void) => {
    const url = new URL(request.url ?? '/', 'http://localhost')
    if (url.pathname !== '/api/vote-room') return next()
    const send = (status: number, data: unknown) => {
      response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
      response.end(JSON.stringify(data))
    }
    const player = request.headers['x-room-player']
    if (typeof player !== 'string' || !/^[a-f\d-]{36}$/i.test(player)) {
      return send(400, { error: 'Не удалось распознать игрока.' })
    }
    const practice = url.searchParams.get('practice') === '1'
    const type = url.searchParams.get('action')
    let taste: Taste = []
    if (request.method === 'POST' && type === 'join') {
      try { taste = await readTaste(request) }
      catch { return send(400, { error: 'Неверный список предпочтений.' }) }
    }
    if (practice) {
      const cutoff = Date.now() - 120_000
      for (const [id, entry] of practices) if (entry.touched < cutoff) practices.delete(id)
    }
    let entry = practice ? practices.get(player) : undefined
    if (entry) entry.touched = Date.now()
    if (request.method === 'GET') {
      if (!practice) return send(200, room.state(player))
      return entry ? send(200, entry.session.read()) : send(410, { error: 'Проба завершилась.' })
    }
    if (request.method !== 'POST') return send(405, { error: 'Недоступный способ запроса.' })

    const round = Number(url.searchParams.get('round'))
    let action: RoomAction
    if (type === 'join') action = { type, taste }
    else if (type === 'leave') action = { type }
    else if (type === 'restart') action = { type, round }
    else if (type === 'vote') {
      const vote = url.searchParams.get('vote')
      if (vote !== 'yes' && vote !== 'skip') return send(400, { error: 'Неизвестный голос.' })
      action = { type, round, vote }
    } else return send(400, { error: 'Неизвестное действие.' })
    try {
      if (!practice) return send(200, room.act(player, action))
      if (type === 'join' && !entry) {
        if (practices.size >= 32) return send(409, { error: 'Сейчас слишком много пробных игр.' })
        entry = { session: createVotePractice(player, draw), touched: Date.now() }
        practices.set(player, entry)
      }
      if (!entry) return send(410, { error: 'Проба завершилась.' })
      const state = entry.session.act(action)
      if (type === 'leave') practices.delete(player)
      return send(200, state)
    } catch (error) {
      return send(409, { error: error instanceof Error ? error.message : 'Действие недоступно.' })
    }
  }
}

import { afterEach, expect, it, vi } from 'vitest'
import type { CatalogFilm } from './app/cmps/views/film/view/local-catalog'
import { createFriendsApi, type FriendsState } from './friends-api'

const me = '11111111-1111-4111-8111-111111111111'
const friend = { account_id: '22222222-2222-4222-8222-222222222222', code: 'AB12CD34', name: 'Аня' }
const requestId = '33333333-3333-4333-8333-333333333333'
const film = { id: 1, title: 'Фильм', kind: 'movie', cast: '' } as CatalogFilm

/** updated=false behaves like the database before the newest migration. */
function setup(updated: boolean) {
  const calls: { path: string; method: string; body?: unknown }[] = []
  vi.stubGlobal('fetch', vi.fn(async (input: URL, init: RequestInit = {}) => {
    const path = input.pathname + input.search
    calls.push({ path, method: init.method ?? 'GET', body: init.body && JSON.parse(String(init.body)) })
    const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status })
    if (path === '/auth/v1/user') return json({ id: me })
    if (path.includes('/rpc/get_friends_directory')) return json([{ account_id: me, code: 'CAFE0001', name: 'Я' }, friend])
    if (path.includes('/rpc/add_friend_by_code')) return json(true)
    if (path.includes('/rpc/') && !updated) return json({ code: 'PGRST202' }, 404)
    if (path.includes('/rpc/request_friend_by_code')) return json('requested')
    if (path.includes('/rpc/get_friend_requests')) return json([{ id: requestId, name: 'Лена', incoming: true, extra: 'hidden' }])
    if (path.includes('/rpc/')) return json(true)
    if (init.method === 'DELETE' && !updated) return json({ code: '42501' }, 403)
    return json([])
  }))
  const api = createFriendsApi([film], 'https://database.example', 'key')
  const call = async (body?: object) => {
    const request = { url: '/api/friends', method: body ? 'POST' : 'GET', headers: { authorization: 'Bearer token' }, setEncoding() {}, async *[Symbol.asyncIterator]() { yield JSON.stringify(body) } }
    let status = 0
    let data = {} as FriendsState & { error?: string }
    const response = { writeHead(value: number) { status = value }, end(value: string) { data = JSON.parse(value) } }
    await api(request as never, response as never, () => {})
    return { status, data }
  }
  return { call, calls }
}
afterEach(() => vi.unstubAllGlobals())

it('asks before adding a friend and shows incoming requests', async () => {
  const { call, calls } = setup(true)
  const { status, data } = await call({ action: 'add', code: 'ab12cd35' })
  expect(status).toBe(200)
  expect(data.notice).toContain('Заявка отправлена')
  expect(data.requests).toEqual([{ id: requestId, name: 'Лена', incoming: true }])
  expect(calls.some(item => item.path.includes('add_friend_by_code'))).toBe(false)
})
it('answers requests, removes friends and deletes only own posts', async () => {
  const { call, calls } = setup(true)
  expect((await call({ action: 'answer-request', id: requestId, accept: true })).status).toBe(200)
  expect((await call({ action: 'answer-request', id: 'x', accept: true })).status).toBe(400)
  expect((await call({ action: 'remove-friend', code: friend.code })).status).toBe(200)
  expect((await call({ action: 'remove-friend', code: 'CAFE0001' })).status).toBe(404)
  expect((await call({ action: 'unshare', filmId: 1 })).status).toBe(200)
  expect(calls.find(item => item.method === 'DELETE')?.path).toBe(`/rest/v1/friend_activity?author_id=eq.${me}&film_id=eq.1`)
})
it('keeps working with the database that has not been updated yet', async () => {
  const { call } = setup(false)
  const list = await call()
  expect(list.status).toBe(200)
  expect(list.data.requests).toEqual([])
  expect((await call({ action: 'add', code: 'AB12CD35' })).data.notice).toBe('Вы теперь друзья.')
  for (const body of [{ action: 'remove-friend', code: friend.code }, { action: 'answer-request', id: requestId, accept: true }, { action: 'unshare', filmId: 1 }]) {
    const result = await call(body)
    expect(result.status).toBe(503)
    expect(result.data.error).toContain('после обновления базы')
  }
})

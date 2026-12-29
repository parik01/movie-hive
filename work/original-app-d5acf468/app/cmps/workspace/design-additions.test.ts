import { beforeEach, expect, it } from 'vitest'
import { tintOfPixels } from '@/utils/poster-tint'
import { waitingForMe } from '@/store/friend-news'
import { useWorkspace } from '@/store/workspace'
import { wrapLines } from '../views/film/view/share-card'
import type { FriendsState } from '../../../friends-api'

beforeEach(() => { history.replaceState(null, '', '/catalog'); useWorkspace.getState().restorePage('#catalog') })

it('takes the vivid colour of a poster rather than its black and white parts', () => {
  const pixels = [...Array(6).fill([0, 0, 0, 255]), ...Array(4).fill([200, 40, 30, 255]), ...Array(6).fill([250, 250, 250, 255])].flat()
  expect(tintOfPixels(pixels)).toBe('rgb(200 40 30)')
  expect(tintOfPixels([0, 0, 0, 255])).toBe('')
})
it('fits text of the shared card into its lines', () => {
  const width = (value: string) => value.length
  expect(wrapLines('Один два три', 8, 2, width)).toEqual(['Один два', 'три'])
  expect(wrapLines('Очень длинное мнение о фильме, которое не помещается', 16, 2, width)).toEqual(['Очень длинное', 'мнение о фильме…'])
})
it('counts only what waits for my answer', () => {
  const me = { code: 'A', name: 'Я' }, other = { code: 'B', name: 'Аня' }
  const invite = (recipient: typeof me, status: string) => ({ recipient, status })
  const state = { profile: me, requests: [{ id: '1', name: 'Лена', incoming: true }, { id: '2', name: 'Ира', incoming: false }], invitations: [invite(me, 'pending'), invite(me, 'accepted'), invite(other, 'pending')] }
  expect(waitingForMe(state as unknown as FriendsState)).toBe(2)
})
it('keeps a themed shelf in the address until another choice is made', () => {
  const { setCatalogFilters } = useWorkspace.getState()
  setCatalogFilters({ theme: 'heist' })
  expect(location.search).toBe('?theme=heist')
  setCatalogFilters({ kind: 'tv' })
  expect(useWorkspace.getState().catalogFilters.theme).toBeUndefined()
  useWorkspace.getState().restorePage('#catalog?theme=unknown')
  expect(useWorkspace.getState().catalogFilters.theme).toBeUndefined()
})

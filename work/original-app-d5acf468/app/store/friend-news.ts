import { create } from 'zustand'
import type { FriendsState } from '../../friends-api'

/** Friend requests and film invitations that wait for this person's answer. */
export const waitingForMe = (state: Pick<FriendsState, 'profile' | 'requests' | 'invitations'>) =>
  (state.requests ?? []).filter(item => item.incoming).length +
  state.invitations.filter(item => item.status === 'pending' && item.recipient.code === state.profile?.code).length

interface FriendNews { waiting: number; refresh: (signal: AbortSignal) => Promise<void> }
export const useFriendNews = create<FriendNews>(() => ({
  waiting: 0,
  async refresh(signal) {
    try {
      const { loadFriends } = await import('@/cmps/workspace/friends')
      const state = await loadFriends(undefined, signal)
      if (!signal.aborted) countWaiting(state)
    } catch { /* The badge is optional; the page itself reports errors. */ }
  },
}))
export const countWaiting = (state: FriendsState) => useFriendNews.setState({ waiting: waitingForMe(state) })

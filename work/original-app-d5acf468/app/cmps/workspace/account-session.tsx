import { useEffect } from 'react'
import { observeAccount } from '@/store/account'
import { useAccount } from '@/store/account-state'
import { useLibrary } from '@/store/library'
import { startLibrarySync, useLibrarySync } from '@/store/library-sync'
import { useFriendNews } from '@/store/friend-news'
import { useEpisodeNews } from '@/store/new-episodes'

export default function AccountSession() {
  const userId = useAccount(state => state.userId)
  const status = useLibrarySync(state => state.status)
  useEffect(observeAccount, [])
  useEffect(() => {
    if (userId) return startLibrarySync(userId)
  }, [userId])
  useEffect(() => {
    if (!userId || status !== 'ready') return
    const request = new AbortController()
    // Episode dates are secondary: wait until the page itself has loaded.
    const timer = window.setTimeout(() => {
      if (useLibrary.getState().ownerId === userId) void useEpisodeNews.getState().refresh(useLibrary.getState().films, request.signal).catch(() => {})
    }, 2500)
    return () => { clearTimeout(timer); request.abort(); useEpisodeNews.setState({ items: [], unseen: 0 }) }
  }, [userId, status])
  useEffect(() => {
    if (!userId) return
    const request = new AbortController()
    const timer = window.setTimeout(() => { void useFriendNews.getState().refresh(request.signal) }, 3500)
    return () => { clearTimeout(timer); request.abort(); useFriendNews.setState({ waiting: 0 }) }
  }, [userId])
  return null
}

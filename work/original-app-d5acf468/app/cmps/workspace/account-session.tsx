import { useEffect } from 'react'
import { observeAccount } from '@/store/account'
import { useAccount } from '@/store/account-state'
import { useLibrary } from '@/store/library'
import { startLibrarySync, useLibrarySync } from '@/store/library-sync'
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
  return null
}

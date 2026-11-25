import { useEffect } from 'react'
import { observeAccount } from '@/store/account'
import { useAccount } from '@/store/account-state'
import { startLibrarySync } from '@/store/library-sync'

export default function AccountSession() {
  const userId = useAccount(state => state.userId)
  useEffect(observeAccount, [])
  useEffect(() => {
    if (userId) return startLibrarySync(userId)
  }, [userId])
  return null
}

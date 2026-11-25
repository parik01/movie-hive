import { createClient } from '@supabase/supabase-js'
import { accountConfigured, accountKey, accountStorageKey, accountUrl, useAccount } from './account-state'
import { useLibrary } from './library'
import { useWorkspace } from './workspace'

export const accountClient = accountConfigured ? createClient(accountUrl, accountKey, {
  auth: {
    flowType: 'pkce',
    detectSessionInUrl: false,
    storageKey: accountStorageKey,
  },
}) : undefined

export { useAccount } from './account-state'

export function observeAccount() {
  if (!accountClient) return
  const { data: { subscription } } = accountClient.auth.onAuthStateChange((event, session) => {
    const userId = session?.user.id ?? null
    if (useLibrary.getState().ownerId !== userId) {
      if (event !== 'INITIAL_SESSION') useWorkspace.getState().closeFilm()
      useLibrary.getState().selectOwner(userId)
    }
    useAccount.setState({ userId, ready: true })
  })
  return () => subscription.unsubscribe()
}

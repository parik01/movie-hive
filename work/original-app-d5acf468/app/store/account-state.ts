import { create } from 'zustand'

export const accountUrl = import.meta.env.VITE_SUPABASE_URL
export const accountKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
export const accountConfigured = Boolean(accountUrl && accountKey)
export const accountStorageKey = accountConfigured ? `sb-${new URL(accountUrl).hostname.split('.')[0]}-auth-token` : ''

export function hasStoredAccount() {
  if (!accountConfigured) return false
  try { return localStorage.getItem(accountStorageKey) !== null }
  catch { return true }
}

export const useAccount = create<{ userId: string | null; ready: boolean }>(() => ({
  userId: null, ready: !accountConfigured,
}))

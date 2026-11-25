import { useEffect, useState } from 'react'
import { store } from './store'
import { useWorkspace } from './store/workspace'
import { initVoroforce } from './vf'

export function Voroforce() {
  const [error, setError] = useState<Error | null>(null)
  const showHive = useWorkspace(state => state.page === 'hive')

  useEffect(() => {
    if (!showHive) return
    let timer: ReturnType<typeof setTimeout> | undefined
    const tryInit = () => {
      if (useWorkspace.getState().page !== 'hive') return
      try {
        initVoroforce()
      } catch (e) {
        setError(e as Error)
      }
    }

    // attempt initial
    void tryInit()
    const unsub = store.subscribe(
      (s) => s.preset,
      () => {
        clearTimeout(timer)
        timer = setTimeout(tryInit, 700)
      },
    )
    return () => {
      clearTimeout(timer)
      unsub()
    }
  }, [showHive])

  if (error) {
    throw error
  }

  return null
}

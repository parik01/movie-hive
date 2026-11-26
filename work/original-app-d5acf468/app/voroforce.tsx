import { useEffect } from 'react'
import { store } from './store'
import { useWorkspace } from './store/workspace'
import { initVoroforce } from './vf'

export function Voroforce({ onFailure }: { onFailure: () => void }) {
  const showHive = useWorkspace(state => state.page === 'hive')

  useEffect(() => {
    if (!showHive) return
    let timer: ReturnType<typeof setTimeout> | undefined
    const tryInit = () => {
      if (useWorkspace.getState().page !== 'hive') return
      try {
        initVoroforce()
      } catch (e) {
        console.warn('Hive initialization failed', e)
        onFailure()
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
  }, [showHive, onFailure])

  return null
}

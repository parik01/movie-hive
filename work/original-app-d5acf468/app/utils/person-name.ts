import { useSyncExternalStore } from 'react'

let names: Map<string, string> | undefined
let loading: Promise<void> | undefined
const listeners = new Set<() => void>()

export function loadPersonNames() {
  return loading ??= import('./person-names-data').then(({ personNames }) => {
    names = new Map(personNames.split('\n').map(line => line.split('=') as [string, string]))
    for (const notify of listeners) notify()
  }, () => { loading = undefined })
}
export const russianPersonName = (name: string) => names?.get(name) ?? name

/** Display only: filters and saved data keep the original spelling. */
export function usePersonName() {
  useSyncExternalStore(notify => {
    listeners.add(notify)
    void loadPersonNames()
    return () => { listeners.delete(notify) }
  }, () => names)
  return russianPersonName
}

import { useEffect, useRef, useState } from 'react'

type Listener = (near: boolean) => void
type WindowObserver = { observer: IntersectionObserver; listeners: Map<Element, Listener> }
const observers = new WeakMap<Element, WindowObserver>()

export function observePoster(root: Element, target: Element, listener: Listener) {
  let shared = observers.get(root)
  if (!shared) {
    const listeners = new Map<Element, Listener>()
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) listeners.get(entry.target)?.(entry.isIntersecting)
    }, { root, rootMargin: '900px 0px' })
    shared = { observer, listeners }
    observers.set(root, shared)
  }
  const { observer, listeners } = shared
  listeners.set(target, listener)
  observer.observe(target)
  return () => {
    observer.unobserve(target)
    listeners.delete(target)
    if (listeners.size === 0) {
      observer.disconnect()
      observers.delete(root)
    }
  }
}

// Keep the tile, focus target and aspect ratio in the grid. Only the costly
// poster image is mounted near the scroll viewport, on long mobile lists.
export function useWindowedPoster(enabled: boolean) {
  const ref = useRef<HTMLDivElement>(null)
  const [near, setNear] = useState(!enabled)
  useEffect(() => {
    const target = ref.current
    const root = target?.closest('.workspace-page')
    if (!enabled || !target || !root || typeof IntersectionObserver === 'undefined') {
      setNear(true)
      return
    }
    return observePoster(root, target, setNear)
  }, [enabled])
  return { ref, showImage: !enabled || near }
}

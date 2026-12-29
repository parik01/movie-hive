import { flushSync } from 'react-dom'
import { reduceMotionEnabled } from './settings'

const targetSelector = '.film-card-poster img,.workspace-film-opening-summary img'
let preview: { id: number; source: string } | undefined
/** Already loaded tile picture, shown until the larger one arrives. */
export const posterPreview = (id: number) => preview?.id === id ? preview.source : undefined

/** The poster of the pressed tile grows into the poster of the opened card. */
export function openFromPoster(tile: HTMLElement | null, id: number, open: () => void) {
  const image = tile?.querySelector('img')
  const loaded = !!image?.complete && image.naturalWidth > 0
  preview = image && loaded ? { id, source: image.currentSrc || image.src } : undefined
  if (!image || !loaded || typeof document.startViewTransition !== 'function' || reduceMotionEnabled() || matchMedia('(prefers-reduced-motion: reduce)').matches) return open()
  image.style.viewTransitionName = 'film-poster'
  let opened = false
  const transition = document.startViewTransition(async () => {
    image.style.viewTransitionName = ''
    opened = true
    flushSync(open)
    // The page stands still here, so waiting for the card is strictly limited.
    for (let step = 0; step < 12 && !document.querySelector(targetSelector); step++) await new Promise(resolve => setTimeout(resolve, 16))
  })
  transition.ready.catch(() => {})
  transition.finished.catch(() => {}).finally(() => {
    image.style.viewTransitionName = ''
    if (!opened) open()
  })
}

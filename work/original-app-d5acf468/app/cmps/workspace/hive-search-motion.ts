import { store } from '@/store'

export function sweepHive(signal: AbortSignal): Promise<void> {
  const engine = store.getState().voroforce
  if (!engine?.ticker.running || signal.aborted || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    return Promise.resolve()
  }
  const controls = engine.controls
  const viewport = document.getElementById('voroforce')?.getBoundingClientRect()
  if (!viewport?.width || !viewport.height) return Promise.resolve()

  return new Promise(resolve => {
    const path = [[.22, .27], [.77, .20], [.81, .60], [.24, .73], [.53, .45]]
    let frame = 0
    let start: number | undefined
    const finish = () => {
      cancelAnimationFrame(frame)
      signal.removeEventListener('abort', finish)
      controls.setPreviewPosition(undefined)
      resolve()
    }
    const tick = (now: number) => {
      start ??= now
      const elapsed = (now - start) / 940
      if (elapsed >= 1) { finish(); return }
      const time = (1 - (1 - elapsed) ** 1.35) * (path.length - 1)
      const index = Math.floor(time)
      const blend = time - index
      const [x, y] = path[index]
      const [nextX, nextY] = path[index + 1]
      controls.setPreviewPosition({
        x: viewport.left + viewport.width * (x + (nextX - x) * blend),
        y: viewport.top + viewport.height * (y + (nextY - y) * blend),
        speedScale: 0,
      })
      frame = requestAnimationFrame(tick)
    }
    signal.addEventListener('abort', finish, { once: true })
    frame = requestAnimationFrame(tick)
  })
}

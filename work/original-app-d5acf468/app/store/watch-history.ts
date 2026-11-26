// Daily viewing activity is independent of manual watched flags and resume positions.
export type WatchDays = Record<string, Record<string, true>>
export const WATCH_ACTIVITY_SECONDS = 30
export function localWatchDay(date = new Date()) {
  return date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0') + '-' + String(date.getDate()).padStart(2, '0')
}
export function mergeWatchDays(a?: WatchDays, b?: WatchDays): WatchDays {
  const result: WatchDays = {}
  for (const source of [a, b]) for (const [day, keys] of Object.entries(source ?? {})) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !keys || typeof keys !== 'object') continue
    for (const [key, value] of Object.entries(keys)) {
      if (value === true && /^(movie|[1-9]\d{0,3}:[1-9]\d{0,3})$/.test(key)) (result[day] ??= {})[key] = true
    }
  }
  return result
}
type Sample = { time: number; clock: number; rate: number; day: string; key: string }
export function createWatchActivityTracker() {
  let previous: Sample | undefined
  const totals = new Map<string, number>()
  return {
    reset() { previous = undefined },
    sample(next: Sample) {
      const before = previous
      previous = next
      if (!before || before.day !== next.day || before.key !== next.key) return false
      const elapsed = (next.clock - before.clock) / 1000
      const media = next.time - before.time
      // Reject seeks, stalls, inactive tabs and excessive sampling gaps.
      if (!(elapsed > 0 && elapsed <= 3 && media > 0 && media <= elapsed * Math.max(before.rate, next.rate, 1) + .35)) return false
      const id = next.day + ':' + next.key
      const old = totals.get(id) ?? 0
      if (old >= WATCH_ACTIVITY_SECONDS) return false
      const total = old + Math.min(elapsed, media / Math.max(.25, next.rate))
      totals.set(id, total)
      return total >= WATCH_ACTIVITY_SECONDS
    },
  }
}

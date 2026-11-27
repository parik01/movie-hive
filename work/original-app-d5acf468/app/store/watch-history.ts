// Daily viewing activity is independent of manual watched flags and resume positions.
export type WatchDays = Record<string, Record<string, true>>
export type WatchSessions = Record<string, Record<string, { key: string; seconds: number; nightSeconds: number }>>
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
type Sample = { time: number; clock: number; rate: number; day: string; key: string; night?: boolean }
export function createWatchActivityTracker() {
  let previous: Sample | undefined
  const totals = new Map<string, number>()
  const nightTotals = new Map<string, number>()
  return {
    reset() { previous = undefined },
    totals(day: string, key: string) { const id = day + ':' + key; return { seconds: Math.floor(totals.get(id) ?? 0), nightSeconds: Math.floor(nightTotals.get(id) ?? 0) } },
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
      const delta = Math.min(elapsed, media / Math.max(.25, next.rate))
      const total = old + delta
      totals.set(id, total)
      if (before.night && next.night) nightTotals.set(id, (nightTotals.get(id) ?? 0) + delta)
      return old < WATCH_ACTIVITY_SECONDS && total >= WATCH_ACTIVITY_SECONDS
    },
  }
}

export function mergeWatchSessions(a?: WatchSessions, b?: WatchSessions): WatchSessions {
  const result: WatchSessions = {}
  for (const source of [a,b]) for (const [day, sessions] of Object.entries(source ?? {})) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !sessions || typeof sessions !== 'object') continue
    for (const [id, entry] of Object.entries(sessions)) {
      if (!/^[\w:-]{1,100}$/.test(id) || !entry || !/^(movie|[1-9]\d{0,3}:[1-9]\d{0,3})$/.test(entry.key) || !Number.isFinite(entry.seconds) || entry.seconds < 1 || entry.seconds > 86400) continue
      const old = result[day]?.[id]
      const seconds = Math.max(old?.seconds ?? 0, Math.floor(entry.seconds))
      const nightSeconds = Math.max(old?.nightSeconds ?? 0, Math.min(seconds, Math.max(0, Number(entry.nightSeconds) || 0)))
      ;(result[day] ??= {})[id] = { key: entry.key, seconds, nightSeconds }
    }
  }
  return result
}

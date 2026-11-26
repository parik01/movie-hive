// A conservative governor: only adjust the automatic graphics mode, and
// require several consecutive low/high windows to avoid oscillation.
export function createAdaptiveResolution(maxRatio: number, minRatio = Math.min(1, maxRatio)) {
  let ratio = maxRatio
  let low = 0
  let high = 0
  let lastChange = -Infinity
  return {
    reset() { low = 0; high = 0 },
    sample(fps: number, now: number): number | undefined {
      if (!Number.isFinite(fps) || fps <= 0) return undefined
      if (now - lastChange < 8000) return undefined
      low = fps < 42 ? low + 1 : 0
      high = fps >= 55 ? high + 1 : 0
      const next = low >= 2 ? Math.max(minRatio, ratio - 0.25)
        : high >= 4 ? Math.min(maxRatio, ratio + 0.25) : ratio
      if (next === ratio) return undefined
      ratio = next
      low = 0
      high = 0
      lastChange = now
      return ratio
    },
  }
}

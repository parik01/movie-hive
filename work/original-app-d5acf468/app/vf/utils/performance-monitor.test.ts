import { afterEach, describe, expect, it, vi } from 'vitest'
import { initPerformanceMonitor } from './performance-monitor'

afterEach(() => vi.restoreAllMocks())

function clock() {
  let now = 0
  vi.spyOn(performance, 'now').mockImplementation(() => now)
  return (advance: number) => { now += advance }
}

describe('hive performance monitor', () => {
  it('counts frame intervals instead of timestamps', () => {
    const advance = clock()
    const monitor = initPerformanceMonitor({ ms: 100, iterations: 2 })
    for (let i = 0; i <= 10; i++) {
      monitor.onTick()
      advance(10)
    }
    expect(monitor.fps).toBe(100)
  })

  it('drops stale averages and ignores hidden frames', () => {
    const advance = clock()
    const monitor = initPerformanceMonitor({ ms: 10, iterations: 3 })
    monitor.onTick()
    advance(10)
    monitor.onTick()
    expect(monitor.averages).toHaveLength(1)
    monitor.onVisibilityChange(false)
    advance(1000)
    monitor.onTick()
    expect(monitor.samples).toEqual([])
    expect(monitor.averages).toEqual([])
    monitor.onVisibilityChange(true)
    monitor.onTick()
    advance(10)
    monitor.onTick()
    expect(monitor.averages).toEqual([100])
  })

  it('discards incomplete sampling windows after a long sleep', () => {
    const advance = clock()
    const monitor = initPerformanceMonitor({ ms: 10, iterations: 3 })
    monitor.onTick()
    advance(10)
    monitor.onTick()
    advance(600)
    monitor.onTick()
    expect(monitor.averages).toEqual([])
    expect(monitor.index).toBe(0)
    expect(monitor.samples).toEqual([])
  })

  it('does not reach fallback just because the factor stays at its ceiling', () => {
    const advance = clock()
    const monitor = initPerformanceMonitor({ ms: 10, iterations: 1, factor: 1, flipflops: 0, bounds: () => [20, 60] })
    for (let i = 0; i < 10; i++) {
      monitor.onTick()
      advance(10)
    }
    expect(monitor.factor).toBe(1)
    expect(monitor.flipped).toBe(0)
    expect(monitor.fallback).toBe(false)
  })
})

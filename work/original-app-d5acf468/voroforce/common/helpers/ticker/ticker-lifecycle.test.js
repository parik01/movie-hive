import { afterEach, describe, expect, it, vi } from 'vitest'
import { AutoTicker } from './auto-ticker'
import { ManualTicker } from './manual-ticker'

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals() })

describe.each([AutoTicker, ManualTicker])('%p lifecycle', Ticker => {
  it('keeps only one frame on repeated stop/start and releases it on disposal', () => {
    const frames = new Map()
    let seq = 0
    vi.stubGlobal('requestAnimationFrame', callback => { frames.set(++seq, callback); return seq })
    vi.stubGlobal('cancelAnimationFrame', id => frames.delete(id))
    const ticker = new Ticker()
    ticker.start()
    expect(frames.size).toBe(1)
    ticker.stop()
    expect(frames.size).toBe(0)
    ticker.start()
    ticker.start()
    expect(frames.size).toBe(1)
    ticker.dispose()
    ticker.start()
    expect(frames.size).toBe(0)
    expect(ticker.running).toBe(false)
  })

  it('blocks automatic wakeup during an explicit freeze', () => {
    const frames = new Map()
    let seq = 0
    vi.stubGlobal('requestAnimationFrame', callback => { frames.set(++seq, callback); return seq })
    vi.stubGlobal('cancelAnimationFrame', id => frames.delete(id))
    const ticker = new Ticker()
    ticker.start()
    ticker.freeze()
    ticker.start()
    expect(frames.size).toBe(0)
    ticker.unfreeze(false)
    expect(frames.size).toBe(0)
    ticker.start()
    expect(frames.size).toBe(1)
    ticker.dispose()
  })
})

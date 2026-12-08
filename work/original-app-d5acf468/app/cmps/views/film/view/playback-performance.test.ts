import { describe, expect, it } from 'vitest'
import { streamFormat, playbackBufferConfig, createRecoveryBudget, createPlaybackDiagnostics, recentPlaybackDiagnostics } from './playback-performance'

describe('playback policy', () => {
  it('recognizes explicit formats and keeps signed/opaque URLs on the probe path', () => {
    const base = 'https://example.com/'
    expect(streamFormat('/movie.M3U8?x=1', base)).toBe('hls')
    expect(streamFormat('/movie.mp4', base)).toBe('file')
    expect(streamFormat('/api/stream?token=a.m3u8', base)).toBe('unknown')
    expect(streamFormat('/movie.mp4/other', base)).toBe('unknown')
  })

  it('uses smaller buffer targets on compact devices', () => {
    const compact = playbackBufferConfig(true)
    const desktop = playbackBufferConfig(false)
    expect(compact.maxBufferLength).toBeLessThan(desktop.maxBufferLength)
    expect(compact.maxMaxBufferLength).toBeLessThan(desktop.maxMaxBufferLength)
    expect(compact.backBufferLength).toBeLessThan(desktop.backBufferLength)
    expect(compact.maxBufferSize).toBeLessThan(desktop.maxBufferSize)
  })

  it('limits network and media recovery independently', () => {
    const recover = createRecoveryBudget()
    expect([recover('network'), recover('media'), recover('network'), recover('media'), recover('network')])
      .toEqual([true, true, true, false, false])
    expect(createRecoveryBudget()('media')).toBe(true)
  })

  it('measures startup and stalls without counting pre-start waiting or duplicate events', () => {
    const session = createPlaybackDiagnostics(100)
    session.waiting(200)
    session.playing(400)
    session.waiting(600)
    session.waiting(700)
    session.playing(900)
    session.waiting(1000)
    session.paused(1200)
    session.error()
    session.recovery()
    session.finish(2000)
    session.finish(3000)
    expect(recentPlaybackDiagnostics().at(-1)).toEqual({
      startupMs: 300, stalls: 2, stallMs: 500, errors: 1, recoveries: 1,
    })
  })

  it('retains at most 20 anonymous diagnostic records and exposes copies', () => {
    for (let i = 0; i < 25; i++) createPlaybackDiagnostics(i).finish(i)
    const records = recentPlaybackDiagnostics()
    expect(records).toHaveLength(20)
    records[0].errors = 999
    expect(recentPlaybackDiagnostics()[0].errors).toBe(0)
  })
})

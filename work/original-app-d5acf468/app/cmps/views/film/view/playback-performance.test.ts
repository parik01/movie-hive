import { describe, expect, it } from 'vitest'
import { streamFormat, playbackBufferConfig, createRecoveryBudget, createPlaybackDiagnostics, recentPlaybackDiagnostics, createStallMonitor, lowerQualityIndex } from './playback-performance'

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

it('detects silent stalled playback and resets on progress, pauses and seeks',()=>{
 const m=createStallMonitor(8000)
 expect(m.sample(100,0,true)).toBe(false)
 expect(m.sample(100,7999,true)).toBe(false)
 expect(m.sample(100,8000,true)).toBe(true)
 expect(m.sample(100.5,9000,true)).toBe(false)
 expect(m.sample(100.5,10000,false)).toBe(false)
 expect(m.sample(100.5,30000,true)).toBe(false)
 m.reset()
 expect(m.sample(20,40000,true)).toBe(false)
})
it('selects a genuinely lower quality rather than assuming provider order',()=>{
 expect(lowerQualityIndex(['360p','1080p','720p','Авто'],1,1080,new Set())).toBe(2)
 expect(lowerQualityIndex(['360p','1080p','720p','Авто'],1,1080,new Set([2]))).toBe(0)
 expect(lowerQualityIndex(['Авто'],0,1080,new Set())).toBe(-1)
})

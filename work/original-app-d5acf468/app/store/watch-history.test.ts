import { describe, expect, it } from 'vitest'
import { createWatchActivityTracker, mergeWatchDays } from './watch-history'
describe('actual playback history', () => {
  it('requires sustained playback and rejects a seek', () => {
    const tracker = createWatchActivityTracker()
    const sample = (time: number, clock: number) => tracker.sample({ time, clock, rate: 1, day: '2026-11-27', key: 'movie' })
    expect(sample(0, 0)).toBe(false)
    expect(sample(4000, 1000)).toBe(false)
    for (let i = 1; i < 30; i++) expect(sample(4000 + i, 1000 + i * 1000)).toBe(false)
    expect(sample(4030, 31000)).toBe(true)
    expect(sample(4031, 32000)).toBe(false)
  })
  it('unions activity for distinct days and episodes', () => {
    expect(mergeWatchDays({ '2026-11-27': { '1:1': true } }, { '2026-11-27': { '1:2': true }, '2026-11-28': { movie: true } })).toEqual({ '2026-11-27': { '1:1': true, '1:2': true }, '2026-11-28': { movie: true } })
  })
})

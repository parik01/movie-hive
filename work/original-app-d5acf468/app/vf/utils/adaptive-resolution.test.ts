import { describe, expect, it } from 'vitest'
import { createAdaptiveResolution } from './adaptive-resolution'

describe('automatic rendering resolution', () => {
  it('reduces only after sustained low FPS and respects cooldown', () => {
    const governor = createAdaptiveResolution(2)
    expect(governor.sample(35, 0)).toBeUndefined()
    expect(governor.sample(35, 2500)).toBe(1.75)
    expect(governor.sample(35, 5000)).toBeUndefined()
    expect(governor.sample(35, 11000)).toBeUndefined()
    expect(governor.sample(35, 13500)).toBe(1.5)
  })
  it('restores resolution slowly and caps it at the original value', () => {
    const governor = createAdaptiveResolution(1.25)
    governor.sample(35, 0)
    expect(governor.sample(35, 2500)).toBe(1)
    for (let i = 0; i < 3; i++) expect(governor.sample(60, 11000 + i * 2500)).toBeUndefined()
    expect(governor.sample(60, 18500)).toBe(1.25)
    for (let i = 0; i < 5; i++) expect(governor.sample(60, 27000 + i * 2500)).toBeUndefined()
  })
  it('resets partial streaks and rejects invalid samples', () => {
    const governor = createAdaptiveResolution(2)
    governor.sample(30, 0)
    governor.reset()
    expect(governor.sample(30, 2500)).toBeUndefined()
    expect(governor.sample(NaN, 3000)).toBeUndefined()
  })
})

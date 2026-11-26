import { describe, expect, it, vi } from 'vitest'
import { createLibraryTransport, libraryRetryDelay, type VersionedLibrary } from './library-sync-transport'

type Content = { films: number[] }
function fixture(initial: VersionedLibrary<Content> | null = { revision: 1, content: { films: [1] } }) {
  let row = initial
  let active = true
  const read = vi.fn(async () => row)
  const write = vi.fn(async (previous: VersionedLibrary<Content> | null, content: Content) => {
    if (previous?.revision !== row?.revision) return null
    row = { revision: (row?.revision ?? 0) + 1, content }
    return { revision: row.revision }
  })
  const transport = createLibraryTransport({ read, write, empty: () => ({ films: [] }), active: () => active })
  return { transport, read, write, external: (value: VersionedLibrary<Content>) => { row = value }, stop: () => { active = false } }
}

describe('library sync transport', () => {
  it('skips full reads between successful revision-checked edits', async () => {
    const { transport, read, write } = fixture()
    const first = await transport.read(true)
    expect(await transport.write(first, { films: [1, 2] })).toBe(true)
    const second = await transport.read(false)
    expect(second?.revision).toBe(2)
    expect(await transport.write(second, { films: [1, 2, 3] })).toBe(true)
    expect(read).toHaveBeenCalledTimes(1)
    expect(write).toHaveBeenCalledTimes(2)
  })

  it('forces a fresh read after a concurrent update', async () => {
    const { transport, read, external } = fixture()
    const old = await transport.read(false)
    external({ revision: 2, content: { films: [1, 7] } })
    expect(await transport.write(old, { films: [1, 2] })).toBe(false)
    const fresh = await transport.read(false)
    expect(fresh?.content.films).toEqual([1, 7])
    expect(await transport.write(fresh, { films: [1, 7, 2] })).toBe(true)
    expect(read).toHaveBeenCalledTimes(2)
  })

  it('handles an initially missing library and detects a competing insert', async () => {
    const { transport, external, read } = fixture(null)
    expect(await transport.read(false)).toBeNull()
    expect(transport.content(null)).toEqual({ films: [] })
    external({ revision: 1, content: { films: [8] } })
    expect(await transport.write(null, { films: [2] })).toBe(false)
    expect((await transport.read(false))?.content.films).toEqual([8])
    expect(read).toHaveBeenCalledTimes(2)
  })

  it('refreshes on demand and invalidates after an ambiguous failure', async () => {
    const { transport, external, read } = fixture()
    await transport.read(false)
    external({ revision: 2, content: { films: [9] } })
    expect((await transport.read(true))?.revision).toBe(2)
    transport.invalidate()
    await transport.read(false)
    expect(read).toHaveBeenCalledTimes(3)
  })

  it('rejects results for an inactive account', async () => {
    const { transport, stop } = fixture()
    stop()
    await expect(transport.read(false)).rejects.toThrow('Inactive library sync')
  })

  it('bounds retry delay to five exponential attempts', () => {
    expect([0, 1, 2, 3, 4, 5, 6].map(libraryRetryDelay)).toEqual([undefined, 1000, 2000, 4000, 8000, 16000, undefined])
  })
})

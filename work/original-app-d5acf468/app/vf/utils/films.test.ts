import { afterEach, describe, expect, it, vi } from 'vitest'
import { getCellFilm, type FilmBatches } from './films'
import type { VoroforceCell } from '../types'

const cell = (subgrid: number, subgridIndex = 0) => ({ subgrid, subgridIndex } as VoroforceCell)
const response = () => new Response(JSON.stringify([{ id: 1, title: 'First' }, { id: 2, title: 'Second' }]))
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks() })

describe('hive metadata batch cache', () => {
  it('shares a request between different cells of the same batch', async () => {
    const cache: FilmBatches = new Map()
    const fetchMock = vi.fn().mockImplementation(async () => response())
    vi.stubGlobal('fetch', fetchMock)
    const [first, second] = await Promise.all([getCellFilm(cell(1), cache), getCellFilm(cell(1, 1), cache)])
    expect(first?.tmdbId).toBe(1)
    expect(second?.tmdbId).toBe(2)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('retries a failed batch instead of caching a failure', async () => {
    const cache: FilmBatches = new Map()
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.spyOn(console, 'log').mockImplementation(() => {})
    const fetchMock = vi.fn().mockResolvedValueOnce(new Response('', { status: 503 })).mockImplementation(async () => response())
    vi.stubGlobal('fetch', fetchMock)
    expect(await getCellFilm(cell(1), cache)).toBeUndefined()
    expect(cache.has(1)).toBe(false)
    expect((await getCellFilm(cell(1), cache))?.tmdbId).toBe(1)
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('evicts the least recently used batch after 32 entries', async () => {
    const cache: FilmBatches = new Map()
    const fetchMock = vi.fn().mockImplementation(async () => response())
    vi.stubGlobal('fetch', fetchMock)
    for (let index = 0; index < 32; index++) await getCellFilm(cell(index), cache)
    await getCellFilm(cell(0), cache)
    await getCellFilm(cell(32), cache)
    expect(cache.size).toBe(32)
    expect(cache.has(0)).toBe(true)
    expect(cache.has(1)).toBe(false)
    expect(fetchMock).toHaveBeenCalledTimes(33)
  })
})

it('bounds selected poster metadata requests and marks them high priority', async () => {
  const mock=vi.fn(async (_url:string,_init?:RequestInit)=>response())
  vi.stubGlobal('fetch',mock)
  await getCellFilm(cell(4),new Map(),true)
  expect(mock.mock.calls[0][1]?.signal).toBeInstanceOf(AbortSignal)
  expect(mock.mock.calls[0][1]?.priority).toBe('high')
})

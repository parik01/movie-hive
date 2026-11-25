import { afterEach, describe, expect, it, vi } from 'vitest'
import { loadCatalogDetails, type CatalogDetails } from './local-catalog'

const fixture = (id: number): CatalogDetails => ({ film: { id, title: 'Film', cast: '' }, related: [] })

function pendingFetch() {
  let finish!: (response: Response) => void
  const fetchMock = vi.fn((_url: string, options?: RequestInit) => new Promise<Response>((resolve, reject) => {
    finish = resolve
    const signal = options?.signal
    signal?.addEventListener('abort', () => reject(signal.reason), { once: true })
  }))
  vi.stubGlobal('fetch', fetchMock)
  return { fetchMock, complete: (id: number) => finish(new Response(JSON.stringify(fixture(id)))) }
}

afterEach(() => vi.unstubAllGlobals())

describe('film details request sharing', () => {
  it('joins a pending prefetch and reuses the completed response', async () => {
    const { fetchMock, complete } = pendingFetch()
    const prefetch = loadCatalogDetails(81001)
    const opened = loadCatalogDetails(81001)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    complete(81001)
    expect(await prefetch).toEqual(fixture(81001))
    expect(await opened).toEqual(fixture(81001))
    expect(await loadCatalogDetails(81001)).toEqual(fixture(81001))
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('cancels only the caller when another consumer is active', async () => {
    const { fetchMock, complete } = pendingFetch()
    const controller = new AbortController()
    const prefetch = loadCatalogDetails(81002, controller.signal)
    const rejected = expect(prefetch).rejects.toMatchObject({ name: 'AbortError' })
    const opened = loadCatalogDetails(81002)
    controller.abort()
    await rejected
    expect(fetchMock.mock.calls[0][1]?.signal?.aborted).toBe(false)
    complete(81002)
    expect(await opened).toEqual(fixture(81002))
  })

  it('aborts an abandoned request and permits a new one', async () => {
    const { fetchMock, complete } = pendingFetch()
    const controller = new AbortController()
    const abandoned = loadCatalogDetails(81003, controller.signal)
    const rejected = expect(abandoned).rejects.toMatchObject({ name: 'AbortError' })
    controller.abort()
    await rejected
    expect(fetchMock.mock.calls[0][1]?.signal?.aborted).toBe(true)
    const reopened = loadCatalogDetails(81003)
    expect(fetchMock).toHaveBeenCalledTimes(2)
    complete(81003)
    expect(await reopened).toEqual(fixture(81003))
  })

  it('does not cache failed requests or fetch for already aborted callers', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response('', { status: 503 }))
      .mockResolvedValueOnce(new Response(JSON.stringify(fixture(81004))))
    vi.stubGlobal('fetch', fetchMock)
    const controller = new AbortController()
    controller.abort()
    await expect(loadCatalogDetails(81004, controller.signal)).rejects.toMatchObject({ name: 'AbortError' })
    expect(fetchMock).not.toHaveBeenCalled()
    await expect(loadCatalogDetails(81004)).rejects.toThrow('Catalog unavailable')
    expect(await loadCatalogDetails(81004)).toEqual(fixture(81004))
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('does not cache a missing film', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ film: null, related: [] })))
      .mockResolvedValueOnce(new Response(JSON.stringify(fixture(81005))))
    vi.stubGlobal('fetch', fetchMock)
    expect((await loadCatalogDetails(81005)).film).toBeNull()
    expect(await loadCatalogDetails(81005)).toEqual(fixture(81005))
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })
})

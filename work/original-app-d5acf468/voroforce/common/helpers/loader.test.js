import { afterEach, describe, expect, it, vi } from 'vitest'
import { Loader } from './loader'

function fixture(src = 'https://example.test/texture.dds') {
  const data = new Uint8Array(1)
  const loader = new Loader({ sharedLoadedMediaVersionLayersData: [{ data }] }, {
    media: { compressionFormat: 'dds', baseUrl: '', versions: [{ layers: 1, layerSrcFormat: src }] },
  })
  return { loader, data }
}
afterEach(() => vi.unstubAllGlobals())

describe('media layer loader', () => {
  it('releases loading state and reports a failed HTTP request once', async () => {
    const { loader, data } = fixture()
    const fetch = vi.fn(async () => ({ ok: false, status: 503 }))
    vi.stubGlobal('fetch', fetch)
    const failed = vi.fn(), idle = vi.fn()
    loader.addEventListener('mediaLayerError', failed)
    loader.addEventListener('idle', idle)
    await loader.loadMediaLayer(0, 0)
    await loader.loadMediaLayer(0, 0)
    expect(fetch).toHaveBeenCalledTimes(1)
    expect(loader.loadingMediaLayers).toBe(0)
    expect(data[0]).toBe(0)
    expect(failed).toHaveBeenCalledTimes(1)
    expect(idle).toHaveBeenCalledTimes(1)
  })
  it('reserves the layer before asynchronous source resolution', async () => {
    let resolve
    const source = vi.fn(() => new Promise(r => { resolve = r }))
    const { loader, data } = fixture(source)
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 404 })))
    const first = loader.loadMediaLayer(0, 0)
    await loader.loadMediaLayer(0, 0)
    expect(source).toHaveBeenCalledTimes(1)
    expect(data[0]).toBe(1)
    resolve('https://example.test/texture.dds')
    await first
    expect(loader.loadingMediaLayers).toBe(0)
  })
  it('cancels a pending request when disposed', async () => {
    const { loader, data } = fixture()
    vi.stubGlobal('fetch', vi.fn((_url, { signal }) => new Promise((resolve, reject) => {
      signal.addEventListener('abort', () => reject(signal.reason), { once: true })
    })))
    const error = vi.fn()
    loader.addEventListener('mediaLayerError', error)
    const task = loader.loadMediaLayer(0, 0)
    loader.dispose()
    await task
    expect(data[0]).toBe(0)
    expect(loader.loadingMediaLayers).toBe(0)
    expect(error).not.toHaveBeenCalled()
  })
})

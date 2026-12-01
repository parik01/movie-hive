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
    expect(fetch).toHaveBeenCalledTimes(3)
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


it('recovers a transient atlas failure and loads its texture once', async () => {
  const { loader, data } = fixture()
  const dds = new ArrayBuffer(136)
  const header = new Int32Array(dds, 0, 31)
  header[0] = 0x20534444; header[3] = 4; header[4] = 4; header[20] = 4; header[21] = 0x31545844
  const fetch = vi.fn().mockResolvedValueOnce({ ok: false, status: 503 }).mockResolvedValueOnce({ ok: true, arrayBuffer: async () => dds })
  vi.stubGlobal('fetch', fetch)
  const loaded = vi.fn(), failed = vi.fn()
  loader.addEventListener('mediaLayerLoaded', loaded)
  loader.addEventListener('mediaLayerError', failed)
  await loader.loadMediaLayer(0, 0)
  expect(fetch).toHaveBeenCalledTimes(2)
  expect(data[0]).toBe(2)
  expect(loaded).toHaveBeenCalledTimes(1)
  expect(failed).not.toHaveBeenCalled()
  expect(loader.failedLayers.size).toBe(0)
})

it('caps atlas concurrency and prioritizes the base texture over queued HD layers', async () => {
  const data = new Uint8Array(5)
  const low = new Uint8Array(1)
  const loader = new Loader({sharedLoadedMediaVersionLayersData:[{data:low},{data}]},{
    media:{compressionFormat:'dds',baseUrl:'',versions:[{layers:1,layerSrcFormat:'low-{INDEX}'},{layers:5,layerSrcFormat:'high-{INDEX}'}]}
  })
  const requests=[]
  const fetch=vi.fn((url)=>new Promise(resolve=>requests.push({url,resolve})))
  vi.stubGlobal('fetch',fetch)
  const high=Array.from({length:5},(_,i)=>loader.loadMediaLayer(1,i))
  const base=loader.loadMediaLayer(0,0)
  await Promise.resolve()
  expect(fetch).toHaveBeenCalledTimes(3)
  requests[0].resolve({ok:false,status:404})
  await high[0]
  await Promise.resolve()
  expect(requests[3].url).toBe('low-0')
  loader.dispose()
  for(const request of requests)request.resolve({ok:false,status:404})
  await Promise.all([...high,base])
  expect(loader.loadingMediaLayers).toBe(0)
})

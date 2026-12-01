import { CustomEventTarget } from '../../utils/custom-event-target'

class LoaderEvent extends Event {
  constructor(name, data) {
    super(name ?? 'loaded')
    this.data = data
  }
}

export class Loader extends CustomEventTarget {
  constructor(sharedLoadedMediaVersionLayersData, config) {
    super()

    this.sharedLoadedMediaVersionLayersData =
      sharedLoadedMediaVersionLayersData?.sharedLoadedMediaVersionLayersData
    this.config = config.media

    this.loadedIndex = 0
    this.loadingMediaLayers = 0
    this.controller = new AbortController()
    this.disposed = false
    this.failedLayers = new Set()
    this.mediaQueue = []
    this.activeMedia = 0
    this.maxConcurrentMedia = 3
    this.staticLayers = new Set(this.config.staticLayers ?? [])
  }

  preloadAllMediaLayersVersion0(onLoad) {
    const count = this.config.versions[0].layers
    let loaded = 0
    const onLoadLayer = () => {
      loaded++
      if (loaded === count) {
        this.dispatchEvent(new LoaderEvent('preloaded'))
        onLoad?.()
      }
    }
    for (let i = 0; i < count; i++) {
      void this.loadMediaLayer(0, i).finally(onLoadLayer)
    }
  }

  preloadFirstMediaLayerAllGridVersions(onLoad) {
    const count = this.config.versions.filter(
      ({ type }) => !type || type === 'compressed-grid',
    ).length
    let loaded = 0
    const onLoadLayer = () => {
      loaded++
      if (loaded === count) {
        this.dispatchEvent(new LoaderEvent('preloaded'))
        onLoad?.()
      }
    }
    for (let i = 0; i < count; i++) {
      const type = this.config.versions[i].type
      if (type && type !== 'compressed-grid') continue
      void this.loadMediaLayer(i, 0).finally(onLoadLayer)
    }
  }

  acquireMedia(versionIndex) {
    if (this.disposed) return Promise.reject(this.controller.signal.reason)
    if (this.activeMedia < this.maxConcurrentMedia) {
      this.activeMedia++
      return Promise.resolve()
    }
    return new Promise((resolve, reject) => {
      this.mediaQueue.push({versionIndex, resolve, reject})
      this.mediaQueue.sort((a,b)=>a.versionIndex-b.versionIndex)
    })
  }

  releaseMedia() {
    const next = this.mediaQueue.shift()
    if (next && !this.disposed) next.resolve()
    else this.activeMedia--
  }

  async loadMediaLayer(versionIndex, layerIndex, onLoad) {
    if (this.disposed) return
    const data = this.sharedLoadedMediaVersionLayersData[versionIndex].data
    if (data[layerIndex] !== 0) return
    const key = `${versionIndex}:${layerIndex}`
    if (this.failedLayers.has(key)) return
    data[layerIndex] = 1
    this.loadingMediaLayers++
    const signal = this.controller.signal
    let acquired = false
    const fetchLayer = async (src, read) => {
      const suffix = src.match(/\/(low|mid|high)\/(dds|ktx)\/(\d+\.\2)$/)?.[0]?.slice(1)
      if(suffix&&this.config.staticBase&&this.staticLayers.has(suffix)){
        try{
          const response=await fetch(this.config.staticBase+'/atlas/'+suffix,{signal:AbortSignal.any([signal,AbortSignal.timeout(4000)]),priority:versionIndex===0?'high':'low'})
          if(response.ok)return await read(response)
        }catch(error){signal.throwIfAborted()}
      }
      // A stalled or transiently unavailable atlas must not permanently blank the Hive.
      // Retry both the request and body read, with an independent timeout per attempt.
      for (let attempt = 0; attempt < 3; attempt++) {
        signal.throwIfAborted()
        try {
          const requestSignal = AbortSignal.any([signal, AbortSignal.timeout(15_000)])
          const response = await fetch(src, { signal: requestSignal, cache: attempt ? 'reload' : 'default', priority: versionIndex === 0 ? 'high' : 'low' })
          if (!response.ok) {
            const error = new Error(`Media layer HTTP ${response.status}`)
            error.permanent = response.status < 500 && ![408, 425, 429].includes(response.status)
            throw error
          }
          return await read(response)
        } catch (error) {
          if (signal.aborted || error.permanent || attempt === 2) throw error
          // Short bounded backoff; disposal aborts both fetch and retry delay.
          await new Promise((resolve, reject) => {
            const abort = () => { clearTimeout(timer); signal.removeEventListener('abort', abort); reject(signal.reason) }
            const timer = setTimeout(() => { signal.removeEventListener('abort', abort); resolve() }, 250 * 2 ** attempt)
            signal.addEventListener('abort', abort, { once: true })
            if (signal.aborted) abort()
          })
        }
      }
    }
    try {

    await this.acquireMedia(versionIndex)
    acquired = true
    signal.throwIfAborted()
    const baseUrl = this.config.baseUrl
    const config = this.config.versions[versionIndex]
    const ext =
      !config.type || config.type === 'compressed-grid'
        ? this.config.compressionFormat
        : undefined

    let src
    if (typeof config.layerSrcFormat === 'function') {
      src = await config.layerSrcFormat(layerIndex, this.store)
    } else {
      src = `${config.layerSrcFormat.startsWith('/') ? baseUrl : ''}${config.layerSrcFormat
        .replaceAll('{INDEX}', `${(config.layerIndexStart ?? 0) + layerIndex}`)
        .replaceAll('{EXT}', ext)}`
    }

    if (!src) throw new Error('Missing media layer source')

    let bytes
    const type = config.type ?? 'compressed-grid'

    const isDds = ext === 'dds'
    const isKtx = ext === 'ktx'

    if (isDds) {
      // DDS File format constants
      const MAGIC = 0x20534444
      const DDPF_FOURCC = 0x4

      // DXT compression formats
      const FOURCC_DXT1 = 0x31545844

      const arrayBuffer = await fetchLayer(src, response => response.arrayBuffer())
      if (arrayBuffer.byteLength < 128) throw new Error('Truncated DDS header')
      const header = new Int32Array(arrayBuffer, 0, 31)

      // Verify magic number
      if (header[0] !== MAGIC) {
        console.log('src', src)
        throw new Error('Invalid DDS file format')
      }

      const height = header[3]
      // const width = header[2]
      const width = header[4]
      const pixelFormat = header[20]

      // Check compression type
      if (!(pixelFormat & DDPF_FOURCC)) {
        throw new Error('Unsupported DDS format: not compressed')
      }

      const fourCC = header[21]
      const blockSize = 8

      if (fourCC !== FOURCC_DXT1) {
        throw new Error('Unsupported DDS format: not DXT1')
      }

      // Calculate size and load texture data
      const size =
        (((Math.max(4, width) / 4) * Math.max(4, height)) / 4) * blockSize

      if (arrayBuffer.byteLength < 128 + size) throw new Error('Truncated DDS texture')
      bytes = new Uint8Array(arrayBuffer, 128, size) // 128 is size of DDS header
    } else if (isKtx) {
      const arrayBuffer = await fetchLayer(src, response => response.arrayBuffer())

      const idCheck = [
        0xab, 0x4b, 0x54, 0x58, 0x20, 0x31, 0x31, 0xbb, 0x0d, 0x0a, 0x1a, 0x0a,
      ]
      const id = new Uint8Array(arrayBuffer, 0, 12)
      for (let i = 0; i < id.length; i++)
        if (id[i] !== idCheck[i])
          throw new Error('File missing KTX identifier')

      const size = Uint32Array.BYTES_PER_ELEMENT
      const head = new DataView(arrayBuffer, 12, 13 * size)
      const littleEndian = head.getUint32(0, true) === 0x04030201
      const glType = head.getUint32(size, littleEndian)
      if (glType !== 0) {
        throw new Error('only compressed formats currently supported')
      }
      // this.glInternalFormat = head.getUint32(4 * size, littleEndian)
      // const width = head.getUint32(6 * size, littleEndian)
      // const height = head.getUint32(7 * size, littleEndian)
      // this.numberOfFaces = head.getUint32(10 * size, littleEndian)
      // this.numberOfMipmapLevels = Math.max(
      //   1,
      //   head.getUint32(11 * size, littleEndian),
      // )
      const bytesOfKeyValueData = head.getUint32(12 * size, littleEndian)

      let offset = 12 + 13 * 4 + bytesOfKeyValueData
      const levelSize = new Int32Array(arrayBuffer, offset, 1)[0]
      offset += 4 // levelSize field
      bytes = new Uint8Array(arrayBuffer, offset, levelSize)
    } else {
      const blob = await fetchLayer(src, response => response.blob())
      const objectUrl = URL.createObjectURL(blob)
      try {
        bytes = await new Promise((resolve, reject) => {
          const img = new Image()
          const cleanup = () => { img.onload = null; img.onerror = null; signal.removeEventListener('abort', abort) }
          const abort = () => { cleanup(); img.src = ''; reject(signal.reason) }
          img.onload = () => { cleanup(); resolve(img) }
          img.onerror = () => { cleanup(); reject(new Error('Failed to load image')) }
          signal.addEventListener('abort', abort, { once: true })
          if (signal.aborted) abort()
          else img.src = objectUrl
        })
      } finally { URL.revokeObjectURL(objectUrl) }
    }
    if (this.disposed || signal.aborted) throw signal.reason ?? new Error('Loader disposed')

    this.loadedIndex++
    this.dispatchEvent(
      new LoaderEvent('mediaLayerLoaded', {
        bytes,
        versionIndex,
        layerIndex,
        type,
        isCompressed: isDds,
      }),
    )

    this.sharedLoadedMediaVersionLayersData[versionIndex].data[layerIndex] = 2

    onLoad?.()

    } catch (error) {
      data[layerIndex] = 0
      if (!this.disposed) {
        this.failedLayers.add(key)
        this.dispatchEvent(new LoaderEvent('mediaLayerError', { versionIndex, layerIndex, error }))
      }
    } finally {
      if (acquired) this.releaseMedia()
      this.loadingMediaLayers--
      if (!this.disposed) this.checkFinish()
    }
  }

  dispose() {
    this.disposed = true
    this.controller.abort()
    for (const queued of this.mediaQueue.splice(0)) queued.reject(this.controller.signal.reason)
    this.failedLayers.clear()
  }

  checkFinish() {
    if (this.loadingMediaLayers === 0) {
      this.dispatchEvent(new LoaderEvent('idle'))
    }
  }

  requestMediaLayerLoad(versionIndex, layers) {
    layers.forEach((layerIndex) => {
      if (
        this.sharedLoadedMediaVersionLayersData[versionIndex].data[
          layerIndex
        ] === 0
      ) {
        void this.loadMediaLayer(versionIndex, layerIndex)
      }
    })
  }

  load(src, onLoad) {
    let mediaElement
    let loadEventName
    if (src.endsWith('.mp4')) {
      loadEventName = 'onplay'
      mediaElement = document.createElement('video')
      mediaElement.autoplay = true
      mediaElement.loop = true
      mediaElement.muted = true
      mediaElement.playsInline = true
      mediaElement.crossOrigin = 'anonymous'
      mediaElement.src = src
      void mediaElement.play()
    } else {
      loadEventName = 'onload'
      mediaElement = new Image()
      mediaElement.src = src
      mediaElement.crossOrigin = 'anonymous'
    }

    mediaElement[loadEventName] = () => {
      this.dispatchEvent(new LoaderEvent('loaded', mediaElement))
      onLoad?.(mediaElement)
    }
  }
}

import BaseScene from './voroforce/display/scene/base-scene.js'
import { readPixelsAsync } from './voroforce/display/scene/utils/read-pixels-async.js'
import { store } from './app/store'

// Normal Float32 IDs avoid drivers flushing bit-packed subnormal IDs to zero.
// The matching shader substitutions are applied by the local Vite plugin.
BaseScene.prototype.getPositionCellIndices = async function (position) {
  const rt = this.getPositionRenderTarget()
  if (!rt) return
  const gl = this.gl
  const previousRead = gl.getParameter(gl.READ_FRAMEBUFFER_BINDING)
  const previousDraw = gl.getParameter(gl.DRAW_FRAMEBUFFER_BINDING)
  gl.bindFramebuffer(gl.READ_FRAMEBUFFER, rt.buffer)
  if (rt.textures.length > 1) gl.readBuffer(gl.COLOR_ATTACHMENT0 + this.getPositionRenderTargetColorTexture(rt))
  const data = new Float32Array(4)
  const read = readPixelsAsync(gl,
    Math.max(0, Math.min(rt.width - 1, Math.floor(position.x * rt.width / this.dimensions.width))),
    Math.max(0, Math.min(rt.height - 1, Math.floor(rt.height - position.y * rt.height / this.dimensions.height))),
    1, 1, data, gl.RGBA, gl.FLOAT)
  gl.bindFramebuffer(gl.READ_FRAMEBUFFER, previousRead)
  gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, previousDraw)
  await read
  if (data[0] >= 1) return Array.from(data, value => value - 1)
}

document.documentElement.dataset.localWebglIndices = 'numeric-float'

if (new URLSearchParams(location.search).has('localDiagnostics')) {
  const output = document.createElement('pre')
  output.id = 'local-diagnostics'
  output.style.cssText = 'position:fixed;bottom:10px;left:10px;z-index:100;background:#111d;color:white;font:10px monospace;padding:10px;max-width:420px;pointer-events:none;white-space:pre-wrap'
  document.body.append(output)
  const metrics = { moduleMs: Math.round(performance.now()), frames: 0, firstReadyMs: null, mediaPreloadedMs: null }
  let last = 0
  const intervals = []
  store.subscribe(state => state.voroforce, engine => {
    if (!engine) return
    metrics.engineMs = Math.round(performance.now())
    engine.ticker.addEventListener('tick', () => {
      const now = performance.now(), state = store.getState()
      if (last) intervals.push(now - last)
      if (intervals.length > 300) intervals.shift()
      last = now; metrics.frames++
      if (state.voroforceMediaPreloaded && metrics.mediaPreloadedMs === null) metrics.mediaPreloadedMs = Math.round(now)
      if (state.mode === 0 && state.film && engine.displayWarmedUp && metrics.firstReadyMs === null) metrics.firstReadyMs = Math.round(now)
      if (metrics.frames % 30) return
      const sorted = [...intervals].sort((a, b) => a - b)
      const media = performance.getEntriesByType('resource').filter(entry => entry.name.includes('ntw-assets.port80.ch/media/')).map(entry => ({ url: entry.name, transferSize: entry.transferSize, encodedBodySize: entry.encodedBodySize }))
      output.textContent = JSON.stringify({ ...metrics, cells: engine.cells.length, mode: state.mode, film: state.film?.title, focused: engine.cells.focusedIndex, workers: engine.simulation.workers?.length, isolated: crossOriginIsolated, medianMs: sorted[Math.floor(sorted.length * .5)], p95Ms: sorted[Math.floor(sorted.length * .95)], glError: engine.display.scene.gl.getError(), mediaRequests: media.length, media: media.slice(0, 12) }, null, 2)
    })
  })
}

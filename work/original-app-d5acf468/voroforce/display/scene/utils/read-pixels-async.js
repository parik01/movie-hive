const clientWaitAsync = (gl, sync, flags = 0, intervalMs = 10, timeoutMs = 1000) => {
  const deadline = performance.now() + timeoutMs
  return new Promise(resolve => {
    const check = () => {
      if (gl.isContextLost() || performance.now() >= deadline) {
        resolve(false)
        return
      }
      const res = gl.clientWaitSync(sync, flags, 0)
      if (res === gl.WAIT_FAILED) {
        resolve(false)
        return
      }
      if (res === gl.TIMEOUT_EXPIRED) {
        setTimeout(check, intervalMs)
        return
      }
      resolve(true)
    }
    check()
  })
}

export const readPixelsAsync = async (
  gl,
  x,
  y,
  width,
  height,
  buffer,
  format = gl.RGBA,
  type = gl.UNSIGNED_BYTE,
) => {
  if (gl.isContextLost()) return null
  const packBuffer = gl.createBuffer()
  if (!packBuffer) return null
  let sync
  try {
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, packBuffer)
    gl.bufferData(gl.PIXEL_PACK_BUFFER, buffer.byteLength, gl.STREAM_READ)
    gl.readPixels(x, y, width, height, format, type, 0)
    sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)
    // Don't leave a PIXEL_PACK_BUFFER bound while waiting for the GPU.
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null)
    if (!sync) return null
    gl.flush()
    if (!await clientWaitAsync(gl, sync)) return null
    if (gl.isContextLost()) return null
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, packBuffer)
    gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, buffer)
    return buffer
  } finally {
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null)
    if (sync) gl.deleteSync(sync)
    gl.deleteBuffer(packBuffer)
  }
}

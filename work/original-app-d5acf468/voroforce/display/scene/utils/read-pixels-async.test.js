import { afterEach, describe, expect, it, vi } from 'vitest'
import { readPixelsAsync } from './read-pixels-async'

function context(mode) {
  return {
    RGBA: 1, UNSIGNED_BYTE: 2, PIXEL_PACK_BUFFER: 3, STREAM_READ: 4,
    SYNC_GPU_COMMANDS_COMPLETE: 5, WAIT_FAILED: 6, TIMEOUT_EXPIRED: 7,
    isContextLost: () => mode === 'lost',
    createBuffer: vi.fn(() => ({})), bindBuffer: vi.fn(), bufferData: vi.fn(),
    readPixels: vi.fn(), fenceSync: vi.fn(() => mode === 'noFence' ? null : {}),
    flush: vi.fn(), clientWaitSync: vi.fn(() => mode === 'failed' ? 6 : mode === 'timeout' ? 7 : 8),
    getBufferSubData: vi.fn(), deleteSync: vi.fn(), deleteBuffer: vi.fn(),
  }
}
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks() })

describe('GPU readback lifetime', () => {
  it.each(['ok', 'noFence', 'failed', 'lost'])('releases resources: %s', async mode => {
    const gl = context(mode)
    const buffer = new Uint8Array(4)
    expect(await readPixelsAsync(gl, 0, 0, 1, 1, buffer)).toBe(mode === 'ok' ? buffer : null)
    expect(gl.deleteBuffer).toHaveBeenCalledTimes(mode === 'lost' ? 0 : 1)
    expect(gl.deleteSync).toHaveBeenCalledTimes(mode === 'ok' || mode === 'failed' ? 1 : 0)
    if (mode !== 'lost') expect(gl.bindBuffer).toHaveBeenLastCalledWith(gl.PIXEL_PACK_BUFFER, null)
  })

  it('times out an unfinished readback and frees both handles', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    let now = 0
    vi.spyOn(performance, 'now').mockImplementation(() => now)
    const gl = context('timeout')
    const pending = readPixelsAsync(gl, 0, 0, 1, 1, new Uint8Array(4))
    now = 1000
    await vi.advanceTimersByTimeAsync(10)
    expect(await pending).toBeNull()
    expect(gl.deleteBuffer).toHaveBeenCalledTimes(1)
    expect(gl.deleteSync).toHaveBeenCalledTimes(1)
  })
})

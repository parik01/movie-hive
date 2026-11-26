type Pending<V> = { controller: AbortController; promise: Promise<V>; consumers: number }

// Coalesce only identical active requests. Each subscriber owns its cancellation;
// the transport is aborted only after the last subscriber leaves.
export function createSharedCatalogRequest<K, V>(onSuccess?: (key: K, value: V) => void) {
  const pending = new Map<K, Pending<V>>()
  return async function load(key: K, start: (signal: AbortSignal) => Promise<V>, signal?: AbortSignal): Promise<V> {
    signal?.throwIfAborted()
    let request = pending.get(key)
    if (!request) {
      const controller = new AbortController()
      const fresh: Pending<V> = { controller, promise: start(controller.signal), consumers: 0 }
      pending.set(key, fresh)
      void fresh.promise.then(value => {
        if (pending.get(key) !== fresh) return
        pending.delete(key)
        onSuccess?.(key, value)
      }, () => {
        if (pending.get(key) === fresh) pending.delete(key)
      })
      request = fresh
    }
    const active = request
    active.consumers++
    return new Promise<V>((resolve, reject) => {
      let done = false
      const release = () => {
        if (done) return false
        done = true
        signal?.removeEventListener('abort', abort)
        active.consumers--
        if (active.consumers === 0 && pending.get(key) === active) {
          pending.delete(key)
          active.controller.abort()
        }
        return true
      }
      const abort = () => { if (release()) reject(signal!.reason) }
      signal?.addEventListener('abort', abort, { once: true })
      if (signal?.aborted) abort()
      void active.promise.then(value => { if (release()) resolve(value) }, error => { if (release()) reject(error) })
    })
  }
}

import type { IncomingMessage, ServerResponse } from 'node:http'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'

const assets = 'https://ntw-assets.port80.ch'
const poster = /^\/poster-image\/((?:w92|w154|w185|w342|w500|w780|w1280|w300_and_h450_bestv2)\/[A-Za-z0-9_-]+\.(?:jpg|jpeg|png|webp))$/

/** Fixed public hosts only. Visitor cookies and tokens are never forwarded. */
export function createUpstream(localize: (body: string) => string, load: typeof fetch = fetch) {
  return async (request: IncomingMessage, response: ServerResponse, next: () => void) => {
    const { pathname } = new URL(request.url ?? '/', 'http://localhost')
    const image = poster.exec(pathname)?.[1]
    const localized = /^\/original-localized(\/json\/[\w./-]+)$/.exec(pathname)?.[1]
    const original = /^\/original-assets(\/(?:media|json)\/[\w./-]+)$/.exec(pathname)?.[1]
    const target = image ? `https://image.tmdb.org/t/p/${image}` : localized ? assets + localized : original ? assets + original : undefined
    if (!target || pathname.includes('..')) return next()
    if (request.method !== 'GET' && request.method !== 'HEAD') return void response.writeHead(405).end()
    try {
      const upstream = await load(target, { redirect: 'error', signal: AbortSignal.timeout(20_000) })
      if (!upstream.ok) return void response.writeHead(upstream.status === 404 ? 404 : 502, { 'Cache-Control': 'no-store' }).end()
      if (localized) {
        const body = localize(await upstream.text())
        return void response.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-cache' }).end(body)
      }
      const length = upstream.headers.get('content-length')
      response.writeHead(200, {
        'Content-Type': upstream.headers.get('content-type') ?? 'application/octet-stream',
        'Cache-Control': image ? 'public, max-age=604800' : 'public, max-age=14400',
        ...(length && !upstream.headers.get('content-encoding') && { 'Content-Length': length }),
      })
      if (request.method === 'HEAD' || !upstream.body) return void response.end()
      await pipeline(Readable.fromWeb(upstream.body as Parameters<typeof Readable.fromWeb>[0]), response)
    } catch {
      if (!response.headersSent) response.writeHead(502, { 'Cache-Control': 'no-store' }).end()
      else response.destroy()
    }
  }
}

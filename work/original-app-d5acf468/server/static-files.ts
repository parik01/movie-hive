import { createReadStream, statSync } from 'node:fs'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { extname, join, normalize, sep } from 'node:path'

const types: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.webp': 'image/webp', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml', '.webmanifest': 'application/manifest+json', '.wasm': 'application/wasm',
}

/** Serves the built site; page addresses fall back to index.html, missing files do not. */
export function serveStatic(root: string) {
  return (request: IncomingMessage, response: ServerResponse) => {
    if (request.method !== 'GET' && request.method !== 'HEAD') return void response.writeHead(405, { Allow: 'GET, HEAD' }).end()
    let path: string
    try { path = normalize(decodeURIComponent(new URL(request.url ?? '/', 'http://localhost').pathname)) }
    catch { return void response.writeHead(400).end() }
    if (path.includes('\0')) return void response.writeHead(400).end()
    let file = join(root, path)
    if (file !== root && !file.startsWith(root + sep)) return void response.writeHead(403).end()
    const info = (name: string) => { try { const stat = statSync(name); return stat.isFile() ? stat : undefined } catch { return undefined } }
    let stat = info(file)
    if (!stat) {
      if (extname(path)) return void response.writeHead(404, { 'Cache-Control': 'no-store' }).end()
      file = join(root, 'index.html')
      stat = info(file)
      if (!stat) return void response.writeHead(503).end('Build is missing')
    }
    const immutable = /^\/(assets\/.+-[\w-]{8}\.\w+|hive-static\/[a-f0-9]{20}\/.+)$/.test(path)
    const etag = `"${stat.size.toString(36)}-${Math.trunc(stat.mtimeMs).toString(36)}"`
    const headers = {
      'Content-Type': types[extname(file)] ?? 'application/octet-stream', ETag: etag,
      'Cache-Control': immutable ? 'public, max-age=31536000, immutable' : 'no-cache',
    }
    if (request.headers['if-none-match'] === etag) return void response.writeHead(304, headers).end()
    response.writeHead(200, { ...headers, 'Content-Length': stat.size })
    if (request.method === 'HEAD') return void response.end()
    createReadStream(file).on('error', () => response.destroy()).pipe(response)
  }
}

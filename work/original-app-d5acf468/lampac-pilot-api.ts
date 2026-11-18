import type { IncomingMessage, ServerResponse } from 'node:http'

const endpoint = '/api/playback/interstellar'
const lampac = 'http://127.0.0.1:19118'

export async function lampacPilotApi(request: IncomingMessage, response: ServerResponse, next: () => void) {
  if (request.url !== endpoint || request.method !== 'GET') return next()

  response.setHeader('Content-Type', 'application/json; charset=utf-8')
  response.setHeader('Cache-Control', 'no-store')

  try {
    const query = new URLSearchParams({
      id: '157336', tmdb_id: '157336', imdb_id: 'tt0816692',
      title: 'Interstellar', original_title: 'Interstellar', original_language: 'en',
      year: '2014', source: 'tmdb', serial: '0', rjson: 'true',
    })
    const upstream = await fetch(`${lampac}/lite/vkmovie?${query}`, {
      redirect: 'error', signal: AbortSignal.timeout(10_000),
    })
    if (!upstream.ok) throw new Error('Playback lookup failed')

    const result = await upstream.json() as { type?: string; data?: { method?: string; quality?: Record<string, string> }[] }
    const movie = result.type === 'movie' && result.data?.find(item => item.method === 'play' && item.quality)
    const sources = Object.entries(movie ? movie.quality ?? {} : {}).flatMap(([label, value]) => {
      const url = URL.canParse(value) ? new URL(value) : undefined
      if (!/^[1-9]\d{2,3}p$/.test(label) || url?.origin !== lampac || !url.pathname.startsWith('/proxy/')) return []
      return [{ label, url: url.href }]
    }).sort((a, b) => Number.parseInt(b.label) - Number.parseInt(a.label))
    if (!sources.length) throw new Error('No compatible source')

    response.end(JSON.stringify({ sources }))
  } catch {
    response.statusCode = 503
    response.end(JSON.stringify({ error: 'Источник видео сейчас недоступен.' }))
  }
}

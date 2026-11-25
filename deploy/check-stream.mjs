const api = await fetch('http://127.0.0.1:4189/api/playback?id=157336&provider=collaps', { signal: AbortSignal.timeout(25000) })
const result = await api.json()
if (!result.sources?.length) {
  console.log(JSON.stringify({ lookupStatus: api.status, error: result.error }))
  process.exitCode = 1
} else {
  const stream = await fetch(new URL(result.sources[0].url, 'http://127.0.0.1:4189'), {
    headers: { Range: 'bytes=0-1023' }, signal: AbortSignal.timeout(15000),
  })
  console.log(JSON.stringify({ status: stream.status, contentType: stream.headers.get('content-type'), contentRange: !!stream.headers.get('content-range') }))
  await stream.body?.cancel()
  if (stream.status !== 206 && !(stream.ok && stream.headers.get('content-type')?.includes('mpegurl'))) process.exitCode = 1
}

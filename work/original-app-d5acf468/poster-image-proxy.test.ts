import {afterEach,expect,it,vi} from 'vitest'
import handler,{posterImageTarget} from '../../api/poster-image'
afterEach(()=>vi.unstubAllGlobals())
it('accepts only fixed TMDB artwork paths and approved dimensions',()=>{
  expect(posterImageTarget('/poster-image/w185/a_B-22.jpg')).toBe('https://image.tmdb.org/t/p/w185/a_B-22.jpg')
  expect(posterImageTarget('/api/poster-image?size=w342&file=a.jpg')).toBe('https://image.tmdb.org/t/p/w342/a.jpg')
  for(const path of ['/api/poster-image?size=original&file=a.jpg','/api/poster-image?size=w185&file=https://example.com/a.jpg','/api/poster-image?size=w185&file=..%2Fa.jpg','/api/poster-image?size=w185&file=a.jpg&file=b.jpg'])expect(posterImageTarget(path)).toBeUndefined()
})
async function run(url:string){
  const req={url,method:'GET',headers:{cookie:'private',authorization:'private'}}
  let status=0,headers:Record<string,string>={},body:unknown
  const res={writeHead(s:number,h:Record<string,string>){status=s;headers=h},end(value:unknown){body=value}}
  await handler(req as Parameters<typeof handler>[0],res as unknown as Parameters<typeof handler>[1])
  return {status,headers,body}
}
it('returns image bytes from the same origin with public caching and no client credentials',async()=>{
  const fetch=vi.fn(async()=>new Response(new Uint8Array([255,216,255,217]),{headers:{'Content-Type':'image/jpeg'}}))
  vi.stubGlobal('fetch',fetch)
  const result=await run('/poster-image/w185/a.jpg')
  expect(result.status).toBe(200)
  expect(result.headers['Content-Type']).toBe('image/jpeg')
  expect(result.headers['Vercel-CDN-Cache-Control']).toContain('s-maxage=604800')
  expect(Buffer.from(result.body as Uint8Array).toString('hex')).toBe('ffd8ffd9')
  expect(fetch).toHaveBeenCalledWith('https://image.tmdb.org/t/p/w185/a.jpg',expect.objectContaining({headers:{Accept:'image/jpeg,image/png,image/webp'},redirect:'error'}))
})
it('rejects HTML and invalid requests without caching errors',async()=>{
  const fetch=vi.fn(async()=>new Response('<html>',{headers:{'Content-Type':'text/html'}}))
  vi.stubGlobal('fetch',fetch)
  expect((await run('/poster-image/w185/a.jpg')).status).toBe(502)
  expect((await run('/poster-image/w185/a.jpg')).headers['Cache-Control']).toBe('no-store')
  expect((await run('/api/poster-image?size=w185&file=https://other.test/x.jpg')).status).toBe(400)
  expect(fetch).toHaveBeenCalledTimes(2)
})

import type { IncomingMessage, ServerResponse } from 'node:http'

const sizes=new Set(['w92','w154','w185','w342','w500','w780','w1280','w300_and_h450_bestv2'])
const filename=/^[A-Za-z0-9_-]{1,180}\.(?:jpg|jpeg|png|webp)$/
const imageTypes=new Set(['image/jpeg','image/png','image/webp'])
const maxBytes=8*1024*1024
export function posterImageTarget(requestUrl:string){
  const u=new URL(requestUrl,'http://localhost')
  const path=/^\/poster-image\/([^/]+)\/([^/]+)$/.exec(u.pathname)
  if(u.searchParams.getAll('size').length>1||u.searchParams.getAll('file').length>1)return
  const size=u.searchParams.get('size')??path?.[1],file=u.searchParams.get('file')??path?.[2]
  if(!size||!file||!sizes.has(size)||!filename.test(file))return
  return 'https://image.tmdb.org/t/p/'+size+'/'+file
}
async function limitedBody(response:Response){
  const reader=response.body?.getReader()
  if(!reader)throw Error('Missing image')
  const parts:Uint8Array[]=[];let total=0
  try{
    while(true){
      const {done,value}=await reader.read()
      if(done)break
      if(value){total+=value.byteLength;if(total>maxBytes)throw Error('Image too large');parts.push(value)}
    }
  }finally{if(total>maxBytes)await reader.cancel().catch(()=>{});reader.releaseLock()}
  if(!total)throw Error('Empty image')
  return Buffer.concat(parts)
}
export default async function handler(req:IncomingMessage,res:ServerResponse){
  const method=req.method??'GET'
  const target=posterImageTarget(req.url??'/')
  const fail=(status:number)=>{res.writeHead(status,{'Cache-Control':'no-store','Content-Type':'text/plain; charset=utf-8'});res.end('Artwork temporarily unavailable')}
  if(!['GET','HEAD'].includes(method)){fail(405);return}
  if(!target){fail(400);return}
  try{
    // Do not forward any client headers, credentials, cookies, or arbitrary URLs.
    const response=await fetch(target,{method,headers:{Accept:'image/jpeg,image/png,image/webp'},redirect:'error',signal:AbortSignal.timeout(9000)})
    const type=response.headers.get('content-type')?.split(';')[0]?.toLowerCase()??''
    const length=Number(response.headers.get('content-length'))
    if(!response.ok||!imageTypes.has(type)||length>maxBytes){fail(response.status===404?404:502);return}
    const body=method==='HEAD'?undefined:await limitedBody(response)
    res.writeHead(200,{
      'Content-Type':type, ...(body&&{'Content-Length':String(body.length)}),
      'Cache-Control':'public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400',
      'Vercel-CDN-Cache-Control':'public, s-maxage=604800, stale-while-revalidate=86400',
      'Cross-Origin-Resource-Policy':'same-origin','X-Content-Type-Options':'nosniff'
    });res.end(body)
  }catch{fail(502)}
}

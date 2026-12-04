import type { IncomingMessage, ServerResponse } from 'node:http'
import { resolve, sep } from 'node:path'
import { pathToFileURL } from 'node:url'
type Snapshot = {localCatalog:unknown[];collectionByFilm:Record<string,number>;hiveOnly:unknown[]}
type CreateCatalogApi=(catalog:unknown[],collectionByFilm:Record<string,number>,hiveOnly:unknown[])=>(req:IncomingMessage,res:ServerResponse,next:()=>void)=>void
type LoadCatalogData=(root:URL)=>Snapshot
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'

// Read-only catalog metadata snapshot for all deployments. Playback, accounts and rooms remain on the existing VPS.
const upstream = 'https://lampac.48-102-181-54.sslip.io/movie-hive-api'
const allowed = new Set(['','item','lookup','episodes','series','similar','import-match','random','random/genres','preview','game-pool','poster','library-aliases'])
let catalog: ReturnType<CreateCatalogApi> | undefined

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  const url = new URL(req.url ?? '/', 'http://localhost')
  const path = url.searchParams.get('__catalog_path') ?? (url.pathname === '/api/catalog' ? '' : url.pathname.replace(/^\/api\/catalog\//, ''))
  const route = path === 'root' || path === '/api/catalog-preview' ? '' : path
  if (!allowed.has(route) || !['GET','POST'].includes(req.method ?? '')) {
    res.writeHead(404, {'Content-Type':'application/json'}); res.end(JSON.stringify({error:'Unknown catalog route'})); return
  }
  url.searchParams.delete('__catalog_path')
  req.url = '/api/catalog' + (route ? '/' + route : '') + url.search
  // Serve the same versioned read-only catalog in preview and production.
  // Fall back to the VPS if the bundled snapshot cannot initialize.
  {
    try {
      if (!catalog) {
        // Load the bundled CommonJS engine inside the guarded block, not at module startup.
        const { loadCatalogData, createCatalogApi } = createRequire(resolve(process.cwd(), 'api/catalog-preview.js'))('../work/catalog-runtime/catalog.cjs') as { loadCatalogData: LoadCatalogData; createCatalogApi: CreateCatalogApi }
        let data: ReturnType<LoadCatalogData>
        try { data = JSON.parse(readFileSync(resolve(process.cwd(),'work/catalog-runtime/snapshot.json'),'utf8')) } catch { data=loadCatalogData(pathToFileURL(resolve(process.cwd(),'work') + sep)) }
        catalog = createCatalogApi(data.localCatalog, data.collectionByFilm, data.hiveOnly)
      }
    } catch (error) {
      console.error('Catalog snapshot unavailable:', error instanceof Error ? error.message : 'unknown error')
    }
    if (catalog) {
      res.setHeader('X-Movie-Hive-Catalog','catalog-snapshot-v2')
      catalog(req,res,()=>{res.writeHead(404);res.end()})
      return
    }
  }
  // The legacy server interprets POST bodies as exclusions, not personal inclusions.
  if (url.searchParams.get('selection') === 'personal' || ['cartoonChannel','cartoonStudio','cartoonChildhood'].some(key=>url.searchParams.has(key)) || [url.searchParams.get('genre'),...url.searchParams.getAll('genres')].some(g=>g?.startsWith('cg-'))) { res.writeHead(503,{'Content-Type':'application/json','Cache-Control':'private, no-store'});res.end(JSON.stringify({error:'Personal catalog unavailable'}));return }
  // If the isolated snapshot cannot start, preserve the existing API behavior.
  try {
    let body: Buffer | undefined
    if(req.method==='POST'){
      const chunks: Buffer[] = []; let size=0
      for await (const value of req) { const chunk=Buffer.from(value); size+=chunk.length; if(size>256000){res.writeHead(413);res.end();return} chunks.push(chunk) }
      body=Buffer.concat(chunks)
    }
    const response=await fetch(upstream+req.url.replace(/^\/api/,''),{method:req.method,body:body?new Uint8Array(body):undefined,headers:body?{'Content-Type':'application/json'}:{},signal:AbortSignal.timeout(15000)})
    res.writeHead(response.status,{'Content-Type':response.headers.get('content-type')??'application/json','Cache-Control':'private, no-store','X-Movie-Hive-Catalog':'legacy-vps'})
    res.end(Buffer.from(await response.arrayBuffer()))
  } catch {
    res.writeHead(502,{'Content-Type':'application/json'});res.end(JSON.stringify({error:'Catalog unavailable'}))
  }
}

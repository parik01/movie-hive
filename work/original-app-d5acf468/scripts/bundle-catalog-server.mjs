import { build } from 'esbuild'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'
import { createServer } from 'node:http'
import assert from 'node:assert/strict'
const app = new URL('../', import.meta.url)
const target = new URL('../../catalog-runtime/catalog.cjs', import.meta.url)
await build({
  absWorkingDir: fileURLToPath(app),
  stdin: { contents: "export { loadCatalogData } from './catalog-data'; export { createCatalogApi } from './catalog-api';", resolveDir: fileURLToPath(app), loader: 'ts' },
  outfile: fileURLToPath(target), bundle: true, platform: 'node', format: 'cjs', target: 'node20',
  define: { 'import.meta.env': '{}' },
  logLevel: 'info'
})
// Exercise the actual deploy artifact, not Vite's development middleware.
const { loadCatalogData, createCatalogApi } = createRequire(import.meta.url)(fileURLToPath(target))
const data = loadCatalogData(new URL('../../', import.meta.url))
const api = createCatalogApi(data.localCatalog, data.collectionByFilm, data.hiveOnly)
const server = createServer((req,res) => api(req,res,()=>{res.writeHead(404);res.end()}))
await new Promise(resolve => server.listen(0,'127.0.0.1',resolve))
try {
  const base = 'http://127.0.0.1:'+server.address().port
  for (const kind of ['all','movie','tv']) for (const sort of ['default','popular','rating']) {
    const res = await fetch(base+'/api/catalog?kind='+kind+'&page=1&sort='+sort)
    assert.equal(res.status,200)
    const json = await res.json()
    assert.ok(json.items.length>0,kind+' '+sort+' returned no cards')
    console.log('Catalog smoke:',kind,sort,json.total,json.items.length)
  }
} finally { await new Promise(resolve=>server.close(resolve)) }

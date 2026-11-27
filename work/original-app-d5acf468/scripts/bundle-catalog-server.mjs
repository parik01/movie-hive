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
  const defaults = new Map()
  for (const kind of ['all','movie','tv']) for (const sort of ['default','popular','rating','newest']) {
    const res = await fetch(base+'/api/catalog?kind='+kind+'&page=1&sort='+sort)
    assert.equal(res.status,200)
    const json = await res.json()
    assert.ok(json.items.length>0,kind+' '+sort+' returned no cards')
    if (sort === 'default' || sort === 'newest') {
      const key = item => String(item.release_year || 0).padStart(4,'0') + ':' + (item.release_date || '')
      assert.ok(json.items.every((item,i,items)=>i===0 || key(items[i-1])>=key(item)), 'newest order')
      if (sort === 'default') defaults.set(kind,json.items.map(item=>item.id))
      else assert.deepEqual(json.items.map(item=>item.id),defaults.get(kind),'default must equal newest')
    }
    if (kind !== 'all' && sort === 'popular') {
      const recent = json.items.filter(item=>Number(item.release_year)>=new Date().getUTCFullYear()-2).length
      assert.ok(recent>=16,kind+' '+sort+' has too few current titles: '+recent)
    }
    console.log('Catalog smoke:',kind,sort,json.total,json.items.length,json.items.slice(0,5).map(item=>item.title+' ('+item.release_year+')').join(', '))
  }
} finally { await new Promise(resolve=>server.close(resolve)) }

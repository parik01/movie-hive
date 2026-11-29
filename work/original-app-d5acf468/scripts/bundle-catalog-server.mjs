import { build } from 'esbuild'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'
import { createServer } from 'node:http'
import { writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const app = new URL('../', import.meta.url)
const target = new URL('../../catalog-runtime/catalog.cjs', import.meta.url)
await build({
  absWorkingDir: fileURLToPath(app),
  stdin: { contents: "export { loadCatalogData } from './catalog-data'; export { createCatalogApi } from './catalog-api'; export { curatedFranchises, curatedFranchiseIds } from './app/cmps/views/film/view/curated-franchises';", resolveDir: fileURLToPath(app), loader: 'ts' },
  outfile: fileURLToPath(target), bundle: true, platform: 'node', format: 'cjs', target: 'node20',
  define: { 'import.meta.env': '{}' },
  logLevel: 'info'
})
// Exercise the actual deploy artifact, not Vite's development middleware.
const { loadCatalogData, createCatalogApi, curatedFranchises, curatedFranchiseIds } = createRequire(import.meta.url)(fileURLToPath(target))
const data = loadCatalogData(new URL('../../', import.meta.url))
// Build the merged snapshot once, instead of reparsing and reconciling many files on cold starts.
writeFileSync(new URL('../../catalog-runtime/snapshot.json',import.meta.url),JSON.stringify({localCatalog:data.localCatalog,collectionByFilm:data.collectionByFilm,hiveOnly:data.hiveOnly}))
const api = createCatalogApi(data.localCatalog, data.collectionByFilm, data.hiveOnly)
const rawMovies = data.localCatalog.filter(f=>f.kind==='movie' && f.tmdb_type!=='tv').length
const server = createServer((req,res) => api(req,res,()=>{res.writeHead(404);res.end()}))
await new Promise(resolve => server.listen(0,'127.0.0.1',resolve))
try {
  const base = 'http://127.0.0.1:'+server.address().port
  for (const kind of ['all','movie','tv']) for (const sort of ['default','popular','rating','newest']) {
    const res = await fetch(base+'/api/catalog?kind='+kind+'&page=1&sort='+sort)
    assert.equal(res.status,200)
    const json = await res.json()
    assert.ok(json.items.length>0,kind+' '+sort+' returned no cards')
    if (sort === 'newest') {
      const key = item => String(item.release_year || 0).padStart(4,'0') + ':' + (item.release_date || '')
      assert.ok(json.items.every((item,i,items)=>i===0 || key(items[i-1])>=key(item)), 'newest order')

    }
    if (kind === 'movie') {
      const classics=new Set([539,389,426,12493,311,62,935,567,213,37247,433,872,239,1092,118,654,947,1955,422,5156])
      assert.ok(json.items.every(item=>!(Number(item.release_year)>0 && Number(item.release_year)<1970)||classics.has(item.id)||curatedFranchiseIds.has(item.id)),'old films leaked into curated listing')
      assert.ok(json.items.every(item=>curatedFranchiseIds.has(item.id)||classics.has(item.id)&&Number(item.release_year)<1970||Number(item.vote_count)>=Math.max(150,Number(item.release_year)>=1970&&Number(item.release_year)<1980?2000:0,/[А-Яа-яЁё]/.test(item.title)?0:500,String(item.genres||'').split(/,\\s*/).includes('Documentary')?300:0)),'low-evidence films leaked into listing')
      if (sort==='default') console.log('Movie curation:',JSON.stringify({before:rawMovies,after:json.total,hidden:rawMovies-json.total}))
    }
    if (kind === 'movie' && sort === 'default') {
      const recognized = json.items.slice(0,16).filter(item=>Number(item.vote_count)>=150).length
      assert.ok(recognized>=10,'default movie selection lacks audience evidence: '+recognized)
      assert.ok(json.items.slice(0,16).every(item=>Number(item.release_year)>=new Date().getUTCFullYear()-2),'old films in first 16 current movies')
    }
    console.log('Catalog smoke:',kind,sort,json.total,json.items.length,json.items.slice(0,5).map(item=>item.title+' ('+item.release_year+')').join(', '))
  }
  for(const group of curatedFranchises){
    const known=data.localCatalog.filter(f=>group.ids.includes(f.id)&&f.tmdb_type!=='tv')
    const missing=group.ids.filter(id=>!known.some(f=>f.id===id))
    assert.equal(missing.length,0,group.title+' missing IDs: '+missing.join(','))
    const result=await (await fetch(base+'/api/catalog/item?id='+group.ids[0]+'&basic=1')).json()
    assert.equal(result.related.filter(f=>group.ids.includes(f.id)).length,group.ids.length-1,group.title+' incomplete links')
    console.log('Franchise audit:',group.title,known.length+'/'+group.ids.length,'posters:',known.filter(f=>f.poster_path||f.poster_url).length)
  }
  for(const id of [951491,695721,1687,871,1685,1688,1705,49018]){
    const item=data.localCatalog.find(f=>f.id===id)
    assert.ok(item,'missing protected film '+id)
    const q=await(await fetch(base+'/api/catalog?kind=movie&q='+encodeURIComponent(item.title))).json()
    assert.ok(q.items.some(f=>f.id===id),'protected film not searchable '+id)
  }
  const gamePoolResponse=await fetch(base+'/api/catalog/game-pool?kind=movie')
  assert.equal(gamePoolResponse.status,200)
  const gamePool=await gamePoolResponse.json()
  assert.ok(gamePool.length>=8&&gamePool.length<=1200,'local game candidate pool')
  assert.ok(gamePool.every(f=>f.tmdb_type==='movie'||f.kind==='movie'),'wrong game pool media type')
  console.log('Local game pool:',gamePool.length)
  const jojo=await(await fetch(base+'/api/catalog?kind=anime&q='+encodeURIComponent('ДжоДжо'))).json()
  const jojoExpected=[[-2014719,26],[-2020899,24],[-2026055,24],[-2031933,39],[-2037991,39],[-2048661,12],[-2051367,12],[-2053273,14],[-2061469,11],[-2033191,4]]
  for(const [id,count] of jojoExpected){
    assert.ok(jojo.items.some(item=>item.id===id),'missing JoJo catalog entry '+id)
    const eps=await(await fetch(base+'/api/catalog/episodes?id='+id)).json()
    assert.equal(eps.length,count,'JoJo episodes '+id)
  }
  console.log('JoJo individual entries:',jojoExpected.length,'main releases: 9, spin-off: 1')
  const naruto=await (await fetch(base+'/api/catalog?kind=anime&q='+encodeURIComponent('Наруто'))).json()
  const features=naruto.items.filter(item=>item.tmdb_type==='movie')
  assert.equal(features.length,11,'Naruto feature film coverage')
  assert.deepEqual(new Set(features.map(f=>Number(f.tmdb_id))),new Set([16907,16910,18861,20982,17581,36728,50723,75624,118406,317442,347201]))
  const basic=await (await fetch(base+'/api/catalog/item?id=-2000020&basic=1')).json()
  assert.equal(basic.film.title,'Наруто')
  console.log('Naruto feature films:',features.map(f=>f.title).join(' | '),'posters:',features.filter(f=>f.poster_path||f.poster_url).length)
} finally { await new Promise(resolve=>server.close(resolve)) }

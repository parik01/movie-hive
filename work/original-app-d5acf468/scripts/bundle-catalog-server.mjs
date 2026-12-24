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
  stdin: { contents: "export { loadCatalogData } from './catalog-data'; export { createCatalogApi } from './catalog-api'; export { curatedFranchises, curatedFranchiseIds } from './app/cmps/views/film/view/curated-franchises'; export { cinemaUniverses } from './app/cmps/views/film/view/cinema-universes';", resolveDir: fileURLToPath(app), loader: 'ts' },
  outfile: fileURLToPath(target), bundle: true, platform: 'node', format: 'cjs', target: 'node20',
  define: { 'import.meta.env': '{}' },
  logLevel: 'info'
})
// Exercise the actual deploy artifact, not Vite's development middleware.
const { loadCatalogData, createCatalogApi, curatedFranchises, curatedFranchiseIds, cinemaUniverses } = createRequire(import.meta.url)(fileURLToPath(target))
const data = loadCatalogData(new URL('../../', import.meta.url))
// Build the merged snapshot once, instead of reparsing and reconciling many files on cold starts.
writeFileSync(new URL('../../catalog-runtime/snapshot.json',import.meta.url),JSON.stringify({localCatalog:data.localCatalog,collectionByFilm:data.collectionByFilm,hiveOnly:data.hiveOnly}))
process.env.MOVIE_HIVE_BUILD_AUDIT='1'
const api = createCatalogApi(data.localCatalog, data.collectionByFilm, data.hiveOnly)
const rawMovies = data.localCatalog.filter(f=>f.kind==='movie' && f.tmdb_type!=='tv').length
const server = createServer((req,res) => api(req,res,()=>{res.writeHead(404);res.end()}))
await new Promise(resolve => server.listen(0,'127.0.0.1',resolve))
try {
  const base = 'http://127.0.0.1:'+server.address().port
  // Small public-only first pages bypass expensive catalog initialization on cold starts.
  const pages = {}
  for (const kind of ['all','movie','tv','cartoon','anime']) for (const sort of ['default','popular','rating','newest','oldest']) {
    const res=await fetch(base+'/api/catalog?kind='+kind+'&page=1&sort='+sort)
    assert.equal(res.status,200)
    pages[kind+':'+sort]=await res.json()
  }
  writeFileSync(new URL('../../catalog-runtime/first-pages.json',import.meta.url),JSON.stringify({createdAt:Date.now(),pages}))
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
  const knownPersonal=data.localCatalog.find(f=>f.kind==='movie'&&!f.catalog_duplicate_of&&f.id>0)
  assert.ok(knownPersonal)
  const personalResult=await(await fetch(base+'/api/catalog?kind=movie&selection=personal',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify([knownPersonal.id])})).json()
  assert.equal(personalResult.personalSelection,true)
  assert.equal(personalResult.total,1)
  assert.equal(personalResult.items[0].id,knownPersonal.id)
  const emptyPersonal=await(await fetch(base+'/api/catalog?kind=movie&selection=personal',{method:'POST',headers:{'Content-Type':'application/json'},body:'[]'})).json()
  assert.equal(emptyPersonal.total,0)
  console.log('Personal catalog selection: passed')
  const animation=await(await fetch(base+'/api/catalog?kind=cartoon')).json()
  assert.ok(animation.genres.every(g=>g.startsWith('cg-')),'cartoon genre leakage')
  assert.ok(animation.cartoonOptions.childhood>0,'empty childhood collection')
  for(const [key,expected] of [['cn','tt0760437'],['nick','tt0417299']]){
    const item=data.localCatalog.find(f=>f.imdb_id===expected&&!f.catalog_duplicate_of)
    const result=await(await fetch(base+'/api/catalog?kind=cartoon&cartoonChannel='+key+'&q='+encodeURIComponent(item.title))).json()
    assert.ok(result.items.some(f=>f.id===item.id),'missing channel title '+key)
  }
  const pixar=await(await fetch(base+'/api/catalog?kind=cartoon&cartoonStudio=pixar')).json()
  assert.ok(pixar.total>=5,'Pixar collection unexpectedly small')
  const childhood=await(await fetch(base+'/api/catalog?kind=cartoon&cartoonChildhood=1')).json()
  assert.ok(childhood.items.every(f=>Number(f.release_year)<=2015),'new release in childhood selection')
  for(const title of ['Смешарики','Фиксики','Лунтик и его друзья','Барбоскины','Детки из класса 402','Жизнь с Луи']){
    const result=await(await fetch(base+'/api/catalog?kind=cartoon&cartoonChildhood=1&q='+encodeURIComponent(title))).json()
    assert.ok(result.items.some(f=>f.title===title),'Missing childhood title '+title)
  }
  assert.ok(animation.cartoonOptions.studios.peterburg>=2,'empty Petersburg studio')
  assert.ok(animation.genres.includes('cg-childhood'))
  const childhoodGenre=await(await fetch(base+'/api/catalog?kind=cartoon&genres=cg-childhood')).json()
  assert.equal(childhoodGenre.total,childhood.total)
  for(const id of [15403,96826,724475]){
    const row=data.localCatalog.find(f=>f.id===id)
    assert.ok(row?.poster_path||row?.poster_url,'Missing Ben 10 movie poster '+id)
  }
  assert.ok(animation.cartoonOptions.channels.cn>=32,'Cartoon Network coverage regressed')
  assert.ok(animation.cartoonOptions.channels.jetix>=10,'Jetix coverage regressed')
  console.log('Animation filters:',JSON.stringify(animation.cartoonOptions))
  for(const group of curatedFranchises){
    const known=data.localCatalog.filter(f=>group.ids.includes(f.id)&&f.tmdb_type!=='tv')
    const missing=group.ids.filter(id=>!known.some(f=>f.id===id))
    assert.equal(missing.length,0,group.title+' missing IDs: '+missing.join(','))
    // Check reciprocal links from every installment, not only the first card.
    for(const id of group.ids){
      const response=await fetch(base+'/api/catalog/item?id='+id+'&basic=1')
      assert.ok(response.ok,group.title+' detail failed: '+id)
      const result=await response.json()
      assert.equal(result.film?.id,id,group.title+' missing detail: '+id)
      assert.deepEqual(result.related.map(f=>f.id),group.ids.filter(part=>part!==id),group.title+' wrong or incomplete links: '+id)
    }
    console.log('Franchise audit:',group.title,known.length+'/'+group.ids.length,'posters:',known.filter(f=>f.poster_path||f.poster_url).length)
  }
  // Regression: both Space Jam cards must expose the other film; aliases must find both.
  for(const [id,other,imdb] of [[2300,379686,'tt0117705'],[379686,2300,'tt3554046']]){
    const detail=await(await fetch(base+'/api/catalog/item?id='+id+'&basic=1')).json()
    assert.equal(detail.film.imdb_id,imdb)
    assert.equal(detail.collectionName,'Космический джем')
    assert.ok(detail.related.some(f=>f.id===other),'Space Jam reciprocal link missing '+id)
  }
  for(const term of ['Космический джем','Космический джэм']){
    const result=await(await fetch(base+'/api/catalog?kind=cartoon&q='+encodeURIComponent(term))).json()
    assert.ok([2300,379686].every(id=>result.items.some(f=>f.id===id)),'Space Jam search missing '+term)
  }
  console.log('Space Jam: reciprocal franchise and both search spellings verified')
  // Report every known universe, distinguishing alternative IDs from real missing identities.
  const active=data.localCatalog.filter(f=>!f.catalog_duplicate_of)
  const byId=new Map(active.map(f=>[f.id,f]))
  const byImdb=new Map(active.filter(f=>f.imdb_id).map(f=>[f.imdb_id,f]))
  const universeGaps=[]
  for(const group of cinemaUniverses){
    const expected=[...new Set(group.ids)]
    const absentMovies=expected.filter(id=>!byId.has(id)&&!active.some(f=>f.tmdb_type==='movie'&&Number(f.tmdb_id)===id))
    const absentImdb=(group.imdbIds??[]).filter(id=>!byImdb.has(id))
    const present=[...new Map([...expected,...(group.seriesIds??[])].map(id=>byId.get(id)??active.find(f=>f.tmdb_type==='movie'&&Number(f.tmdb_id)===id)).concat((group.imdbIds??[]).map(id=>byImdb.get(id))).filter(Boolean).map(f=>[f.id,f])).values()]
    const missingPosters=present.filter(f=>!f.poster_url&&!f.poster_path).map(f=>({id:f.id,title:f.title}))
    const missingSeasons=present.filter(f=>f.tmdb_type==='tv'&&!f.tmdb_seasons).map(f=>({id:f.id,title:f.title}))
    const missingLinks=[]
    const mismatchedWorlds=[]
    const absentSeriesIds=(group.seriesIds??[]).filter(id=>!byId.has(id))
    for(const member of present){
      const response=await fetch(base+'/api/catalog/item?id='+member.id+'&basic=1')
      const detail=await response.json()
      const linked=new Set((detail.cinematicUniverse?.items??[]).flatMap(item=>[String(item.id),item.imdb_id].filter(Boolean)))
      const missing=present.filter(item=>item.id!==member.id&&!(item.imdb_id&&item.imdb_id===member.imdb_id)&&!linked.has(String(item.id))&&!(item.imdb_id&&linked.has(item.imdb_id))).map(item=>({id:item.id,title:item.title}))
      if(missing.length)missingLinks.push({id:member.id,missing})
      if(detail.cinematicUniverse?.key!==group.key)mismatchedWorlds.push({id:member.id,actual:detail.cinematicUniverse?.key??null})
    }
    if(absentMovies.length||absentSeriesIds.length||absentImdb.length||missingPosters.length||missingSeasons.length||missingLinks.length||mismatchedWorlds.length)universeGaps.push({key:group.key,title:group.title,absentMovies,absentSeriesIds,absentImdb,missingPosters,missingSeasons,missingLinks,mismatchedWorlds})
  }
  writeFileSync(new URL('../../catalog-runtime/universe-audit.json',import.meta.url),JSON.stringify(universeGaps,null,2))
  console.log('Universe coverage audit:',cinemaUniverses.length,'groups,',universeGaps.length,'with gaps')
  for(const gap of universeGaps)console.log('UNIVERSE_GAP '+JSON.stringify({key:gap.key,absentMovies:gap.absentMovies,absentImdb:gap.absentImdb,absentSeriesIds:gap.absentSeriesIds,mismatchedWorlds:gap.mismatchedWorlds.length,missingPosters:gap.missingPosters.map(f=>f.id),missingSeasons:gap.missingSeasons.map(f=>f.id),missingLinks:gap.missingLinks.length}))
  // Every core entry must resolve the same franchise, without duplicates or unrelated adaptations.
  for(const key of ['avatar-airbender','ben-10']){
    const group=cinemaUniverses.find(g=>g.key===key)
    const expected=new Set(group.imdbIds)
    for(const imdb of expected){
      const member=byImdb.get(imdb)
      assert.ok(member,'Missing '+key+' member '+imdb)
      const detail=await(await fetch(base+'/api/catalog/item?id='+member.id+'&basic=1')).json()
      assert.equal(detail.cinematicUniverse?.key,key,'Wrong universe for '+imdb)
      const ids=detail.cinematicUniverse.items.map(item=>item.imdb_id)
      assert.equal(ids.length,expected.size-1,'Duplicate or missing links for '+imdb)
      assert.deepEqual(new Set(ids),new Set([...expected].filter(other=>other!==imdb)),'Incorrect universe membership for '+imdb)
    }
    console.log('Complete reciprocal universe:',key,expected.size)
  }
  // Mandatory identities and exact season counts for the Avatar original animated universe.
  for(const [imdb,tmdb,counts,query] of [['tt0417299',246,[[1,20],[2,20],[3,21]],'Легенда об Аанге'],['tt1695360',33880,[[1,12],[2,14],[3,13],[4,13]],'Легенда о Корре']]){
    const f=byImdb.get(imdb)
    assert.ok(f,'Missing mandatory animated series '+imdb)
    assert.equal(f.tmdb_id,tmdb)
    assert.equal(f.tmdb_type,'tv')
    assert.equal(f.kind,'cartoon')
    assert.deepEqual(JSON.parse(f.tmdb_seasons),counts)
    assert.ok(f.poster_path||f.poster_url,'Missing poster source '+imdb)
    const search=await(await fetch(base+'/api/catalog?kind=cartoon&q='+encodeURIComponent(query))).json()
    assert.ok(search.items.some(item=>item.id===f.id),'Mandatory series not searchable '+imdb)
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
  const animeExpected=[[-2022319,"tv",12],[-2027899,"tv",12],[-2036511,"tv",12],[-2037799,"tv",12],[-2030458,"tv",1],[-2030459,"tv",1],[-2037521,"tv",24],[-2049387,"tv",24],[-2031964,"tv",13],[-2033486,"tv",25],[-2036456,"tv",25],[-2038408,"tv",25],[-2041587,"tv",25],[-2049918,"tv",25],[-2054789,"tv",21],[-2060098,"tv",11],[-2029803,"tv",13],[-2035073,"tv",13],[-2037675,"tv",13],[-2048895,"tv",13],[-2020583,"tv",25],[-2028891,"tv",25],[-2032935,"tv",10],[-2038883,"tv",13],[-2040776,"tv",12],[-2031478,"tv",12],[-2032867,"tv",12],[-2038003,"tv",12],[-2050330,"tv",13],[-2054898,"tv",11],[-2038691,"tv",24],[-2040852,"tv",11],[-2050612,"tv",1],[-2048549,"tv",11],[-2055644,"tv",11],[-2057592,"tv",12],[-2061322,"tv",12],[-2062568,"tv",13],[-2013601,"tv",22],[-2023281,"tv",11],[-2021339,"movie",0],[-2037440,"movie",0],[-2037441,"movie",0],[-2037442,"movie",0],[-2039491,"tv",8],[-2040858,"tv",3],[-2053131,"movie",0],[-2035790,"tv",25],[-2040356,"tv",13],[-2040357,"tv",12],[-2057907,"tv",12],[-2023755,"tv",24],[-2031722,"tv",4],[-2034577,"tv",24],[-2039701,"tv",24],[-2041491,"tv",24],[-2043697,"movie",0],[-2051474,"tv",24],[-2006702,"tv",175],[-2012049,"movie",0],[-2022043,"tv",102],[-2030778,"movie",0],[-2035972,"tv",51],[-2000356,"tv",24],[-2010087,"tv",13],[-2011741,"tv",12],[-2022297,"tv",12],[-2028701,"tv",13],[-2025537,"movie",0],[-2033049,"movie",0],[-2033050,"movie",0],[-2034662,"tv",25],[-2038084,"tv",21],[-2030276,"tv",12],[-2034134,"tv",12],[-2052807,"tv",12],[-2031240,"tv",25],[-2039587,"tv",13],[-2042203,"tv",12],[-2054857,"tv",16],[-2061316,"tv",19],[-2037430,"tv",24],[-2039551,"tv",12],[-2041487,"tv",12],[-2049877,"movie",0],[-2053580,"tv",24],[-2016498,"tv",25],[-2025777,"tv",12],[-2035760,"tv",12],[-2038524,"tv",10],[-2040028,"tv",16],[-2048583,"tv",12],[-2051535,"tv",2],[-2011757,"tv",25],[-2021881,"tv",24],[-2031765,"movie",0],[-2036474,"tv",24],[-2039597,"tv",12],[-2040540,"tv",11],[-2034566,"tv",293],[-2051958,"tv",12]]
  for(const [id,type,count] of animeExpected){
    const item=data.localCatalog.find(f=>f.id===id)
    assert.ok(item,'missing anime release '+id)
    assert.equal(item.tmdb_type,type,'wrong anime media type '+id)
    if(count){const eps=await(await fetch(base+'/api/catalog/episodes?id='+id)).json();assert.equal(eps.length,count,'anime episode count '+id);assert.ok(eps.every((e,i)=>e.season===1&&e.episode===i+1),'anime episode numbering '+id)}
  }
  for(const [alias,canonical] of [[-2048561,810693],[-2040456,635302],[-2000030,-1001925]]){
    assert.equal(data.localCatalog.find(f=>f.id===alias)?.catalog_duplicate_of,canonical,'duplicate suppression')
    const detail=await(await fetch(base+'/api/catalog/item?id='+alias+'&basic=1')).json()
    assert.ok(detail.film,'legacy duplicate direct lookup lost')
  }
  console.log('Anime release audit:',animeExpected.length,'verified catalog IDs and episode lists')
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
  assert.equal(features.filter(f=>f.poster_path||f.poster_url).length,11,'Naruto movies missing poster source')
  const basic=await (await fetch(base+'/api/catalog/item?id=-2000020&basic=1')).json()
  assert.equal(basic.film.title,'Наруто')
  console.log('Naruto feature films:',features.map(f=>f.title).join(' | '),'posters:',features.filter(f=>f.poster_path||f.poster_url).length)
} finally { await new Promise(resolve=>server.close(resolve)) }

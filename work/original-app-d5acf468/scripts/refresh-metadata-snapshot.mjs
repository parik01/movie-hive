// Read-only TVmaze metadata importer. No media requests, no live writes.
// Run after bundle-catalog-server; --input may point at another assembled snapshot.
// TVmaze data: CC BY-SA 4.0, https://www.tvmaze.com/api#licensing
import {readFile,writeFile,rename} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
const arg=(name,fallback)=>process.argv.find(x=>x.startsWith('--'+name+'='))?.split('=').slice(1).join('=')??fallback
const input=arg('input',fileURLToPath(new URL('../../catalog-runtime/snapshot.json',import.meta.url)))
const output=arg('output',fileURLToPath(new URL('../../catalog-data/film-metadata-enrichment.json',import.meta.url)))
const limit=Number(arg('limit',60));if(!Number.isInteger(limit)||limit<1||limit>500)throw Error('Limit must be 1–500')
const {localCatalog}=JSON.parse(await readFile(input,'utf8'))
let previous={};try{previous=JSON.parse(await readFile(output,'utf8'))}catch(e){if(e.code!=='ENOENT')throw e}
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms))
const clean=x=>String(x||'').replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim().slice(0,2500)
const eligible=localCatalog.filter(f=>f.tmdb_type==='tv'&&!f.catalog_duplicate_of&&Number(f.tvmaze_id)>0&&(!f.cast||!f.overview||!f.tmdb_seasons)&&!previous[f.id])
const score=f=>Math.min(100,Number(f.tvmaze_weight)||0)+Math.log1p(Number(f.vote_count)||0)*3+(f.kind==='cartoon'?10:0)
eligible.sort((a,b)=>score(b)-score(a)||a.id-b.id)
const chosen=eligible.slice(0,limit);let saved=0,skipped=0,errors=0
for(const f of chosen){
 const id=Number(f.tvmaze_id)
 try{
  let response
  for(let attempt=0;attempt<2;attempt++){
   response=await fetch('https://api.tvmaze.com/shows/'+id+'?embed[]=cast&embed[]=episodes',{headers:{'User-Agent':'MovieHive metadata snapshot',Accept:'application/json'},signal:AbortSignal.timeout(15000)})
   if(response.status!==429)break
   await sleep(Math.max(3000,(Number(response.headers.get('retry-after'))||0)*1000))
  }
  if(!response.ok)throw Error('HTTP '+response.status)
  const show=await response.json()
  if(show.id!==id||!f.imdb_id||show.externals?.imdb!==f.imdb_id){skipped++;continue}
  const year=Number((show.premiered||'').slice(0,4));if(year&&Number(f.release_year)!==year){skipped++;continue}
  const seasons=new Map()
  for(const ep of show._embedded?.episodes??[]){if(!Number.isSafeInteger(ep.season)||ep.season<=0||!Number.isSafeInteger(ep.number)||ep.number<=0)continue;const nums=seasons.get(ep.season)??new Set();nums.add(ep.number);seasons.set(ep.season,nums)}
  const counts=[...seasons.entries()].filter(([,nums])=>nums.size===Math.max(...nums)).map(([season,nums])=>[season,nums.size]).sort((a,b)=>a[0]-b[0])
  const cast=[...new Set((show._embedded?.cast??[]).map(c=>c.person?.name).filter(Boolean))].slice(0,12).join('|')
  const summary=clean(show.summary)
  if(!counts.length&&!cast&&!summary){skipped++;continue}
  previous[f.id]={id:f.id,imdb_id:f.imdb_id,tvmaze_id:id,tmdb_type:'tv',release_year:Number(f.release_year),source_tvmaze:'https://www.tvmaze.com/shows/'+id,source_metadata_license:'CC BY-SA 4.0',...(counts.length&&{tmdb_seasons:JSON.stringify(counts)}),...(cast&&{cast}),...(summary&&{overview:summary}),...(show.averageRuntime>0&&{runtime:show.averageRuntime})}
  saved++
  if(saved%10===0){await writeFile(output+'.tmp',JSON.stringify(previous,null,2)+'\n');await rename(output+'.tmp',output);console.log({saved,skipped,errors})}
 }catch(e){console.log('Skipped',f.id,e.message);errors++;if(errors>=5&&saved===0)break}
 finally{await sleep(650)}
}
await writeFile(output+'.tmp',JSON.stringify(previous,null,2)+'\n');await rename(output+'.tmp',output)
console.log({requested:chosen.length,saved,skipped,errors,remaining:Math.max(0,eligible.length-saved)})

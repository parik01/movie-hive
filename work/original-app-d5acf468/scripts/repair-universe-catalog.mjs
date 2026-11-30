// Exact-ID repair of registered universes. No fabricated entries, ratings or episodes.
// Uses TVmaze's public API (CC BY-SA); optional TMDB bearer token for missing movie metadata.
import { readFile,writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { setTimeout as sleep } from 'node:timers/promises'
const root=new URL('../../',import.meta.url)
const {loadCatalogData,cinemaUniverses}=createRequire(import.meta.url)(fileURLToPath(new URL('catalog-runtime/catalog.cjs',root)))
const data=loadCatalogData(root)
const destination=new URL('catalog-data/universe-repairs.json',root)
const previous=await readFile(destination,'utf8').then(JSON.parse).catch(e=>{if(e.code==='ENOENT')return [];throw e})
const saved=new Map(previous.map(f=>[f.imdb_id,f]))
const active=data.localCatalog.filter(f=>!f.catalog_duplicate_of)
const byImdb=new Map(active.filter(f=>f.imdb_id).map(f=>[String(f.imdb_id),f]))
const byId=new Map(active.map(f=>[f.id,f]))
const byMovieTmdb=new Map(active.filter(f=>f.tmdb_type==='movie'&&f.tmdb_id).map(f=>[Number(f.tmdb_id),f]))
const validImdb=s=>/^tt\d+$/.test(String(s))
const requested=new Map()
for(const world of cinemaUniverses){
  for(const imdb of world.imdbIds??[])if(validImdb(imdb))requested.set(imdb,byImdb.get(imdb))
  for(const id of [...world.ids,...world.seriesIds??[]]){
    const f=byId.get(id)??byMovieTmdb.get(id)
    if(validImdb(f?.imdb_id))requested.set(String(f.imdb_id),f)
  }
}
const token=process.env.MOVIE_HIVE_TMDB_TOKEN
const unresolved=[]
let last=0
async function json(url,headers={}){
  for(let n=0;n<3;n++){
    await sleep(Math.max(0,last+650-Date.now()));last=Date.now()
    try{
      const r=await fetch(url,{headers:{'User-Agent':'MovieHive/1.0 metadata catalog',Accept:'application/json',...headers},signal:AbortSignal.timeout(12000)})
      if(r.status===404)return
      if(r.ok)return r.json()
      if(r.status===401||r.status===403)throw Error('Provider authorization unavailable')
      if(r.status!==429&&r.status<500)throw Error('HTTP '+r.status)
      await sleep(Math.max(1000*(n+1),Number(r.headers.get('retry-after'))*1000||0))
    }catch(e){if(n===2)throw e;await sleep(1200*(n+1))}
  }
  throw Error('Provider retry limit')
}
const tv=path=>json('https://api.tvmaze.com/'+path)
const tm=path=>json('https://api.themoviedb.org/3/'+path,{Authorization:'Bearer '+token})
function poster(url){return typeof url==='string'&&url.startsWith('https://static.tvmaze.com/')?url:undefined}
async function tvRepair(imdb,old){
  const show=await tv('lookup/shows?imdb='+imdb)
  if(!show||show.externals?.imdb!==imdb||!Number.isSafeInteger(show.id)||!show.name||!['Scripted','Animation'].includes(show.type)||show.genres?.includes('Adult'))return
  const episodes=await tv('shows/'+show.id+'/episodes')??[]
  const counts=new Map()
  for(const e of episodes)if(Number.isSafeInteger(e.season)&&e.season>0&&Number.isSafeInteger(e.number)&&e.number>0&&e.airdate&&e.airdate<=new Date().toISOString().slice(0,10))counts.set(e.season,Math.max(counts.get(e.season)||0,e.number))
  const akas=await tv('shows/'+show.id+'/akas').catch(()=>[])
  const russian=akas?.find(a=>a.country?.code==='RU'&&/[А-Яа-яЁё]/.test(a.name))?.name
  if(!show.premiered&&!old)return
  const kind=show.type==='Animation'?(show.language==='Japanese'?'anime':'cartoon'):'tv'
  return {id:old?.id??(-1000000-show.id),imdb_id:imdb,tvmaze_id:show.id,tmdb_type:'tv',kind:old?.kind??kind,title:old?.title??russian??show.name,original_title:show.name,search_aliases:[russian,show.name].filter(Boolean).join('|'),release_year:Number((show.premiered??'').slice(0,4))||old?.release_year,release_date:show.premiered??old?.release_date,poster_url:poster(show.image?.original)||poster(show.image?.medium),genres:(show.genres??[]).join(', '),cast:old?.cast??'',vote_average:show.rating?.average??undefined,rating_source:'tvmaze',tvmaze_weight:show.weight,source_tvmaze:show.url,source_metadata_license:'CC BY-SA 4.0',...(counts.size&&{tmdb_seasons:JSON.stringify([...counts].sort((a,b)=>a[0]-b[0]))})}
}
async function movieRepair(imdb,old,id){
  if(!token)return
  if(!id){const match=await tm('find/'+imdb+'?external_source=imdb_id&language=ru-RU');if(match?.movie_results?.length!==1)return;id=match.movie_results[0].id}
  const f=await tm('movie/'+id+'?language=ru-RU')
  if(!f||!validImdb(f.imdb_id)||imdb&&f.imdb_id!==imdb||f.adult||!f.title||!f.release_date)return
  const kind=(f.genres??[]).some(g=>g.id===16)?(f.original_language==='ja'?'anime':'cartoon'):'movie'
  return {id:old?.id??id,tmdb_id:id,imdb_id:f.imdb_id,tmdb_type:'movie',kind:old?.kind??kind,title:f.title,original_title:f.original_title,release_date:f.release_date,release_year:Number(f.release_date.slice(0,4)),poster_path:f.poster_path,backdrop_path:f.backdrop_path,vote_average:f.vote_average,vote_count:f.vote_count,popularity:f.popularity,cast:old?.cast??'',runtime:f.runtime,overview:f.overview,genres:(f.genres??[]).map(g=>g.name).join(', '),rating_source:'tmdb'}
}
for(const [imdb,old] of requested){
  // Recheck incomplete metadata and all manually added Avatar/Ben 10 series identities.
  const family=cinemaUniverses.some(g=>['avatar-airbender','ben-10'].includes(g.key)&&g.imdbIds?.includes(imdb))
  if(old&&(old.poster_path||old.poster_url&&!String(old.poster_url).startsWith('/api/'))){
    if(old?.tmdb_type==='movie'&&!family)continue
    if(old?.tmdb_type==='tv'&&old.tmdb_seasons&&old.tvmaze_id&&!family)continue
  }
  try{
    let row=old?.tmdb_type==='movie'?await movieRepair(imdb,old,Number(old.tmdb_id)||undefined):await tvRepair(imdb,old)
    if(!row&&!old)row=await movieRepair(imdb,old)
    if(row&&row.imdb_id===imdb&&old&&old.tmdb_type==='tv'&&old.kind!=='anime'){saved.set(imdb,row);console.log('REPAIRED',imdb,row.title,row.tmdb_seasons??'movie')}
    else unresolved.push({imdb,title:old?.title,reason:'No exact usable provider record'})
  }catch(e){unresolved.push({imdb,title:old?.title,reason:String(e.message)})}
}
for(const world of cinemaUniverses)for(const id of world.ids){
  if(id<=0||byId.has(id)||byMovieTmdb.has(id))continue
  try{const row=await movieRepair(undefined,undefined,id);if(row){unresolved.push({id,world:world.key,reason:'Movie requires editorial identity review'})}else unresolved.push({id,world:world.key,reason:'TMDB metadata unavailable'})}
  catch(e){unresolved.push({id,world:world.key,reason:String(e.message)})}
}
const rows=[...saved.values()].sort((a,b)=>a.imdb_id.localeCompare(b.imdb_id))
const used=new Map()
for(const row of rows){
  if(!validImdb(row.imdb_id)||!Number.isSafeInteger(row.id)||!row.title)throw Error('Invalid repair')
  const conflict=used.get(row.id)
  if(conflict&&conflict!==row.imdb_id)throw Error('Local identity collision: '+row.id)
  used.set(row.id,row.imdb_id)
}
await writeFile(destination,JSON.stringify(rows,null,2)+'\n')
await writeFile(new URL('catalog-runtime/universe-repair-report.json',root),JSON.stringify({requested:requested.size,saved:rows.length,unresolved},null,2)+'\n')
console.log('Validated repairs:',rows.length,'unresolved:',unresolved.length)

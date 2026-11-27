// Build a reviewed historical collection for both movies and series from official TMDB metadata.
// Usage: MOVIE_HIVE_TMDB_TOKEN=<existing server token> node scripts/refresh-recognized-catalog.mjs
// Candidate snapshots only; --accept promotes validated candidates into local files, never deploys.
import { readFile, writeFile, rename } from 'node:fs/promises'
import { setTimeout as sleep } from 'node:timers/promises'
const token=process.env.MOVIE_HIVE_TMDB_TOKEN
if(!token)throw Error('Set MOVIE_HIVE_TMDB_TOKEN outside git.')
const dir=new URL('../../catalog-data/',import.meta.url)
const pages=Math.max(1,Math.min(25,Number(process.env.MOVIE_HIVE_HISTORY_PAGES)||10))
const requested=process.argv.find(arg=>arg.startsWith('--type='))?.slice(7)
if(requested&&!['movie','tv'].includes(requested))throw Error('Unknown media type')
const types=requested?[requested]:['movie','tv']
const today=new Date().toISOString().slice(0,10)
const yearNow=Number(today.slice(0,4))
const cyr=/[А-Яа-яЁё]/
async function get(path,params={}){
  const url=new URL('https://api.themoviedb.org/3/'+path);url.search=new URLSearchParams(params)
  for(let attempt=0;attempt<4;attempt++){
    try{
      const r=await fetch(url,{headers:{Authorization:'Bearer '+token},signal:AbortSignal.timeout(20000)})
      if(r.ok)return r.json()
      if(r.status===401||r.status===403)throw Error('TMDB authorization failed')
      if(r.status===404)return null
      if(r.status!==429&&r.status<500)throw Error('TMDB HTTP '+r.status)
      await sleep(Math.max(1000,Number(r.headers.get('retry-after'))*1000||0,1500*(attempt+1)))
    }catch(e){if(/authorization|HTTP 4/.test(String(e))||attempt===3)throw e;await sleep(1500*(attempt+1))}
  }
  throw Error('TMDB retry limit')
}
const prepared=[]
for(const type of types){
  const name=type==='movie'?'historical-movies':'historical-series'
  const file=new URL(name+'.json',dir)
  const previous=await readFile(file,'utf8').then(JSON.parse).catch(e=>{if(e.code==='ENOENT')return [];throw e})
  const rows=new Map(previous.map(row=>[Number(row.tmdb_id),row]))
  const candidates=new Map()
  const dateKey=type==='movie'?'primary_release_date':'first_air_date'
  // Use audience size and well-supported ratings, not just currently trending content.
  for(let decade=1950;decade<=yearNow;decade+=10){
    const minVotes=decade<1980?(type==='movie'?100:30):(type==='movie'?300:80)
    for(const sort of ['vote_count.desc','vote_average.desc','popularity.desc']){
      for(let page=1;page<=pages;page++){
        const params={language:'ru-RU',include_adult:'false',sort_by:sort,'vote_count.gte':String(sort==='vote_average.desc'?minVotes*2:minVotes),[dateKey+'.gte']:decade+'-01-01',[dateKey+'.lte']:Math.min(decade+9,yearNow)+'-12-31',page:String(page)}
        if(type==='movie')params.include_video='false'
        else params.without_genres='10763,10764,10767,10766'
        const response=await get('discover/'+type,params)
        for(const item of response?.results??[]){
          const date=type==='movie'?item.release_date:item.first_air_date
          const title=type==='movie'?item.title:item.name
          if(Number.isSafeInteger(item.id)&&item.id>0&&!item.adult&&item.poster_path&&cyr.test(title??'')&&/^\d{4}-\d{2}-\d{2}$/.test(date??'')&&date<=today&&Number(item.vote_count)>=minVotes)candidates.set(item.id,item)
        }
        if(page>=Number(response?.total_pages??0)||!response?.results?.length)break
        await sleep(150)
      }
    }
    console.log(type+' '+decade+'s: '+candidates.size+' recognized candidates')
  }
  let errors=0,verified=0
  for(const item of candidates.values()){
    let details
    try{details=await get(type+'/'+item.id,{language:'ru-RU',append_to_response:'external_ids'})}catch(e){if(/authorization/.test(String(e)))throw e;errors++;continue}
    if(!details||details.adult)continue
    const imdb=details.external_ids?.imdb_id||details.imdb_id
    if(!/^tt\d{5,12}$/.test(imdb??''))continue
    const title=details.title||details.name, date=details.release_date||details.first_air_date
    if(!cyr.test(title??'')||!/^\d{4}-\d{2}-\d{2}$/.test(date??'')||date>today||!details.poster_path)continue
    if(type==='tv'&&!['Scripted','Miniseries','Animation',''].includes(details.type??''))continue
    const tags=(details.genres??[]).map(g=>g.name).filter(Boolean)
    const animated=(details.genres??[]).some(g=>g.id===16)
    const kind=animated?(details.original_language==='ja'?'anime':'cartoon'):type
    const season=(details.seasons??[]).filter(s=>s.season_number>0&&s.episode_count>0).map(s=>[s.season_number,s.episode_count])
    rows.set(item.id,{...rows.get(item.id),id:type==='movie'?item.id:1000000000+item.id,tmdb_id:item.id,tmdb_type:type,kind,title,original_title:details.original_title||details.original_name||title,imdb_id:imdb,release_year:Number(date.slice(0,4)),release_date:date,overview:cyr.test(details.overview??'')?details.overview:'',poster_path:details.poster_path,backdrop_path:details.backdrop_path||'',vote_average:details.vote_average||0,vote_count:details.vote_count||0,popularity:details.popularity||0,rating_source:'tmdb',genres:tags.join(', '),cast:rows.get(item.id)?.cast||'',...(season.length&&{tmdb_seasons:JSON.stringify(season)})})
    verified++;await sleep(150)
  }
  const result=[...rows.values()].sort((a,b)=>Number(b.vote_count)-Number(a.vote_count)||a.id-b.id)
  const output=new URL(name+'.json.candidate',dir)
  await writeFile(output,JSON.stringify(result,null,2)+'\n')
  console.log(JSON.stringify({type,candidates:candidates.size,verified,errors,previous:previous.length,rows:result.length}))
  if(verified<100||errors>Math.max(10,candidates.size*.1)||result.length<previous.length)throw Error('Quality gate failed: '+type+'; candidate retained for inspection')
  prepared.push({output,file})
}
if(process.argv.includes('--accept'))for(const p of prepared)await rename(p.output,p.file)

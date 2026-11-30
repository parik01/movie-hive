// Prepare a reviewable historical series snapshot, using the existing TMDB token.
// Run from the repository checkout. No deployment or production mutation.
import { readFile, writeFile, rename } from 'node:fs/promises'
import { setTimeout as sleep } from 'node:timers/promises'
const token=process.env.MOVIE_HIVE_TMDB_TOKEN
if(!token) throw new Error('Set MOVIE_HIVE_TMDB_TOKEN outside git.')
const pages=Math.max(1,Math.min(30,Number(process.env.MOVIE_HIVE_HISTORY_PAGES)||10))
const candidate=new URL('../../catalog-data/historical-series.json.candidate',import.meta.url)
const previous=new URL('../../catalog-data/historical-series.json',import.meta.url)
const saved=await readFile(previous,'utf8').then(JSON.parse).catch(error=>{if(error.code==='ENOENT')return [];throw error})
const rows=new Map(saved.map(row=>[Number(row.tmdb_id),row]))
async function get(path,params={}){
  const url=new URL('https://api.themoviedb.org/3/'+path)
  url.search=new URLSearchParams(params)
  for(let attempt=0;attempt<4;attempt++){
    let response
    try { response=await fetch(url,{headers:{Authorization:'Bearer '+token},signal:AbortSignal.timeout(20000)}) } catch(error){ if(attempt===3)throw error;await sleep(1500*(attempt+1));continue }
    if(response.ok) return response.json()
    if(response.status===401||response.status===403)throw new Error('TMDB authorization failed')
    if(response.status!==429&&response.status<500)throw new Error('TMDB HTTP '+response.status)
    await sleep(Math.max(1000,Number(response.headers.get('retry-after'))*1000||0,1500*(attempt+1)))
  }
  throw new Error('TMDB retry limit')
}
const genres=new Map((await get('genre/tv/list',{language:'en-US'})).genres.map(g=>[g.id,g.name]))
const discovered=new Map()
const thisYear=new Date().getUTCFullYear()
for(let decade=1950;decade<=thisYear;decade+=10){
  const end=Math.min(decade+9,thisYear)
  for(const sort of ['vote_count.desc','popularity.desc','vote_average.desc']){
    for(let page=1;page<=pages;page++){
      const data=await get('discover/tv',{language:'ru-RU',include_adult:'false',sort_by:sort,'first_air_date.gte':decade+'-01-01','first_air_date.lte':end+'-12-31','vote_count.gte':sort==='vote_average.desc'?'100':'20',page:String(page)})
      for(const item of data.results??[]){
        if(!Number.isSafeInteger(item.id)||item.id<=0||item.adult||!item.poster_path||!item.name||!/^\d{4}-\d{2}-\d{2}$/.test(item.first_air_date??''))continue
        discovered.set(item.id,item)
      }
      if(page>=data.total_pages||!data.results?.length)break
      await sleep(150)
    }
  }
  console.log(decade+'s: '+discovered.size+' distinct candidates')
}
let count=0
// Fetch external identity and seasons to deduplicate against existing TVmaze rows.
// Preserve already reviewed records if an individual title disappears or fails.
for(const item of discovered.values()){
  const existing=rows.get(item.id)
  let details
  try{details=await get('tv/'+item.id,{language:'ru-RU',append_to_response:'external_ids'})}catch(error){if(/authorization/.test(String(error)))throw error;console.warn('Skipped '+item.id+': '+error.message);continue}
  const tags=(details.genres??[]).map(g=>g.name).map((_,i)=>genres.get(details.genres[i].id)).filter(Boolean)
  const kind=tags.includes('Animation')?(details.original_language==='ja'?'anime':'cartoon'):'tv'
  const imdb=details.external_ids?.imdb_id
  const seasons=(details.seasons??[]).filter(s=>s.season_number>0&&s.episode_count>0).map(s=>[s.season_number,s.episode_count])
  rows.set(item.id,{...existing,id:1000000000+item.id,tmdb_id:item.id,tmdb_type:'tv',kind,title:details.name||item.name,original_title:details.original_name||item.original_name,overview:details.overview||item.overview||'',release_year:Number(item.first_air_date.slice(0,4)),release_date:item.first_air_date,poster_path:details.poster_path||item.poster_path,backdrop_path:details.backdrop_path||'',vote_average:details.vote_average||0,vote_count:details.vote_count||0,popularity:details.popularity||0,rating_source:'tmdb',genres:tags.join(', '),networks:(details.networks??[]).map(n=>n.name).filter(Boolean).join('|'),production_companies:(details.production_companies??[]).map(n=>n.name).filter(Boolean).join('|'),cast:existing?.cast||'',...(imdb&&{imdb_id:imdb}),...(seasons.length&&{tmdb_seasons:JSON.stringify(seasons)})})
  if(++count%100===0){await writeFile(new URL(candidate.href+'.tmp'),JSON.stringify([...rows.values()],null,2)+'\n');await rename(new URL(candidate.href+'.tmp'),candidate);console.log('Prepared '+count)}
  await sleep(150)
}
await writeFile(new URL(candidate.href+'.tmp'),JSON.stringify([...rows.values()],null,2)+'\n')
await rename(new URL(candidate.href+'.tmp'),candidate)
console.log('Candidate only: '+rows.size+' historical titles. Review and rename to historical-series.json to include in the next build.')

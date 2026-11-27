// Prepare reviewable catalog additions from official TMDB discover metadata.
// Requires existing server token; does not deploy, overwrite live data or publish automatically.
import { readFile, writeFile, rename } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { setTimeout as sleep } from 'node:timers/promises'
const token=process.env.MOVIE_HIVE_TMDB_TOKEN
if(!token)throw new Error('Set MOVIE_HIVE_TMDB_TOKEN outside git.')
const months=Math.min(24,Math.max(1,Number(process.env.MOVIE_HIVE_REFRESH_MONTHS)||3))
const from=new Date();from.setUTCMonth(from.getUTCMonth()-months)
const until=new Date();until.setUTCMonth(until.getUTCMonth()+2)
const date=d=>d.toISOString().slice(0,10)
async function request(path,params){
  const url=new URL('https://api.themoviedb.org/3/'+path);url.search=new URLSearchParams(params)
  for(let attempt=0;attempt<3;attempt++){
    const response=await fetch(url,{headers:{Authorization:'Bearer '+token},signal:AbortSignal.timeout(15000)})
    if(response.ok)return response.json()
    if(response.status===401||response.status===403)throw new Error('TMDB authorization failed')
    if(response.status!==429&&response.status<500)throw new Error('TMDB HTTP '+response.status)
    await sleep(2000*(attempt+1))
  }
  throw new Error('TMDB retry limit')
}
for(const type of ['movie','tv']){
  const file=new URL('../../catalog-data/'+(type==='movie'?'recent-movies':'recent-series')+'.json',import.meta.url)
  const original=JSON.parse(await readFile(file,'utf8'))
  const known=new Map(original.map(item=>[Number(item.tmdb_id),item]))
  const ids=new Set(original.map(item=>item.id))
  const genreData=await request('genre/'+type+'/list',{language:'en-US'})
  const genres=new Map(genreData.genres.map(genre=>[genre.id,genre.name]))
  let added=0
  for(let page=1;page<=20;page++){
    const prefix=type==='movie'?'primary_release_date':'first_air_date'
    const data=await request('discover/'+type,{language:'ru-RU',include_adult:'false',sort_by:'popularity.desc',[prefix+'.gte']:date(from),[prefix+'.lte']:date(until),page:String(page)})
    for(const item of data.results??[]){
      if(!Number.isSafeInteger(item.id)||item.id<=0||known.has(item.id)||item.adult||!item.poster_path||!item.overview)continue
      const release=type==='movie'?item.release_date:item.first_air_date
      if(!/^\d{4}-\d{2}-\d{2}$/.test(release||''))continue
      const id=type==='movie'?item.id:1000000000+item.id
      if(ids.has(id))continue
      const tags=(item.genre_ids??[]).map(id=>genres.get(id)).filter(Boolean)
      const kind=tags.includes('Animation')?(item.original_language==='ja'?'anime':'cartoon'):type
      const film={id,tmdb_id:item.id,tmdb_type:type,kind,title:item.title||item.name,original_title:item.original_title||item.original_name,overview:item.overview,release_year:Number(release.slice(0,4)),release_date:release,poster_path:item.poster_path,backdrop_path:item.backdrop_path||'',vote_average:item.vote_average||0,vote_count:item.vote_count||0,popularity:item.popularity||0,genres:tags.join(', '),cast:''}
      if(!film.title)continue
      known.set(item.id,film);ids.add(id);added++
    }
    if(page>=Number(data.total_pages)||!data.results?.length)break
    await sleep(300)
  }
  const output=fileURLToPath(file)+'.candidate';await writeFile(output+'.tmp',JSON.stringify([...known.values()],null,2)+'\n');await rename(output+'.tmp',output)
  console.log(type+': '+added+' additions prepared; review '+output)
}

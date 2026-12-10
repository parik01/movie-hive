// Refresh episode metadata only; never fetch or infer video availability.
import { readFile, writeFile } from 'node:fs/promises'
import { setTimeout as sleep } from 'node:timers/promises'
import assert from 'node:assert/strict'
const file=new URL('../../catalog-data/childhood-channel-titles.json',import.meta.url)
function verifiedCounts(item,show,today){
  if(show?.id!==item.tvmaze_id||show.externals?.imdb!==item.imdb_id)throw Error('TVmaze identity mismatch')
  const episodes=show._embedded?.episodes
  if(!Array.isArray(episodes))throw Error('No episode list')
  const seasons=new Map()
  for(const ep of episodes){
    if(!Number.isSafeInteger(ep.season)||ep.season<1||ep.season>9999||!Number.isSafeInteger(ep.number)||ep.number<1||ep.number>10000)continue
    if(ep.airdate&&ep.airdate>today)continue
    const numbers=seasons.get(ep.season)??new Set()
    numbers.add(ep.number);seasons.set(ep.season,numbers)
  }
  if(!seasons.size)throw Error('No numbered regular episodes')
  const counts=[]
  for(const [season,numbers] of seasons){
    const max=Math.max(...numbers)
    // Counts cannot represent holes: do not generate non-existent episodes.
    if(max!==numbers.size)throw Error('Non-contiguous episode numbering in season '+season)
    counts.push([season,max])
  }
  return counts.sort((a,b)=>a[0]-b[0])
}
if(process.argv.includes('--self-test')){
  const item={tvmaze_id:1,imdb_id:'tt1234567'}
  const show={id:1,externals:{imdb:item.imdb_id},_embedded:{episodes:[{season:1,number:2},{season:1,number:1},{season:1,number:2},{season:2,number:1,airdate:'2999-01-01'},{season:0,number:1}]}}
  assert.deepEqual(verifiedCounts(item,show,'2026-01-01'),[[1,2]])
  assert.throws(()=>verifiedCounts({...item,imdb_id:'tt9999999'},show,'2026-01-01'),/identity/)
  assert.throws(()=>verifiedCounts(item,{...show,_embedded:{episodes:[{season:1,number:2}]}},'2026-01-01'),/Non-contiguous/)
  console.log('Childhood episode importer self-test passed')
  process.exit(0)
}
let last=0
async function getShow(id){
  for(let attempt=0;attempt<3;attempt++){
    await sleep(Math.max(0,last+650-Date.now()));last=Date.now()
    try{
      const response=await fetch('https://api.tvmaze.com/shows/'+id+'?embed=episodes',{headers:{Accept:'application/json','User-Agent':'MovieHive metadata catalog'},signal:AbortSignal.timeout(12000)})
      if(response.ok)return await response.json()
      if(response.status===404)throw Error('TVmaze show not found')
      if(response.status!==429&&response.status<500)throw Error('HTTP '+response.status)
      await sleep(Math.max(1200*(attempt+1),Number(response.headers.get('retry-after'))*1000||0))
    }catch(error){if(attempt===2)throw error;await sleep(1200*(attempt+1))}
  }
  throw Error('TVmaze retry limit')
}
const rows=JSON.parse(await readFile(file,'utf8'))
const seen=new Set()
for(const item of rows){
  if(!Number.isSafeInteger(item.tvmaze_id)||item.tvmaze_id<1||!/^tt\d+$/.test(item.imdb_id)||seen.has(item.imdb_id))throw Error('Invalid curated identity')
  seen.add(item.imdb_id)
}
let added=0
const unresolved=[]
for(const item of rows){
  // Existing manually verified season layouts are intentionally retained.
  if(item.tmdb_seasons){console.log('PRESERVED',item.imdb_id,item.title,item.tmdb_seasons);continue}
  try{
    const show=await getShow(item.tvmaze_id)
    const counts=verifiedCounts(item,show,new Date().toISOString().slice(0,10))
    item.tmdb_seasons=JSON.stringify(counts)
    item.source_episode_metadata='https://api.tvmaze.com/shows/'+item.tvmaze_id+'/episodes'
    added++
    console.log('VERIFIED',item.imdb_id,item.title,item.tmdb_seasons)
  }catch(error){
    unresolved.push({imdb:item.imdb_id,title:item.title,reason:String(error.message)})
    console.log('UNRESOLVED',JSON.stringify(unresolved.at(-1)))
  }
}
if(added)await writeFile(file,JSON.stringify(rows,null,2)+'\n')
console.log('CHILDHOOD_IMPORT_RESULT',JSON.stringify({total:rows.length,added,withSnapshot:rows.filter(r=>r.tmdb_seasons).length,unresolved}))

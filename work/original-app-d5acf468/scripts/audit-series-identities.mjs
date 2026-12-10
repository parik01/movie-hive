// Audits the actual assembled catalog, not just one source import.
// No external requests and no automatic destructive identity rewrites.
import { createRequire } from 'node:module'
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
const root=new URL('../../',import.meta.url)
const {loadCatalogData}=createRequire(import.meta.url)(fileURLToPath(new URL('catalog-runtime/catalog.cjs',root)))
const rows=loadCatalogData(root).localCatalog.filter(f=>!f.catalog_duplicate_of&&(f.tmdb_type==='tv'||(!f.tmdb_type&&f.kind==='tv')))
const validImdb=v=>/^tt\d{5,12}$/.test(String(v??''))
const validNumber=v=>Number.isSafeInteger(Number(v))&&Number(v)>0
const brief=f=>({id:f.id,title:f.title,year:f.release_year,imdb:f.imdb_id,tmdb:f.tmdb_id,tvmaze:f.tvmaze_id})
const groups=(key,valid)=>{
  const map=new Map()
  for(const row of rows){const v=row[key];if(!valid(v))continue;const k=String(v);const a=map.get(k)??[];a.push(brief(row));map.set(k,a)}
  return [...map.entries()].filter(([,a])=>a.length>1).map(([id,entries])=>({id,entries}))
}
const seasonSnapshot=f=>{
  try{const a=JSON.parse(String(f.tmdb_seasons??'[]'));return Array.isArray(a)&&a.some(x=>Array.isArray(x)&&Number.isSafeInteger(x[0])&&x[0]>=0&&Number.isSafeInteger(x[1])&&x[1]>0)}catch{return false}
}
const issues={
  missingExternalIdentity:rows.filter(f=>!validImdb(f.imdb_id)&&!validNumber(f.tmdb_id)&&!validNumber(f.tvmaze_id)).map(brief),
  missingImdb:rows.filter(f=>!validImdb(f.imdb_id)).map(brief),
  missingTmdb:rows.filter(f=>!validNumber(f.tmdb_id)).map(brief),
  noEpisodeSnapshot:rows.filter(f=>!seasonSnapshot(f)).map(brief),
  legacyTvmazeConflict:rows.filter(f=>f.id<=-1000000&&f.id>-2000000&&validNumber(f.tvmaze_id)&&Number(f.tvmaze_id)!==-1000000-f.id).map(brief),
  duplicateImdb:groups('imdb_id',validImdb),
  duplicateTmdb:groups('tmdb_id',validNumber),
  duplicateTvmaze:groups('tvmaze_id',validNumber)
}
const totals=Object.fromEntries(Object.entries(issues).map(([key,v])=>[key,v.length]))
const report={series:rows.length,totals,issues,note:'Missing metadata and duplicate IDs are review candidates, not proof of playback failure. Shared IDs may represent intentional season splits.'}
writeFileSync(new URL('catalog-runtime/series-identity-audit.json',root),JSON.stringify(report,null,2))
console.log('Series identity audit:',JSON.stringify({series:rows.length,...totals}))
for(const [key,items] of Object.entries(issues))console.log(key,JSON.stringify(items.slice(0,10)))

// Audit every curated childhood title after catalog assembly, not merely the input file.
// Episode snapshots are metadata only; they do not prove video or audio availability.
const childhood=JSON.parse(readFileSync(new URL('catalog-data/childhood-channel-titles.json',root),'utf8'))
const byImdb=new Map()
for(const row of rows){
  if(!validImdb(row.imdb_id))continue
  const key=String(row.imdb_id)
  const group=byImdb.get(key)??[]
  group.push(row)
  byImdb.set(key,group)
}
const childhoodEntries=childhood.map(item=>{
  const matches=byImdb.get(String(item.imdb_id))??[]
  const row=matches.length===1?matches[0]:undefined
  const problems=[]
  if(matches.length!==1)problems.push(matches.length?'ambiguous-identity':'missing-card')
  if(row){
    if(row.kind!=='cartoon'||row.tmdb_type!=='tv')problems.push('wrong-category')
    if(!validNumber(row.tmdb_id)||Number(row.tmdb_id)!==Number(item.tmdb_id))problems.push('tmdb-mismatch')
    if(!validNumber(row.tvmaze_id)||Number(row.tvmaze_id)!==Number(item.tvmaze_id))problems.push('tvmaze-mismatch')
    const channels=String(row.cartoon_channels??'').split('|')
    if(!String(item.cartoon_channels??'').split('|').every(channel=>channels.includes(channel)))problems.push('missing-channel')
    if(!seasonSnapshot(row))problems.push('no-episode-snapshot')
  }
  return {title:item.title,channel:item.cartoon_channels,imdb:item.imdb_id,expectedTmdb:item.tmdb_id,expectedTvmaze:item.tvmaze_id,actual:row?{...brief(row),kind:row.kind,channels:row.cartoon_channels,seasonCounts:row.tmdb_seasons??null}:null,matchingIds:matches.map(f=>f.id),problems}
})
const childhoodTotals={total:childhoodEntries.length,exactIdentity:childhoodEntries.filter(e=>e.actual&&!e.problems.some(p=>p!=='no-episode-snapshot')).length,withEpisodeSnapshot:childhoodEntries.filter(e=>e.actual&&!e.problems.includes('no-episode-snapshot')).length,issues:Object.fromEntries(['missing-card','ambiguous-identity','wrong-category','tmdb-mismatch','tvmaze-mismatch','missing-channel','no-episode-snapshot'].map(key=>[key,childhoodEntries.filter(e=>e.problems.includes(key)).length]))}
writeFileSync(new URL('catalog-runtime/childhood-series-audit.json',root),JSON.stringify({totals:childhoodTotals,entries:childhoodEntries,note:'Offline catalog metadata audit; playback and Russian audio have not been tested.'},null,2))
console.log('Childhood catalog audit:',JSON.stringify(childhoodTotals))
for(const entry of childhoodEntries)if(entry.problems.length)console.log('CHILDHOOD_GAP',JSON.stringify(entry))

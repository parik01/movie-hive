// Audits the actual assembled catalog, not just one source import.
// No external requests and no automatic destructive identity rewrites.
import { createRequire } from 'node:module'
import { writeFileSync } from 'node:fs'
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

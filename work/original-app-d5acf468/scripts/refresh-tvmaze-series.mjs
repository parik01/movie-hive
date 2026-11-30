// Bulk scripted-TV metadata import. Public TVmaze API (CC BY-SA); Russian names
// from Wikidata (CC0), official TVmaze Russian aliases, or existing catalog rows.
// No TMDB token, no playback probes, no production writes.
import { readFile, writeFile, rename } from 'node:fs/promises'
import { setTimeout as sleep } from 'node:timers/promises'
import { createHash } from 'node:crypto'

const dir=new URL('../../catalog-data/',import.meta.url)
const out=new URL('historical-series-tvmaze.json',dir)
const candidate=new URL('historical-series-tvmaze.json.candidate',dir)
const report=new URL('historical-series-tvmaze-report.json',dir)
const limit=Math.max(1000,Math.min(12000,Number(process.env.MOVIE_HIVE_TV_TARGET)||9000))
const maxPages=Math.min(1000,Math.max(1,Number(process.env.MOVIE_HIVE_TV_MAX_PAGES)||550))
const aliasLimit=Math.min(1000,Math.max(0,Number(process.env.MOVIE_HIVE_TV_ALIAS_LIMIT)||400))
const cyr=/[А-Яа-яЁё]/
const validImdb=id=>typeof id==='string'&&/^tt\d{5,12}$/.test(id)
const yearOf=s=>Number(String(s.premiered||'').slice(0,4))
const allowed=s=>Number.isSafeInteger(s?.id)&&s.id>0&&s.id<1000000&&['Scripted','Animation'].includes(s.type)&&validImdb(s.externals?.imdb)&&/^\d{4}-\d{2}-\d{2}$/.test(s.premiered||'')&&yearOf(s)>=1950&&s.premiered<=new Date().toISOString().slice(0,10)&&s.image?.medium?.startsWith('https://static.tvmaze.com/')&&typeof s.name==='string'&&s.name.trim()&&!s.genres?.includes('Adult')
const positive=n=>Number.isFinite(Number(n))?Math.max(0,Number(n)):0
const score=s=>positive(s.weight)*.85+positive(s.rating?.average)*1.5
const normalize=s=>String(s??'').normalize('NFKC').toLowerCase().replace(/ё/g,'е').replace(/[^\p{L}\p{N}]/gu,'')
const key=s=>validImdb(s.imdb_id)?s.imdb_id:undefined
const source=(s)=>'https://www.tvmaze.com/shows/'+s.id
const strip=s=>String(s??'').replace(/<[^>]*>/g,' ').replace(/&amp;/g,'&').replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/&nbsp;/g,' ').replace(/\s+/g,' ').trim()
async function file(name,fallback=[]){try{return JSON.parse(await readFile(new URL(name,dir),'utf8'))}catch(e){if(e.code==='ENOENT')return fallback;throw e}}
let tvNext=0
async function request(url,opts={},tv=false){
  for(let n=0;n<4;n++){
    if(tv){const wait=tvNext-Date.now();if(wait>0)await sleep(wait);tvNext=Date.now()+600}
    try{
      const response=await fetch(url,{...opts,headers:{'User-Agent':'MovieHive/1.0 (personal series catalog; metadata import)','Accept':'application/json',...opts.headers},signal:AbortSignal.timeout(tv?20000:45000)})
      if(response.status===404)return undefined
      if(response.ok)return response.json()
      if(response.status!==429&&response.status<500)throw new Error('HTTP '+response.status+' for '+new URL(url).hostname)
      await sleep(Math.max(1500*(n+1),Number(response.headers.get('retry-after'))*1000||0))
    }catch(error){if(n===3)throw error;await sleep(1500*(n+1))}
  }
  throw Error('Retry limit: '+new URL(url).hostname)
}
function chooseBalanced(shows){
  const sorted=[...shows].sort((a,b)=>score(b)-score(a)||a.id-b.id)
  const quota=Math.ceil(limit*.055)
  const chosen=new Map()
  for(let decade=1950;decade<=new Date().getUTCFullYear();decade+=10)
    for(const s of sorted.filter(s=>yearOf(s)>=decade&&yearOf(s)<decade+10).slice(0,quota))chosen.set(s.id,s)
  for(const s of sorted){if(chosen.size>=limit)break;chosen.set(s.id,s)}
  return [...chosen.values()].sort((a,b)=>score(b)-score(a)||a.id-b.id)
}
function row(s,local){
  const imdb=s.externals.imdb, original=s.name.trim()
  const result={id:-1000000-s.id,tmdb_type:'tv',kind:s.genres?.includes('Anime')||(s.type==='Animation'&&s.language==='Japanese')?'anime':s.type==='Animation'?'cartoon':'tv',title:local.title,original_title:original,imdb_id:imdb,tvmaze_id:s.id,release_year:yearOf(s),release_date:s.premiered,poster_url:s.image.medium,vote_average:positive(s.rating?.average)||'',rating_source:'tvmaze',tvmaze_weight:positive(s.weight),genres:(s.genres??[]).join(', '),networks:[s.network?.name,s.webChannel?.name].filter(Boolean).join('|'),cast:'',source_tvmaze:source(s),source_metadata_license:'CC BY-SA 4.0',...(local.wikidata&&{source_wikidata:local.wikidata}),...(local.description&&{metadata_description:local.description}),...(s.averageRuntime&&{runtime:s.averageRuntime})}
  // Keep untranslated descriptions out of the Russian synopsis. Full plot/season details remain on-demand.
  if(cyr.test(original)&&cyr.test(strip(s.summary)))result.overview=strip(s.summary)
  return result
}
function selfTest(){
  const make=(id,premiered,weight)=>({id,type:'Scripted',name:'Test '+id,premiered,externals:{imdb:'tt'+String(1000000+id)},image:{medium:'https://static.tvmaze.com/test.jpg'},genres:['Drama'],weight,rating:{average:8}})
  const a=make(1,'2002-01-01',80), b=make(2,'2020-01-01',90)
  if(!allowed(a)||allowed({...a,type:'Reality'})||allowed({...a,externals:{}}))throw Error('filter test')
  if(chooseBalanced([a,b]).length!==2||score(b)<=score(a))throw Error('ranking test')
  const r=row(a,{title:'Тест'});if(r.id!==-1000001||r.vote_count!==undefined||r.title!=='Тест')throw Error('identity test')
  console.log('Catalog import self-test passed')
}
if(process.argv.includes('--self-test')){selfTest();process.exit(0)}
selfTest()
const previous=await file('historical-series-tvmaze.json')
const raw=await Promise.all(['expansion-tvmaze.json','recent-series.json','historical-series.json'].map(name=>file(name)))
const ruTitles=await file('tv-russian-titles.json',{})
const localizedByImdb=new Map(), oldById=new Map()
for(const original of [...raw.flat(),...previous]){
  const title=ruTitles[String(original.id)]||original.title
  if(key(original)&&cyr.test(String(title)))localizedByImdb.set(key(original),{title,existing:true})
  if(original.id<0&&cyr.test(String(title)))oldById.set(original.id,{title,existing:true})
}
const knownIds=new Set(raw.flat().map(x=>x.id))
const knownImdb=new Set(raw.flat().map(key).filter(Boolean))
const shows=new Map(), ids=new Set()
let pages=0,complete=false
for(let page=0;page<maxPages;page++){
  const batch=await request('https://api.tvmaze.com/shows?page='+page,{},true)
  if(batch===undefined){complete=true;break}
  if(!Array.isArray(batch))throw Error('TVmaze index not an array')
  pages++
  for(const s of batch)if(allowed(s)){
    const imdb=s.externals.imdb
    const old=shows.get(imdb)
    if(!old||score(s)>score(old))shows.set(imdb,s)
    ids.add(s.id)
  }
  if((page+1)%25===0)console.log('Scanned '+(page+1)+' pages, '+shows.size+' eligible unique shows')
}
if(!complete)throw Error('TVmaze scan incomplete; raise bounded page limit and retry; not publishing partial ranking')
const chosen=chooseBalanced(shows.values())
const localized=new Map()
const toLookup=[]
for(const s of chosen){
  const known=localizedByImdb.get(s.externals.imdb)||oldById.get(-1000000-s.id)
  if(known)localized.set(s.externals.imdb,known)
  else if(cyr.test(s.name))localized.set(s.externals.imdb,{title:s.name})
  else toLookup.push(s)
}
let wikiErrors=0
// A single exact IMDb identifier joins the Wikidata record. Never use fuzzy titles.
for(let i=0;i<toLookup.length;i+=120){
  const batch=toLookup.slice(i,i+120), wanted=new Set(batch.map(s=>s.externals.imdb))
  const values=batch.map(s=>JSON.stringify(s.externals.imdb)).join(' ')
  const query='SELECT ?imdb ?item ?label ?description WHERE { VALUES ?imdb { '+values+' } ?item wdt:P345 ?imdb; rdfs:label ?label. FILTER(LANG(?label)="ru") OPTIONAL { ?item schema:description ?description. FILTER(LANG(?description)="ru") } }'
  try{
    const data=await request('https://query.wikidata.org/sparql?'+new URLSearchParams({query,format:'json'}),{},false)
    const grouped=new Map()
    for(const b of data?.results?.bindings??[]){
      const imdb=b.imdb?.value,title=b.label?.value,entity=b.item?.value
      if(!wanted.has(imdb)||!cyr.test(String(title))||!/^https?:\/\/www\.wikidata\.org\/entity\/Q\d+$/.test(entity||''))continue
      const rows=grouped.get(imdb)??[]
      rows.push({title,wikidata:entity.replace('http:','https:'),description:b.description?.value});grouped.set(imdb,rows)
    }
    for(const [imdb,matches] of grouped)if(new Set(matches.map(x=>x.wikidata)).size===1)localized.set(imdb,matches[0])
  }catch(e){wikiErrors++;console.warn('Wikidata batch failed: '+e.message);if(wikiErrors>=3)break}
  await sleep(500)
}
// Recover missing names from the official Russian aliases of the highest-priority shows.
const needsAliases=chosen.filter(s=>!localized.has(s.externals.imdb)).slice(0,aliasLimit)
let aliasErrors=0
for(const s of needsAliases){
  try{
    const akas=await request('https://api.tvmaze.com/shows/'+s.id+'/akas',{},true)
    const aka=akas?.find(a=>a.country?.code==='RU'&&cyr.test(a.name))
    if(aka)localized.set(s.externals.imdb,{title:aka.name})
  }catch(e){aliasErrors++;if(aliasErrors>=10)break}
}
const merged=new Map(previous.map(r=>[r.imdb_id,r]))
for(const s of chosen){const local=localized.get(s.externals.imdb);if(local)merged.set(s.externals.imdb,row(s,local))}
const rows=[...merged.values()].sort((a,b)=>a.id-b.id)
const existing=rows.filter(r=>knownIds.has(r.id)||knownImdb.has(r.imdb_id)).length
const fresh=rows.length-existing
const bad=rows.filter(r=>!Number.isSafeInteger(r.id)||!validImdb(r.imdb_id)||!cyr.test(r.title)||!r.poster_url||!r.source_tvmaze)
if(bad.length||new Set(rows.map(r=>r.id)).size!==rows.length||new Set(rows.map(r=>r.imdb_id)).size!==rows.length)throw Error('Catalog validation failed')
const byDecade={}
for(const r of rows){const decade=Math.floor(r.release_year/10)*10;byDecade[decade]=(byDecade[decade]??0)+1}
const result={generatedAt:new Date().toISOString(),pages,eligible:shows.size,selected:chosen.length,localized:localized.size,rows:rows.length,alreadyPresent:existing,additionalCandidates:fresh,byDecade,wikiErrors,aliasErrors,sha256:createHash('sha256').update(JSON.stringify(rows)).digest('hex'),sources:['https://www.tvmaze.com/api','https://www.wikidata.org/wiki/Wikidata:Data_access'],limitations:['No video availability claimed','Russian titles only if source provides them','TVmaze weight is not vote count','Additional candidate count is before final loader deduplication']}
await writeFile(candidate,JSON.stringify(rows,null,2)+'\n')
await writeFile(report,JSON.stringify(result,null,2)+'\n')
console.log(JSON.stringify(result,null,2))
// Never overwrite a healthy snapshot with a broken/too-small localization result.
if(process.argv.includes('--accept')){
  const minimum=Math.max(100,Number(process.env.MOVIE_HIVE_TV_MIN_NEW)||300)
  if(fresh<minimum||rows.length<previous.length)throw Error('Quality gate: not enough new localized series; candidate kept for review')
  await rename(candidate,out)
  console.log('Validated historical TV snapshot saved. No deployment performed.')
}

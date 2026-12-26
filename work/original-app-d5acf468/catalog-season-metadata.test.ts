// @vitest-environment node
import { afterEach, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { loadCatalogData } from './catalog-data'
import { createCatalogApi } from './catalog-api'
import { restoreImportedTvmazeIds, applyVerifiedSeasonSnapshots, type SeasonIdentityEvidence, type VerifiedSeasonSnapshot } from './catalog-season-metadata'
import { readSeasonCounts } from './app/cmps/views/film/view/episode-provider'
import type { CatalogFilm } from './app/cmps/views/film/view/local-catalog'
import { publicMovieVisible } from './app/cmps/views/film/view/catalog-era'

const fixture=(extra:Partial<CatalogFilm>={}):CatalogFilm=>({id:-1001234,title:'Fixture',original_title:'Fixture',kind:'tv',tmdb_type:'tv',release_year:2020,imdb_id:'tt1234567',cast:'',...extra})
const raw=fixture()
const snapshot:VerifiedSeasonSnapshot={id:raw.id,tvmaze_id:1234,imdb_id:'tt1234567',kind:'tv',original_title:'Fixture',release_year:2020,counts:[[1,2],[3,2]],source:'https://www.tvmaze.com/shows/1234/fixture',audited_on:'2026-12-26'}
afterEach(()=>vi.unstubAllGlobals())

it('restores a provider identity only from an exact, independent TVmaze import',()=>{
  const row=fixture();expect(restoreImportedTvmazeIds([row],[raw])).toBe(1)
  expect(row).toMatchObject({id:raw.id,tvmaze_id:1234,imdb_id:raw.imdb_id,source_tvmaze:'https://www.tvmaze.com/shows/1234'})
  for(const copy of [fixture({release_year:2021}),fixture({original_title:'Other'}),fixture({imdb_id:'tt7654321'}),fixture({tmdb_type:'movie'}),fixture({catalog_duplicate_of:42})]){
    expect(restoreImportedTvmazeIds([copy],[raw])).toBe(0);expect(copy.tvmaze_id).toBeUndefined()
  }
  expect(restoreImportedTvmazeIds([fixture(),fixture({id:42,tvmaze_id:1234})],[raw])).toBe(0)
  expect(restoreImportedTvmazeIds([fixture()],[])).toBe(0)
})
it('accepts a newly reviewed IMDb only if its independently anchored import and evidence agree',()=>{
  const source='https://www.wikidata.org/wiki/Q123',row=fixture({source_identity_metadata:source}),withoutImdb=fixture({imdb_id:''})
  const proof:SeasonIdentityEvidence={id:raw.id,kind:'tv',type:'tv',year:2020,original_title:'Fixture',imdb_id:'tt1234567',source,source_id:1234,source_property:'P8600'}
  expect(restoreImportedTvmazeIds([row],[withoutImdb])).toBe(0)
  expect(restoreImportedTvmazeIds([row],[withoutImdb],[{...proof,source_id:1235}])).toBe(0)
  expect(restoreImportedTvmazeIds([row],[withoutImdb],[proof])).toBe(1)
})
it('extends verified episode counts without inventing gaps or replacing restricted editorial schemes',()=>{
  const row=fixture({tvmaze_id:1234,tmdb_seasons:'[[1,3],[2,1]]'})
  expect(applyVerifiedSeasonSnapshots([row],[snapshot])).toBe(1)
  expect(row.tmdb_seasons).toBe('[[1,3],[2,1],[3,2]]')
  for(const override of [{imdb_id:'tt7654321'},{tvmaze_id:999},{source:'https://example.test/episodes'},{source:'https://www.tvmaze.com/shows/999'},{original_title:'Other'},{counts:[[1,1],[1,2]]},{counts:[[1,0]]}] as Partial<VerifiedSeasonSnapshot>[]){
    const candidate=fixture({tvmaze_id:1234});expect(applyVerifiedSeasonSnapshots([candidate],[{...snapshot,...override}])).toBe(0);expect(candidate.tmdb_seasons).toBeUndefined()
  }
  const ranger=fixture({id:-1000794,imdb_id:'tt0106064',tvmaze_id:794,tmdb_seasons:'[[5,45],[6,43],[14,32]]'})
  expect(applyVerifiedSeasonSnapshots([ranger],[{...snapshot,id:ranger.id,tvmaze_id:794,imdb_id:'tt0106064',source:'https://www.tvmaze.com/shows/794',counts:[[1,60]]}])).toBe(0)
  expect(ranger.tmdb_seasons).toBe('[[5,45],[6,43],[14,32]]')
})
it('loads all 195 reviewed snapshot identities in the assembled catalog without breaking provider uniqueness',()=>{
  const root=new URL('../',import.meta.url),{localCatalog}=loadCatalogData(root)
  const records=JSON.parse(readFileSync(new URL('catalog-data/catalog-season-snapshot.json',root),'utf8')) as VerifiedSeasonSnapshot[]
  expect(records.length).toBeGreaterThanOrEqual(195)
  const byId=new Map(localCatalog.map(f=>[f.id,f]))
  for(const r of records){const f=byId.get(r.id);expect(f?.tvmaze_id,String(r.id)).toBe(r.tvmaze_id);const counts=new Map(readSeasonCounts(f?.tmdb_seasons));for(const [season,count] of r.counts)expect(counts.get(season)??0,`${r.id}:${season}`).toBeGreaterThanOrEqual(count)}
  const active=localCatalog.filter(f=>!f.catalog_duplicate_of&&publicMovieVisible(f))
  const anchors=active.filter(f=>f.tmdb_type==='tv'&&Number(f.tvmaze_id)>0).map(f=>Number(f.tvmaze_id));expect(new Set(anchors).size).toBe(anchors.length)
  expect(byId.get(-1005814)).toMatchObject({id:-1005814,imdb_id:'tt0074016',tvmaze_id:5814})
  expect(byId.get(-1050907)).toMatchObject({id:-1050907,tmdb_seasons:'[[1,10]]'})
  expect(byId.get(-1008161)).toMatchObject({id:-1008161,tmdb_seasons:'[[1,10],[2,10],[3,6]]'})
  for(const [id,maze,count] of [[1000225634,68626,9],[1000286801,86754,8],[1000299939,87597,8]])expect(byId.get(id)).toMatchObject({id,tvmaze_id:maze,imdb_id:'',tmdb_seasons:JSON.stringify([[1,count]])})
})
function get(api:ReturnType<typeof createCatalogApi>,url:string):Promise<any>{return new Promise((resolve,reject)=>{
  const response={destroyed:false,writeHead(status:number){if(status!==200)reject(new Error(`${status} ${url}`))},end(body:string){resolve(JSON.parse(body))}} as unknown as ServerResponse
  api({method:'GET',url} as IncomingMessage,response,()=>reject(new Error('Unknown route '+url)))
})}
it('uses a restored TVmaze anchor on the episode route and retains a verified snapshot during provider outage',async()=>{
  const {localCatalog,collectionByFilm,hiveOnly}=loadCatalogData(new URL('../',import.meta.url))
  const request=vi.fn(async (url:string)=>{
    if(url.includes('/lookup/'))return new Response('',{status:404})
    if(url.includes('/shows/5814/'))return new Response(JSON.stringify(url.endsWith('/seasons')?[]:[{season:1,number:1,name:'Fixture'}]))
    return new Response('',{status:503})
  })
  vi.stubGlobal('fetch',request)
  const api=createCatalogApi(localCatalog,collectionByFilm,hiveOnly)
  const row=await get(api,'/api/catalog/item?basic=1&id=-1005814');expect(row.film.tvmaze_id).toBe(5814)
  const response=await get(api,'/api/catalog/episodes?id=-1005814');expect(response.some((e:any)=>e.season===1&&e.episode===1&&e.name==='Fixture')).toBe(true)
  expect(request.mock.calls.some(([url])=>url.includes('/lookup/'))).toBe(false)
  const offline=await get(api,'/api/catalog/episodes?id=-1000562');expect(offline).toHaveLength(551)
  expect(offline.at(-1)).toMatchObject({season:26,episode:7})
})

it('anchors a separately verified positive TMDB series card without borrowing an IMDb',()=>{
  const row=fixture({id:1000005678,tmdb_id:5678,imdb_id:''})
  const record={...snapshot,id:row.id,tmdb_id:5678,imdb_id:''}
  expect(applyVerifiedSeasonSnapshots([row],[{...record,tmdb_id:5679}])).toBe(0)
  expect(applyVerifiedSeasonSnapshots([row],[record])).toBe(1)
  expect(row).toMatchObject({id:1000005678,tmdb_id:5678,tvmaze_id:1234,imdb_id:'',tmdb_seasons:'[[1,2],[3,2]]',source_tvmaze:record.source})
})

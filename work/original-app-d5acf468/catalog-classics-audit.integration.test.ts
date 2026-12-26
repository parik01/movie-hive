// @vitest-environment node
import { afterEach, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { loadCatalogData } from './catalog-data'
import { createCatalogApi } from './catalog-api'
import { publicMovieVisible } from './app/cmps/views/film/view/catalog-era'
import { episodesFromSeasonCounts } from './app/cmps/views/film/view/episode-provider'

afterEach(()=>vi.unstubAllGlobals())
const root=new URL('../',import.meta.url)
function request(api:ReturnType<typeof createCatalogApi>,url:string):Promise<any>{return new Promise((resolve,reject)=>{
  const res={destroyed:false,writeHead(status:number){if(status!==200)reject(new Error(String(status)))},end(body:string){resolve(JSON.parse(body))}} as unknown as ServerResponse
  api({method:'GET',url} as IncomingMessage,res,()=>reject(new Error('Unmatched route '+url)))
})}
it('restores explicitly requested titles with exact identities, posters and no duplicate cards',async()=>{
  vi.stubGlobal('fetch',vi.fn(()=>{throw Error('No external network in catalog regression test')}))
  const {localCatalog,collectionByFilm,hiveOnly}=loadCatalogData(root),api=createCatalogApi(localCatalog,collectionByFilm,hiveOnly)
  const snapshot=JSON.parse(readFileSync(new URL('catalog-data/catalog-classics-audit.json',root),'utf8')) as Array<{title:string;kind:string;imdb_id:string;tmdb_id:number}>
  expect(snapshot).toHaveLength(36)
  for(const entry of snapshot){
    const found=localCatalog.filter(f=>!f.catalog_duplicate_of&&f.imdb_id===entry.imdb_id)
    expect(found,entry.title).toHaveLength(1)
    expect(found[0],entry.title).toMatchObject({title:entry.title,kind:entry.kind,tmdb_id:entry.tmdb_id,editorial_classic:1})
    expect(publicMovieVisible(found[0]),entry.title).toBe(true)
    expect(found[0].poster_url||found[0].poster_path,entry.title).toBeTruthy()
    const response=await request(api,`/api/catalog/item?basic=1&id=${found[0].id}`)
    expect(response.film.imdb_id,entry.title).toBe(entry.imdb_id)
  }
  const school=localCatalog.find(f=>f.imdb_id==='tt0068304')!
  expect(school).toMatchObject({id:-1040059,tmdb_type:'tv',tmdb_id:85252,tvmaze_id:40059})
  expect(episodesFromSeasonCounts(school.tmdb_seasons).length).toBe(4)
  console.log('Reviewed editorial rows:',snapshot.length,'public total:',localCatalog.filter(f=>!f.catalog_duplicate_of&&publicMovieVisible(f)).length)
})
it('separates formerly mislabelled releases and preserves the original providers and internal IDs',async()=>{
  const {localCatalog,collectionByFilm,hiveOnly}=loadCatalogData(root),api=createCatalogApi(localCatalog,collectionByFilm,hiveOnly)
  const cases=[[9472,'tt0364725','Вышибалы'],[10762,'tt0364751','Трое в каноэ'],[4256,'tt0306047','Очень страшное кино 3'],[12090,'tt0305711','Молодожёны'],[17336,'tt1082601','Бой без правил'],[17927,'tt1083456','Зажги этим летом!']] as const
  for(const [id,imdb,title] of cases){const card=await request(api,`/api/catalog/item?basic=1&id=${id}`);expect(card.film).toMatchObject({id,tmdb_id:id,imdb_id:imdb,title});expect(publicMovieVisible(card.film)).toBe(true)}
  const kingsman=await request(api,'/api/catalog/item?basic=1&id=207703')
  expect(kingsman.film).toMatchObject({id:207703,tmdb_id:207703,imdb_id:'tt2802144',festival_premiere:'2014-12-13'})
  expect(Number(kingsman.film.release_year)).toBe(2015)
})
it('adds only two unambiguous animated-special IMDb identities, not duplicate candidates',()=>{
  const {localCatalog}=loadCatalogData(root),byId=new Map(localCatalog.map(f=>[f.id,f]))
  expect(byId.get(1788735)).toMatchObject({imdb_id:'tt43665190',tmdb_id:1788735,tmdb_type:'movie'})
  expect(byId.get(1802674)).toMatchObject({imdb_id:'tt49317723',tmdb_id:1802674,tmdb_type:'movie'})
  for(const id of [1147411,1750432])expect(byId.get(id)?.imdb_id).toBeFalsy()
})

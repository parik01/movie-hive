// @vitest-environment node
import { expect,it } from 'vitest'
import { loadCatalogData } from './catalog-data'
import { createCatalogApi } from './catalog-api'
import { verifiedFilmContinuities } from './app/cmps/views/film/view/verified-film-continuities'
import { loadFranchiseRegistry,indexedFilmIds } from './app/cmps/views/film/view/franchise-order'
import { publicAnimationVisible,publicRussianAudioVisible,publicMovieVisible } from './app/cmps/views/film/view/catalog-era'
import type { IncomingMessage,ServerResponse } from 'node:http'

it('links every existing member of reviewed collections from its actual catalog card',async()=>{
 const {localCatalog,collectionByFilm,hiveOnly}=loadCatalogData(new URL('../',import.meta.url))
 const api=createCatalogApi(localCatalog,collectionByFilm,hiveOnly)
 const byId=new Map(localCatalog.map(f=>[f.id,f]))
 const visible=(id:number)=>{const f=byId.get(id);return !!f&&!f.catalog_duplicate_of&&publicAnimationVisible(f)&&publicRussianAudioVisible(f)}
 function get(url:string):Promise<any>{return new Promise((resolve,reject)=>{
  const res={destroyed:false,writeHead(status:number){expect(status).toBe(200)},end(s:string){resolve(JSON.parse(s))}} as unknown as ServerResponse
  api({url,method:'GET'} as IncomingMessage,res,()=>reject(Error('route')))
 })}
 const registry=await loadFranchiseRegistry(); const allIds=registry.flatMap(g=>[...g.ids]);expect(new Set(allIds).size).toBe(allIds.length)
 for(const group of verifiedFilmContinuities){
  const members=group.ids.filter(visible)
  for(const id of members){
   expect(byId.get(id)?.tmdb_type,`${group.key}:${id}`).toBe('movie')
   expect(await indexedFilmIds(id)).toEqual(group.ids)
   const response=await get('/api/catalog/item?basic=1&id='+id)
   expect(response.film.id).toBe(id)
   expect(response.related.map((f:{id:number})=>f.id),`${group.key}:${id}`).toEqual(members.filter(other=>other!==id))
  }
  if(members.length>=2){const series=await get('/api/catalog/series?ids='+members.join(','));expect(series).toHaveLength(1);expect(series[0].members.map((f:{id:number})=>f.id)).toEqual(members)}
 }
 const poirot=byId.get(945729)!;expect(poirot).toMatchObject({imdb_id:'tt22687790',title:'Призраки в Венеции',release_year:2023,tmdb_id:945729});expect(publicMovieVisible(poirot)).toBe(true);expect(poirot.poster_url).toMatch(/^https:\/\/thumb\.wikimedia\.org\//)
 for(const [id,world,member] of [[124905,'monsterverse',-1060090],[384018,'fast-furious-world',9799],[479455,'men-in-black-world',607],[402900,'oceans-world',161],[424783,'transformers-live-world',1858],[1315772,'despicable-me',211672]]){
  const d=await get('/api/catalog/item?basic=1&id='+id);expect(d.cinematicUniverse.key).toBe(world);expect(d.cinematicUniverse.items.map((f:{id:number})=>f.id)).toContain(member)
 }
 const exclusions=[[545609,326425],[736526,26914],[481084,2907],[297762,15359],[284052,14830],[10665,1010600],[65754,15472],[424783,698687]] as const
 for(const [a,b] of exclusions)expect(await indexedFilmIds(a)).not.toContain(b)
},30000)

// @vitest-environment node
import { afterEach, expect, it, vi } from 'vitest'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { loadCatalogData } from './catalog-data'
import { createCatalogApi } from './catalog-api'
import { groupedFilmFranchises, groupedFilmMovies, legacyFilmGroupFor, legacyCatalogEntryKind } from './app/cmps/views/film/view/legacy-film-groups'
import { publicMovieVisible } from './app/cmps/views/film/view/catalog-era'
import { knownFilmSeriesFor, loadFranchiseRegistry } from './app/cmps/views/film/view/franchise-order'

afterEach(()=>vi.unstubAllGlobals())
it('restores all 69 verified film identities and reciprocal release-ordered links without rewriting legacy collection IDs', async()=>{
  const fetchMock=vi.fn(()=>{throw Error('No external media or metadata requests in offline integration test')});vi.stubGlobal('fetch',fetchMock)
  const {localCatalog,collectionByFilm,hiveOnly}=loadCatalogData(new URL('../',import.meta.url))
  const byId=new Map(localCatalog.map(f=>[f.id,f]));const api=createCatalogApi(localCatalog,collectionByFilm,hiveOnly)
  const get=(url:string):Promise<any>=>new Promise((resolve,reject)=>{
    const response={destroyed:false,writeHead(status:number){expect(status).toBe(200)},end(body:string){resolve(JSON.parse(body))}} as unknown as ServerResponse
    api({method:'GET',url} as IncomingMessage,response,()=>reject(Error('Unhandled request')))
  })
  expect(groupedFilmMovies).toHaveLength(69)
  expect(new Set(groupedFilmMovies.map(f=>f.imdb_id)).size).toBe(69)
  for(const record of groupedFilmMovies){const row=byId.get(record.id)!;expect(row).toMatchObject({id:record.id,imdb_id:record.imdb_id,tmdb_type:'movie',tmdb_id:record.tmdb_id,poster_path:record.poster_path});expect(publicMovieVisible(row),String(row.id)).toBe(true)}
  const groups=[...groupedFilmFranchises,legacyFilmGroupFor(-1070770)!]
  const registry=await loadFranchiseRegistry()
  for(const group of groups){
    const root=byId.get(group.rootId)!;expect(root.id).toBe(group.rootId);expect(root.catalog_duplicate_of).toBeFalsy();expect(publicMovieVisible(root)).toBe(false);expect(legacyCatalogEntryKind(root.id)).toBe('collection')
    const legacy=await get(`/api/catalog/item?id=${root.id}`);expect(legacy.film.id).toBe(root.id);expect(legacy.collectionName).toBe(group.title);expect(legacy.related.map((f:any)=>f.id)).toEqual(group.ids)
    expect(await get(`/api/catalog/episodes?id=${root.id}`)).toEqual([])
    for(const id of group.ids){expect(knownFilmSeriesFor(id)?.ids,`${id}`).toEqual(group.ids);const card=await get(`/api/catalog/item?basic=1&id=${id}`);expect(card.related.map((f:any)=>f.id),`${id}`).toEqual(group.ids.filter(other=>other!==id))}
    expect(registry.some(g=>g.ids.length===group.ids.length&&g.ids.every((id,i)=>id===group.ids[i]))).toBe(true)
  }
  for(const id of [-1050907,1000225634,1000286801,1000299939]){const card=await get(`/api/catalog/item?basic=1&id=${id}`);expect(card.related.map((f:any)=>f.id)).toEqual([-1050907,1000225634,1000286801,1000299939].filter(f=>f!==id));expect(publicMovieVisible(byId.get(id)!)).toBe(true)}
  const terror=await get('/api/catalog/item?basic=1&id=1000323903');expect(terror.film.id).toBe(1000323903);expect(terror.related.map((f:any)=>f.id)).toEqual([-1008161]);expect(publicMovieVisible(byId.get(1000323903)!)).toBe(false)
  expect(publicMovieVisible(byId.get(1000328134)!)).toBe(false)
  expect(fetchMock).not.toHaveBeenCalled()
},120_000)

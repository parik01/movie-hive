// @vitest-environment node
import {expect,it} from 'vitest'
import {loadCatalogData} from './catalog-data'
import {readFileSync} from 'node:fs'
it('assembles reviewed metadata on the same IDs without deleting anime',()=>{
 const root=new URL('../',import.meta.url), data=loadCatalogData(root), rows=new Map(data.localCatalog.map(f=>[f.id,f]))
 const updates=JSON.parse(readFileSync(new URL('catalog-data/film-metadata-enrichment.json',root),'utf8'))
 expect(Object.keys(updates).length).toBeGreaterThanOrEqual(63)
 for(const update of Object.values(updates) as {id:number;imdb_id?:string;mal_id?:number;original_title?:string;tmdb_seasons?:string;overview?:string;cast?:string;director?:string}[]){
  const row=rows.get(update.id);expect(row).toBeDefined()
  if(update.imdb_id)expect(row!.imdb_id).toBe(update.imdb_id)
  if(update.mal_id){expect(row!.kind).toBe('anime');expect(-2000000-row!.id).toBe(update.mal_id)}
  for(const field of ['overview','cast','director','tmdb_seasons'] as const)if(update[field])expect(row![field]).toBeTruthy()
 }
 expect(rows.get(1304313)?.imdb_id).toBe('tt32612507')
 expect(rows.get(-3266437)?.overview).toBeTruthy()
})

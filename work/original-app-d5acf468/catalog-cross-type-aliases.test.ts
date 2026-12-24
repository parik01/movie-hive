import {expect,it,vi} from 'vitest'
import {applyCrossTypeMovieAliases} from './catalog-cross-type-aliases'
import {createCatalogApi} from './catalog-api'
import type {CatalogFilm} from './app/cmps/views/film/view/local-catalog'
import type { IncomingMessage, ServerResponse } from 'node:http'
const movie={id:497582,title:'Энола Холмс',imdb_id:'tt7846844',tmdb_id:497582,kind:'movie',tmdb_type:'movie',release_year:2020,vote_count:300,cast:''} as CatalogFilm
const wrong={...movie,id:-1055261,kind:'tv',tmdb_type:'tv',tmdb_id:undefined} as unknown as CatalogFilm
it('hides only explicitly verified duplicate without deleting the previous card',async()=>{
 const rows=[{...movie},{...wrong}];applyCrossTypeMovieAliases(rows)
 expect(rows[1].catalog_duplicate_of).toBe(497582);expect(rows).toHaveLength(2)
 const api=createCatalogApi(rows,{})
 const request=(url:string)=>new Promise<any>(resolve=>api({url,method:'GET'} as IncomingMessage,{writeHead:vi.fn(),end:(body:string)=>resolve(JSON.parse(body)),destroyed:false} as unknown as ServerResponse,()=>resolve(null)))
 expect((await request('/api/catalog?kind=all')).items.map((f:CatalogFilm)=>f.id)).toEqual([497582])
 expect((await request('/api/catalog/item?id=-1055261&basic=1')).film.id).toBe(497582)
 expect((await request('/api/catalog/library-aliases')).aliases['-1055261']).toMatchObject({id:497582,sourceType:'tv',type:'movie',sourceImdb:'tt7846844'})
 const mismatched=[{...movie},{...wrong,imdb_id:'tt9999999'}];applyCrossTypeMovieAliases(mismatched);expect(mismatched[1].catalog_duplicate_of).toBeUndefined()
})

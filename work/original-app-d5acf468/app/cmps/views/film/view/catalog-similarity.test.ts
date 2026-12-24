import {expect,it} from 'vitest'
import {rankRelatedTitles} from './catalog-similarity'
import type {CatalogFilm} from './local-catalog'
const row=(id:number,props:Partial<CatalogFilm>={}):CatalogFilm=>({id,title:'Fixture '+id,kind:'tv',tmdb_type:'tv',release_year:2008,genres:'Drama, Crime',cast:'',...props})
it('prefers shared performers, director and genre rather than a recent release with one genre',()=>{
 const src=row(1,{cast:'Actor A',director:'Director A',keywords:'crime, moral dilemma',imdb_id:'tt12345'})
 const result=rankRelatedTitles(src,[row(2,{release_year:2026,genres:'Drama'}),row(3,{cast:'Actor A',director:'Director A',keywords:'moral dilemma'}),row(4,{imdb_id:'tt12345'}),row(5,{catalog_duplicate_of:3}),row(6,{kind:'movie',tmdb_type:'movie'}),row(7,{director:'Director A'})],new Set([7]))
 expect(result.map(f=>f.id)).toEqual([3,2])
})

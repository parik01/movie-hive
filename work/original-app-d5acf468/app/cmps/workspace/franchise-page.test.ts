import {describe,it,expect} from 'vitest'
import {franchiseContent,franchiseWatched} from './franchise-page'
import type {CatalogDetails} from '../views/film/view/local-catalog'
describe('franchise page',()=>{
 const film={id:10,title:'First',release_year:2010,cast:'',imdb_id:'tt1234567'}
 const sequel={id:20,title:'Second',release_year:2015,imdb_id:'tt1234568'}
 const other={id:30,title:'Spin-off',release_year:2013}
 const details:CatalogDetails={film,related:[sequel,{...sequel,id:21}],franchiseIds:[10,20,40],collectionName:'Series',cinematicUniverse:{title:'World',items:[other,sequel]},connectedStories:{title:'Story',items:[{...other,relation:'Спин-офф'}]}}
 it('preserves canonical part order, deduplicates provider aliases and reports missing parts',()=>{
  const page=franchiseContent(details,'series')
  expect(page.title).toBe('Series');expect(page.items.map(x=>x.id)).toEqual([10,20]);expect(page.missing).toEqual([40])
 })
 it('keeps cinematic universes separate from related stories',()=>{
  expect(franchiseContent(details,'world').items.map(x=>x.id)).toEqual([10,30,20])
  expect(franchiseContent(details,'story').items.map(x=>x.id)).toEqual([10,30])
 })
})

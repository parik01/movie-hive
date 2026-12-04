import { expect,it,vi } from 'vitest'
import { createPersonCreditsLookup, personCreditKeys } from './catalog-person-credits'
it('merges exact person film and TV credits, caches lookups, and never guesses by title',async()=>{
 const mock=vi.fn(async (url:string)=>{
  const body=url.includes('/search/person')?{results:[{id:1,name:'Taron Egerton'},{id:2,name:'Taron Egerton Jr.'}]}:url.includes('/combined_credits')?{cast:[{id:10,media_type:'movie'},{id:20,media_type:'tv'}]}:url.includes('/search/people')?[{person:{id:3,name:'Taron Egerton'}}]:[{_embedded:{show:{id:30,externals:{imdb:'tt1234567'}}}}]
  return new Response(JSON.stringify(body))
 })
 const lookup=createPersonCreditsLookup('test',mock as typeof fetch)
 expect([...await lookup('Taron Egerton')].sort()).toEqual(['imdb:tt1234567','maze:30','movie:10','tv:20'])
 expect(await lookup('Taron Egerton')).toEqual(await lookup('Taron Egerton'))
 expect(mock).toHaveBeenCalledTimes(4)
 expect(personCreditKeys({id:-1000030,tmdb_type:'tv',tmdb_id:20,imdb_id:'tt1234567',cast:'',title:'Test'})).toEqual(['tv:20','maze:30','imdb:tt1234567'])
})

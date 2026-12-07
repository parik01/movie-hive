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

it('uses one cache and one provider identity for localized Oscar Isaac names',async()=>{
 const mock=vi.fn(async(url:string)=>new Response(JSON.stringify(url.includes('/search/person')?{results:[{id:7,name:'Oscar Isaac'}]}:url.includes('/combined_credits')?{cast:[{id:10,media_type:'movie'}]}:url.includes('/search/people')?[{person:{id:8,name:'Oscar Isaac'}}]:[])))
 const lookup=createPersonCreditsLookup('test',mock as typeof fetch)
 expect([...await lookup('Оскар Айзек')]).toEqual(['movie:10'])
 expect([...await lookup('Oscar Isaac')]).toEqual(['movie:10'])
 expect(mock).toHaveBeenCalledTimes(4)
})
it('verifies unfamiliar localized names using provider aliases rather than accepting fuzzy results',async()=>{
 const mock=vi.fn(async(url:string)=>new Response(JSON.stringify(url.includes('/search/person')?{results:[{id:42,name:'Different Script'},{id:43,name:'Other Person'}]}:url.includes('/person/42?')?{also_known_as:['Пример Имени']}:url.includes('/person/43?')?{also_known_as:['Другое Имя']}:url.includes('/combined_credits')?{cast:[{id:20,media_type:'tv'}]}:[])))
 expect([...await createPersonCreditsLookup('test',mock as typeof fetch)('Пример Имени')]).toEqual(['tv:20'])
})

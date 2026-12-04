import {it,expect,vi} from 'vitest'
import {createCatalogCreditsLookup,mergeCatalogCredits} from './catalog-credits'
const film={id:1137350,tmdb_id:1137350,tmdb_type:'movie',kind:'movie',title:'Финикийская схема',original_title:'The Phoenician Scheme',release_year:2025,cast:''}
it('extracts actual director jobs and preserves known credits',()=>{
  const result=mergeCatalogCredits({...film,cast:'Tom Hanks'}, {cast:[{name:'Benicio del Toro',profile_path:'/actor.jpg'}],crew:[{name:'Wes Anderson',job:'Director'},{name:'Producer',job:'Producer'}]})
  expect(result.cast).toBe('Benicio del Toro|Tom Hanks');expect(result.director).toBe('Wes Anderson')
  expect(JSON.parse(String(result.people_photos))['Benicio del Toro']).toBe('/actor.jpg')
})
it('checks movie identity before applying credits and reuses requests',async()=>{
  const mock=vi.fn(async()=>new Response(JSON.stringify({original_title:'The Phoenician Scheme',release_date:'2025-05-23',credits:{cast:[{name:'Michael Cera'}],crew:[{name:'Wes Anderson',job:'Director'}]}})))
  const load=createCatalogCreditsLookup('test',mock)
  expect(await load(film)).toMatchObject({cast:'Michael Cera',director:'Wes Anderson'})
  await load(film);expect(mock).toHaveBeenCalledTimes(1)
  expect(await createCatalogCreditsLookup('test',mock)({...film,original_title:'Unrelated'})).toEqual({})
})
it('extracts directors from aggregate TV crew without treating creators as directors',()=>{
 expect(mergeCatalogCredits({...film,tmdb_type:'tv'},{crew:[{name:'Director',jobs:[{job:'Director'}]},{name:'Writer',jobs:[{job:'Writer'}]}]}).director).toBe('Director')
})

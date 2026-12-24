import {afterEach,expect,it,vi} from 'vitest'
import {createCatalogApi} from './catalog-api'
import type {CatalogFilm} from './app/cmps/views/film/view/local-catalog'
import type {IncomingMessage,ServerResponse} from 'node:http'
const film={id:-3266437,title:'ДМБ',kind:'movie',tmdb_type:'movie',imdb_id:'tt0266437',release_year:2000,cast:'',editorial_classic:1} as CatalogFilm
afterEach(()=>{vi.unstubAllEnvs();vi.unstubAllGlobals()})
const request=()=>new Promise<{status:number;headers:Record<string,string>}>(resolve=>{let status=0,headers:Record<string,string>={};const api=createCatalogApi([film],{});api({url:'/api/catalog/poster?id=-3266437',method:'GET'} as IncomingMessage,{writeHead:(s:number,h:Record<string,string>)=>{status=s;headers=h},end:()=>resolve({status,headers}),destroyed:false} as unknown as ServerResponse,()=>resolve({status:0,headers:{}}))})
it('resolves a missing classic poster by exact IMDb and release year, never as anime',async()=>{
 vi.stubEnv('MOVIE_HIVE_TMDB_TOKEN','fixture')
 const fetchMock=vi.fn().mockImplementation(async(input:URL|string)=>new Response(JSON.stringify(String(input).includes('/find/')?{movie_results:[{id:64266,release_date:'2000-03-31'}]}:{external_ids:{imdb_id:'tt0266437'},release_date:'2000-03-31',poster_path:'/fixture.jpg'})))
 vi.stubGlobal('fetch',fetchMock)
 const result=await request();expect(result.status).toBe(302);expect(result.headers.Location).toBe('https://image.tmdb.org/t/p/w500/fixture.jpg')
 expect(fetchMock.mock.calls.every(c=>String(c[0]).includes('api.themoviedb.org'))).toBe(true)
})
it('does not return a poster from a conflicting release',async()=>{
 vi.stubEnv('MOVIE_HIVE_TMDB_TOKEN','fixture')
 vi.stubGlobal('fetch',vi.fn().mockImplementation(async(input:URL|string)=>new Response(JSON.stringify(String(input).includes('/find/')?{movie_results:[{id:64266,release_date:'2000-03-31'}]}:{external_ids:{imdb_id:'tt9999999'},release_date:'2000-03-31',poster_path:'/wrong.jpg'}))))
 expect((await request()).status).toBe(404)
})

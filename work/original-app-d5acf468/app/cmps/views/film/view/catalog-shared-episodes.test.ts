import {afterEach,expect,it,vi} from 'vitest'
import {loadCatalogEpisodes,loadCatalogCore,invalidateCatalogEpisodes} from './local-catalog'
afterEach(()=>vi.unstubAllGlobals())
it('coalesces duplicate episode lookups, caches the resolved list, and isolates cancellation',async()=>{
 const fetchMock=vi.fn().mockImplementation(async()=>new Response(JSON.stringify([{season:1,episode:1,title:'Fixture'}])))
 vi.stubGlobal('fetch',fetchMock)
 const a=new AbortController(),b=new AbortController(),c=new AbortController()
 const first=loadCatalogEpisodes(99999,'tt1234567',a.signal), second=loadCatalogEpisodes(99999,'tt1234567',b.signal)
 a.abort()
 await expect(first).rejects.toBeDefined();expect(await second).toMatchObject([{season:1,episode:1}])
 expect((await loadCatalogEpisodes(99999,'tt1234567',c.signal)).length).toBe(1);expect(fetchMock).toHaveBeenCalledTimes(1)
 invalidateCatalogEpisodes(99999);await loadCatalogEpisodes(99999,'tt1234567',c.signal);expect(fetchMock).toHaveBeenCalledTimes(2)
})
it('shares the core detail request so the page can display it before optional related enrichment',async()=>{
 const data={film:{id:99,title:'Fixture',cast:''},related:[]}
 const f=vi.fn().mockImplementation(async()=>new Response(JSON.stringify(data)));vi.stubGlobal('fetch',f)
 const [a,b]=await Promise.all([loadCatalogCore(99),loadCatalogCore(99)])
 expect(a).toEqual(data);expect(b).toEqual(data);expect(f).toHaveBeenCalledTimes(1)
})

import { describe,expect,it } from 'vitest'
import { createChoiceRoomApi } from './choice-room-api'
import { defaultRoomSettings,type ChoiceState } from './choice-games'
import type { CatalogFilm } from './app/cmps/views/film/view/local-catalog'
const fixtures=Array.from({length:12},(_,i)=>({id:900001+i,title:'Фильм '+i,kind:'movie',tmdb_type:'movie',cast:'',genres:'Drama',vote_average:8,release_year:2020,runtime:110,overview:'История',poster_path:'/poster.jpg'})) as CatalogFilm[]
const players=['0a123456-1234-4123-8123-123456789abc','0b123456-1234-4123-8123-123456789abc']
describe('online room result and replay',()=>{
  it('records a first-ballot match despite later skips and replays the same settings',async()=>{
    const engine=createChoiceRoomApi(fixtures)
    let code=''
    const call=async(player:number,action:string,body:object={})=>{
      const req={url:'/api/choice-room?'+new URLSearchParams({code,action}),method:action?'POST':'GET',headers:{'x-room-player':players[player]},setEncoding:()=>{},async *[Symbol.asyncIterator](){yield JSON.stringify(body)}}
      let status=500,data:ChoiceState|undefined
      const res={writeHead(value:number){status=value},end(value:string){data=JSON.parse(value)}}
      await engine(req as unknown as Parameters<typeof engine>[0],res as unknown as Parameters<typeof engine>[1],()=>{})
      expect(status).toBe(200)
      return data!
    }
    const settings={...defaultRoomSettings,watched:'any' as const,duration:'evening' as const}
    let state=await call(0,'create',{mode:'vote',settings,watched:[fixtures[0].id]})
    code=state.code
    state=await call(1,'join',{mode:'vote',watched:[fixtures[1].id]})
    for(let i=0;i<5;i++){
      const value=i===0?'yes':'skip'
      expect([fixtures[0].id,fixtures[1].id]).not.toContain(state.options[0]?.film?.id)
      state=await call(0,'vote',{revision:state.revision,value});state=await call(1,'vote',{revision:state.revision,value})
    }
    expect(state.phase).toBe('done');expect(state.result?.firstTry).toBe(true)
    const originalId=state.result?.id
    state=await call(0,'restart',{revision:state.revision});state=await call(1,'restart',{revision:state.revision})
    expect(state.settings).toEqual(settings);expect(state.result).toBeUndefined();expect(state.code).toBe(code)
    expect(originalId).toBeTruthy()
  })
})

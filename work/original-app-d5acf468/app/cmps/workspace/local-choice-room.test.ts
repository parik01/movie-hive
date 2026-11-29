import { afterEach, describe, expect, it, vi } from 'vitest'
import { localChoiceRequest,hasLocalRoom } from './local-choice-room'
import { defaultRoomSettings,type ChoiceMode } from '../../../choice-games'
const player='0a123456-1234-4123-8123-123456789abc'
const catalog=Array.from({length:32},(_,index)=>({id:700000+index,title:'Фильм '+index,kind:'movie',tmdb_type:'movie',cast:'',genres:'Drama, Action, Comedy',vote_average:7.8,release_year:2020,runtime:110,poster_path:'/poster.jpg',overview:'Герои отправляются в далёкое путешествие, чтобы раскрыть тайну и найти дорогу домой.'}))
afterEach(()=>vi.unstubAllGlobals())
describe('browser choice rooms',()=>{
  it.each(['vote','elimination','evening','veto','blind','chain','envelopes','tournament'] as ChoiceMode[])('creates practice room for %s',async mode=>{
    vi.stubGlobal('fetch',vi.fn(async()=>new Response(JSON.stringify(catalog))))
    const state=await localChoiceRequest(player,'','practice',{mode,settings:defaultRoomSettings})
    expect(state.practice).toBe(true);expect(state.players).toBe(2);expect(hasLocalRoom(state.code)).toBe(true)
    expect(state.mode).toBe(mode)
    await localChoiceRequest(player,state.code,'leave',{})
    expect(hasLocalRoom(state.code)).toBe(false)
  })
  it('completes solo voting without a remote room server',async()=>{
    const fetchMock=vi.fn(async()=>new Response(JSON.stringify(catalog)));vi.stubGlobal('fetch',fetchMock)
    let state=await localChoiceRequest(player,'','practice',{mode:'vote',settings:defaultRoomSettings})
    for(let i=0;i<5&&state.phase==='vote'&&!state.voteFinal;i++)state=await localChoiceRequest(player,state.code,'vote',{revision:state.revision,value:'yes'})
    if(state.voteFinal)state=await localChoiceRequest(player,state.code,'pick',{revision:state.revision,key:state.options[0].key})
    expect(state.phase).toBe('done');expect(state.winner).toBeTruthy()
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
})

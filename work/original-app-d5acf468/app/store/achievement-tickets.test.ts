import { describe,expect,it } from 'vitest'
import { achievementProgress,completedSeriesEpisodes,ticketIds } from './achievement-tickets'
import { findFranchiseAward, isEpisodeComplete } from './library'
import { thematicAchievements,viewingInsights } from './viewing-insights'

describe('consistent achievement progress',()=>{
  const counts='[[1,12],[2,12]]'
  const details={id:123,title:'Тестовый сериал',kind:'tv',tmdb_type:'tv',tmdb_seasons:counts}
  it('counts completed earlier seasons without double counting explicit playback',()=>{
    const entry={details,progress:{season:2,episode:10},playback:{'1:2':{completed:true,time:0,duration:100,updatedAt:10},'2:11':{completed:true,time:0,duration:100,updatedAt:11}}}
    const expected=Array.from({length:24},(_,i)=>({season:i<12?1:2,episode:i%12+1})).filter(ep=>isEpisodeComplete(entry,ep)).length
    expect(expected).toBe(23)
    expect(achievementProgress({'123':entry},[])['episode-by-episode']).toBe(expected)
    expect(completedSeriesEpisodes(entry)).toBe(12) // 10 inferred in current season + 2 explicit completions; earlier unknown length not invented
    expect(completedSeriesEpisodes({...entry,watched:true},counts)).toBe(24)
  })
  it('unites actual viewing days and explicitly dated marks without counting duplicates',()=>{
    const watchedAt=new Date(2026,11,24,12).getTime()
    const films={'1':{watched:true,watchedAt,details:{id:1,title:'Film',kind:'movie'},watchDays:{'2026-12-23':{movie:true as const},'2026-12-24':{movie:true as const}}},'2':{watched:true,watchedAt,details:{id:2,title:'Film 2',kind:'movie'},watchDays:{'2026-12-24':{movie:true as const}}}}
    expect(achievementProgress(films,[])['long-road']).toBe(2)
    expect(achievementProgress(films,[])['double-feature']).toBe(2)
  })
  it('does not count the legacy offline quick-vote as an online result',()=>{
    const results={vote:{id:'vote',date:1,firstTry:true},'AB12CD34:123:1':{id:'AB12CD34:123:1',date:123,firstTry:true}}
    const progress=achievementProgress({},[],results)
    expect(progress['together-first-try']).toBe(1)
    expect(ticketIds).toHaveLength(40)
  })
  it('retains the original issued award when a confirmed series gains a lower ID',()=>{
    const award={title:'Киносерия',earnedAt:1234,total:2}
    const films={'20':{franchiseAwards:{'franchise:20':award}}}
    expect(findFranchiseAward(films,'franchise:10',[10,20,30],'Киносерия')).toEqual({key:'franchise:20',award})
    expect(findFranchiseAward(films,'franchise:10',[10,20,30],'Другая серия')).toBeUndefined()
  })
  it('counts the twentieth century precisely',()=>{
    const films=Object.fromEntries([1899,1900,1901,2000,2001].map((year,i)=>[i,{watched:true,details:{id:i,title:'Test',kind:'movie',release_year:year}}]))
    expect(thematicAchievements(viewingInsights(films)).find(item=>item.key==='classic')?.count).toBe(2)
  })
})

import { describe,expect,it } from 'vitest'
import { viewingInsights,thematicAchievements } from './viewing-insights'
import { mergeWatchSessions,createWatchActivityTracker } from './watch-history'
describe('actual viewing statistics',()=>{
  it('unions independent sessions and keeps the latest cumulative total without double counting',()=>{
    const a={'2026-11-27':{a:{key:'movie',seconds:30,nightSeconds:20}}}
    const b={'2026-11-27':{a:{key:'movie',seconds:60,nightSeconds:30},b:{key:'movie',seconds:40,nightSeconds:0}}}
    const sessions=mergeWatchSessions(a,b)
    const stats=viewingInsights({'1':{watched:true,watchSessions:sessions,details:{id:1,title:'Film',kind:'movie',tmdb_type:'movie',genres:'Horror'}}},2026)
    expect(stats.seconds).toBe(100)
    expect(stats.yearSeconds).toBe(100)
    expect(stats.nightSessions).toBe(1)
    expect(stats.horror).toBe(1)
    expect(thematicAchievements(stats).find(item=>item.key==='horror')?.count).toBe(1)
  })
  it('keeps collecting after the 30 second history threshold but ignores seeks',()=>{
    const tracker=createWatchActivityTracker()
    for(let i=0;i<=60;i++)tracker.sample({time:i,clock:i*1000,rate:1,day:'2026-11-27',key:'movie',night:true})
    expect(tracker.totals('2026-11-27','movie')).toEqual({seconds:60,nightSeconds:60})
    tracker.sample({time:3600,clock:61000,rate:1,day:'2026-11-27',key:'movie',night:true})
    expect(tracker.totals('2026-11-27','movie').seconds).toBe(60)
  })
})

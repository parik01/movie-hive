import {describe,it,expect} from 'vitest'
import {episodeResumeTarget} from './episode-resume'
const episodes=[{season:1,episode:1},{season:1,episode:2},{season:2,episode:1}]
describe('episode resume target',()=>{
 it('does not invent a stop point for an unstarted show',()=>expect(episodeResumeTarget(undefined,episodes)).toBeUndefined())
 it('resumes the partially played episode',()=>expect(episodeResumeTarget({playback:{'1:2':{time:25,duration:100,completed:false,updatedAt:5}}},episodes)).toEqual(episodes[1]))
 it('prefers a newer explicit bookmark without marking earlier episodes complete',()=>expect(episodeResumeTarget({resumeEpisode:{...episodes[2],updatedAt:10},playback:{'1:2':{time:25,duration:100,completed:false,updatedAt:5}}},episodes)).toEqual(episodes[2]))
 it('advances after a later completed episode',()=>expect(episodeResumeTarget({resumeEpisode:{...episodes[0],updatedAt:5},playback:{'1:1':{time:0,duration:100,completed:true,updatedAt:10,nextEpisode:episodes[1]}}},episodes)).toEqual(episodes[1]))
 it('uses the first uncompleted regular episode after a manual last-watched marker',()=>expect(episodeResumeTarget({progress:episodes[0],progressUpdatedAt:10},episodes)).toEqual(episodes[1]))
 it('does not resurrect a finished series',()=>expect(episodeResumeTarget({watched:true,playback:{'2:1':{time:0,duration:100,completed:true,updatedAt:10,seriesEnded:true}}},episodes)).toBeUndefined())
})

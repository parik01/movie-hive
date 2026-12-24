import {latestPlayback,resumablePlayback,isEpisodeComplete,type EpisodeProgress,type FilmEntry} from '@/store/library'
const valid=(value?:EpisodeProgress|null):value is EpisodeProgress=>!!value&&Number.isSafeInteger(value.season)&&value.season>=0&&value.season<=9999&&Number.isSafeInteger(value.episode)&&value.episode>0&&value.episode<=10000
export const sameEpisode=(a:EpisodeProgress|undefined,b:EpisodeProgress|undefined)=>!!a&&!!b&&a.season===b.season&&a.episode===b.episode
// A manual bookmark changes only the resume target, never completion or history.
export function episodeResumeTarget(entry?:FilmEntry,episodes:readonly EpisodeProgress[]=[]):EpisodeProgress|undefined{
  const latest=latestPlayback(entry)
  const manual=entry?.resumeEpisode
  if(valid(manual)&&Number.isFinite(manual.updatedAt)&&manual.updatedAt>=Math.max(latest?.[1].updatedAt??0,entry?.progressUpdatedAt??0))return {season:manual.season,episode:manual.episode}
  if(entry?.watched)return
  const ordered=[...episodes].sort((a,b)=>a.season-b.season||a.episode-b.episode)
  if(valid(entry?.progress)&&(entry?.progressUpdatedAt??0)>(latest?.[1].updatedAt??0)){
    return ordered.find(e=>e.season>0&&!isEpisodeComplete(entry,e))
  }
  if(latest){
    const [season,episode]=latest[0].split(':').map(Number)
    const target={season,episode}
    if(valid(target)&&latest[1].time>0)return target
    if(!latest[1].seriesEnded&&valid(latest[1].nextEpisode))return latest[1].nextEpisode
    if(valid(target)&&latest[1].completed)return ordered.find(e=>e.season>0&&!isEpisodeComplete(entry,e))
  }
  if(valid(entry?.progress))return ordered.find(e=>e.season>0&&!isEpisodeComplete(entry,e))
}

// One resume presentation for the profile and playback. A manual bookmark supersedes
// older playback and does not fabricate completion or a timestamp in that episode.
export function resumePresentation(entry:FilmEntry|undefined, episodic:boolean,episodes:readonly EpisodeProgress[]=[]){
  if(!entry||entry.resumeHidden)return
  const latest=latestPlayback(entry), manual=entry.resumeEpisode
  if(episodic&&valid(manual)&&Number.isFinite(manual.updatedAt)&&manual.updatedAt>=Math.max(latest?.[1].updatedAt??0,entry.progressUpdatedAt??0)){
    const position=entry.playback?.[manual.season+':'+manual.episode]
    const seconds=position?.completed?0:position?.time??0
    return {target:{season:manual.season,episode:manual.episode},pendingFrom:undefined,seconds,percent:position&&position.duration>0?Math.min(100,seconds/position.duration*100):undefined,updatedAt:manual.updatedAt}
  }
  const playback=resumablePlayback(entry)
  if(!playback&&(!entry.progress||entry.watched||latest))return
  const [season,episode]=playback?.[0].split(':').map(Number)??[]
  const target=episodic?(episodeResumeTarget(entry,episodes)??(playback&&valid({season,episode})?{season,episode}:undefined)):undefined
  const pendingFrom=episodic&&!target&&!playback&&valid(entry.progress)?entry.progress:undefined
  if(pendingFrom&&episodes.length)return
  const seconds=playback?.[1].time??0,duration=playback?.[1].duration??0
  return {target,pendingFrom,seconds,percent:duration>0?Math.min(100,Math.max(0,seconds/duration*100)):undefined,updatedAt:playback?.[1].updatedAt??entry.progressUpdatedAt??0}
}

import {latestPlayback,isEpisodeComplete,type EpisodeProgress,type FilmEntry} from '@/store/library'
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

import type { FilmEntry, LibraryData } from './library'
import { mergeWatchDays, mergeWatchSessions } from './watch-history'
export type LibraryAlias = { id:number;sourceImdb?:string;targetImdb?:string;type:string;providerId?:number;sourceType?:string;kind?:string }
export type LibraryAliases = Record<string,LibraryAlias>
const validImdb=(value:unknown)=>/^tt\d+$/.test(String(value||''))
// Keep explicit newer canonical marks (including false) and fill missing fields
// from the legacy record. History and completed episode markers are additive.
function combine(old:FilmEntry,current:FilmEntry|undefined,alias:LibraryAlias):FilmEntry{
  const next={...old,...current}
  const playback={...old.playback}
  for(const [key,p] of Object.entries(current?.playback??{})){
    const before=playback[key]
    playback[key]=before?{...(p.updatedAt>=before.updatedAt?p:before),completed:p.completed||before.completed}:p
  }
  if(Object.keys(playback).length)next.playback=playback
  if(old.watchDays||current?.watchDays)next.watchDays=mergeWatchDays(old.watchDays,current?.watchDays)
  if(old.watchSessions||current?.watchSessions)next.watchSessions=mergeWatchSessions(old.watchSessions,current?.watchSessions)
  if(old.franchiseAwards||current?.franchiseAwards)next.franchiseAwards={...old.franchiseAwards,...current?.franchiseAwards}
  if((old.progressUpdatedAt??0)>(current?.progressUpdatedAt??0)){next.progress=old.progress;next.progressUpdatedAt=old.progressUpdatedAt}
  if((old.resumeEpisode?.updatedAt??0)>(current?.resumeEpisode?.updatedAt??0))next.resumeEpisode=old.resumeEpisode
  if(next.details)next.details={...next.details,id:alias.id,tmdb_type:alias.type,...(alias.kind&&{kind:alias.kind}),...(alias.targetImdb&&{imdb_id:alias.targetImdb}),...(alias.providerId&&{tmdb_id:alias.providerId})}
  return next
}
export function remapLibraryAliases(data:LibraryData,aliases:LibraryAliases):LibraryData{
  const films={...data.films};const moved=new Map<number,number>()
  for(const [oldId,entry] of Object.entries(data.films)){
    const alias=aliases[oldId];if(!alias||!Number.isSafeInteger(alias.id)||alias.id===Number(oldId))continue
    // Never merge contradictory stable identities, including an old cached record
    // whose numeric catalog ID was reused. Missing evidence is not a match.
    const expected=alias.sourceImdb||alias.targetImdb
    const imdb=entry.details?.imdb_id
    if(validImdb(imdb)&&expected&&imdb!==expected)continue
    if(alias.sourceType&&alias.sourceType!==alias.type){
      // A cross-type correction is safe only for an exact stored IMDb identity.
      if(!expected||imdb!==expected||entry.details?.tmdb_type!==alias.sourceType)continue
    }else if(entry.details?.tmdb_type&&entry.details.tmdb_type!==alias.type)continue
    if(!alias.sourceImdb&&!(expected&&imdb===expected))continue
    const current=films[alias.id]
    if(alias.sourceType&&alias.sourceType!==alias.type&&current){
      // Both cards may have personal marks. Never discard an old opinion/rating
      // or conflicting playback position merely to hide a catalog duplicate.
      const additive=new Set(['details','watchDays','watchSessions','franchiseAwards'])
      const conflicting=Object.keys(entry).some(key=>!additive.has(key)&&Object.hasOwn(current,key)&&JSON.stringify(entry[key as keyof FilmEntry])!==JSON.stringify(current[key as keyof FilmEntry]))
      if(conflicting)continue
    }
    if(validImdb(current?.details?.imdb_id)&&alias.targetImdb&&current?.details?.imdb_id!==alias.targetImdb)continue
    films[alias.id]=combine(entry,current,alias);delete films[oldId];moved.set(Number(oldId),alias.id)
  }
  if(!moved.size)return data
  return {...data,films,collections:data.collections.map(c=>({...c,films:[...new Set(c.films.map(id=>moved.get(id)??id))],coverId:c.coverId===undefined?undefined:moved.get(c.coverId)??c.coverId}))}
}

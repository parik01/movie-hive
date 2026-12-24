import { useEffect, useRef, useState } from 'react'
import config from '@/config'
import {directPosterUrl,sitePosterUrl} from './poster-delivery'
import type { Film } from '@/vf/utils/films'
type PosterFilm = Pick<Film,'tmdbId'|'providerTmdbId'|'mediaType'|'wikipediaSource'>
const remembered = new Map<string,string>()
const pending = new Map<string,Promise<string | undefined>>()
function remember(key:string,url:string) {
  remembered.set(key,url)
  if (remembered.size > 512) remembered.delete(remembered.keys().next().value!)
}
export function wikipediaSummaryEndpoint(value:string) {
  try {
    const url=new URL(value)
    if(url.protocol!=='https:' || !/^[a-z-]+\.wikipedia\.org$/.test(url.hostname) || !url.pathname.startsWith('/wiki/') || url.pathname.length<=6) return undefined
    return url.origin+'/api/rest_v1/page/summary/'+url.pathname.slice(6)
  } catch { return undefined }
}
async function wikipediaImage(source:string) {
  const endpoint=wikipediaSummaryEndpoint(source)
  if(!endpoint) return undefined
  const cached=remembered.get(endpoint)
  if(cached) return cached
  const current=pending.get(endpoint)
  if(current) return current
  // Bound concurrent fallback requests; never cache a failed request forever.
  if(pending.size>=4) return undefined
  const request=(async()=>{
    try {
      const response=await fetch(endpoint,{signal:AbortSignal.timeout(5000),headers:{Accept:'application/json'}})
      if(!response.ok) return undefined
      const data=await response.json()
      const image=data.thumbnail?.source || data.originalimage?.source
      if(typeof image!=='string') return undefined
      const parsed=new URL(image)
      if(parsed.protocol!=='https:' || parsed.hostname!=='upload.wikimedia.org') return undefined
      remember(endpoint,image)
      return image as string
    } catch { return undefined }
  })().finally(()=>pending.delete(endpoint))
  pending.set(endpoint,request)
  return request
}
export async function posterCandidates(film:PosterFilm, primary:string, attempted:Set<string>, allowDetails:boolean, signal:AbortSignal) {
  const direct=directPosterUrl(primary)
  if(direct&&!attempted.has(direct))return direct
  const key='film:'+film.tmdbId
  const old=remembered.get(key)
  if(old && !attempted.has(old) && old!==primary) return old
  // The Gemini map uses TMDB movie IDs. Never apply it to a TVmaze/anime identity.
  const id=film.providerTmdbId || (film.tmdbId>0 && film.tmdbId<1_000_000_000 ? film.tmdbId : 0)
  if(film.mediaType==='movie' && id) {
    const {POSTER_OVERRIDES}=await import('./poster-overrides')
    signal.throwIfAborted()
    const override=POSTER_OVERRIDES[id]
    const url=sitePosterUrl(override?.startsWith('/') ? config.posterBaseUrl+override : override || '')
    if(url && url!==primary && !attempted.has(url) && (url.startsWith('https://') || url.startsWith('/'))) return url
  }
  let source=film.wikipediaSource || ''
  if(!source && allowDetails) {
    try {
      const {loadCatalogDetails}=await import('@/cmps/views/film/view/local-catalog')
      const details=await loadCatalogDetails(film.tmdbId,AbortSignal.any([signal,AbortSignal.timeout(5000)]))
      source=String(details.film?.source_wikipedia || '')
    } catch { return undefined }
  }
  const wiki=await wikipediaImage(source)
  signal.throwIfAborted()
  return wiki && wiki!==primary && !attempted.has(wiki) ? wiki : undefined
}
export function usePosterRecovery(film:PosterFilm|undefined,primary:string,allowDetails:boolean) {
  const identity=film?.tmdbId
  const [alternate,setAlternate]=useState<{id:number|undefined;primary:string;url:string}>()
  const [failed,setFailed]=useState<{id:number|undefined;primary:string}>()
  const active=useRef<AbortController|undefined>(undefined)
  const attempted=useRef(new Set<string>())
  const poster=alternate && alternate.id===identity && alternate.primary===primary ? alternate.url : primary
  const broken=!!failed && failed.id===identity && failed.primary===primary
  useEffect(()=>{
    active.current?.abort();active.current=undefined;attempted.current.clear()
    setAlternate(undefined);setFailed(undefined)
    return ()=>{active.current?.abort();active.current=undefined}
  },[identity,primary])
  const recover=()=>{
    if(!film || active.current || broken) return
    attempted.current.add(poster)
    const controller=new AbortController();active.current=controller
    void posterCandidates(film,primary,attempted.current,allowDetails,controller.signal).then(url=>{
      if(controller.signal.aborted)return
      if(url){setAlternate({id:identity,primary,url});setFailed(undefined)}
      else setFailed({id:identity,primary})
    }).catch(()=>{if(!controller.signal.aborted)setFailed({id:identity,primary})}).finally(()=>{if(active.current===controller)active.current=undefined})
  }
  // Missing poster recovery is limited to detail views, avoiding network fan-out in lists.
  useEffect(()=>{if(film && !primary && allowDetails && !alternate && !broken)recover()},[identity,primary,allowDetails])
  return {poster,broken,recover,remember:()=>{if(poster && poster!==primary)remember('film:'+identity,poster)}}
}

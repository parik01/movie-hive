import type { FilmEntry } from '@/store/library'
import type { CatalogSummary } from '../views/film/view/local-catalog'
const genresOf=(value:unknown)=>[...new Set(String(value??'').split(',').map(s=>s.trim()).filter(Boolean))]
const peopleOf=(value:unknown)=>[...new Set(String(value??'').split('|').map(s=>s.trim()).filter(Boolean))]
const rank=(weights:Map<string,number>)=>[...weights].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]))
const add=(m:Map<string,number>,key:string,w:number)=>m.set(key,(m.get(key)??0)+w)
export function buildTaste(films:Record<string,FilmEntry>){
  const genres=new Map<string,number>(),kinds=new Map<string,number>(),actors=new Map<string,number>(),directors=new Map<string,number>(),disliked=new Map<string,number>()
  for(const entry of Object.values(films)){
    if(!entry.details)continue
    const weight=entry.favorite?5:Number(entry.rating)>=4?3:entry.watched&&Number(entry.rating)>=3?1:0
    if(!weight){if(Number(entry.rating)>0&&Number(entry.rating)<=2)for(const genre of genresOf(entry.details.genres))add(disliked,genre,2);continue}
    for(const genre of genresOf(entry.details.genres))if(genre!=='Adult')add(genres,genre,weight)
    const kind=String(entry.details.kind??'movie');if(['movie','tv','cartoon','anime'].includes(kind))add(kinds,kind,weight)
    for(const actor of peopleOf(entry.details.cast).slice(0,6))add(actors,actor,weight)
    for(const director of peopleOf(entry.details.director))add(directors,director,weight)
  }
  return {genres:rank(genres).slice(0,3),kind:rank(kinds)[0]?.[0]??'movie',actors:rank(actors).slice(0,3),directors:rank(directors).slice(0,2),disliked:rank(disliked).slice(0,5),kinds:rank(kinds).slice(0,2)}
}
export function tasteReason(item:CatalogSummary,taste:ReturnType<typeof buildTaste>){
 const director=taste.directors.find(([n])=>peopleOf(item.director).includes(n))
 const actor=taste.actors.find(([n])=>peopleOf(item.cast).includes(n))
 const genre=taste.genres.find(([n])=>genresOf(item.genres).includes(n))
 return director?{type:'director',value:director[0]}:actor?{type:'actor',value:actor[0]}:genre?{type:'genre',value:genre[0]}:undefined
}
export function rankTasteCandidates(items:CatalogSummary[],films:Record<string,FilmEntry>,taste:ReturnType<typeof buildTaste>){
 const weights=new Map(taste.genres),disliked=new Map(taste.disliked),actors=new Map(taste.actors),directors=new Map(taste.directors)
 const unique=new Map<number,CatalogSummary>()
 for(const item of items){const e=films[item.id];if(e?.watched||e?.favorite||e?.rating||e?.watchlist||genresOf(item.genres).includes('Adult'))continue;unique.set(item.id,item)}
 return [...unique.values()].map(item=>{const genres=genresOf(item.genres);const score=genres.reduce((s,g)=>s+(weights.get(g)??0)-Math.min(4,disliked.get(g)??0),0)+peopleOf(item.cast).reduce((s,n)=>s+Math.min(8,actors.get(n)??0),0)+peopleOf(item.director).reduce((s,n)=>s+2*Math.min(8,directors.get(n)??0),0);return {item,score}}).filter(x=>x.score>0).sort((a,b)=>b.score-a.score||Number(b.item.vote_average||0)-Number(a.item.vote_average||0)||a.item.id-b.item.id).slice(0,12).map(x=>x.item)
}

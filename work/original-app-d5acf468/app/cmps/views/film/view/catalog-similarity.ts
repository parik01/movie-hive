import type { CatalogFilm } from './local-catalog'
const terms=(value:unknown,sep:RegExp)=>new Set(String(value||'').toLocaleLowerCase('ru').replace(/ё/g,'е').split(sep).map(s=>s.trim()).filter(Boolean))
const stopWords=new Set('with from their when after before about this that there they them have will story film series one into while over more only then for the and его её они она оно этот этой этих одна один когда после чтобы через между жизнь город время история фильм сериал новый становится который которая которых который ему своей своих своих'.split(' '))
const plotWords=(f:CatalogFilm)=>new Set([...terms(`${f.keywords||''} ${f.overview||''}`,/[^\p{L}\p{N}]+/u)].filter(t=>t.length>=5&&!stopWords.has(t)))
const overlap=(a:Set<string>,b:Set<string>)=>[...a].filter(t=>b.has(t)).length
const genreWeight=(g:string)=>g==='drama'?1:g==='thriller'?1.5:3
export function rankRelatedTitles(source:CatalogFilm,catalog:CatalogFilm[],excluded=new Set<number>(),limit=6){
  const genres=terms(source.genres,/,\s*/), actors=terms(source.cast,/\|/), directors=terms(source.director,/\|/), keywords=terms(source.keywords,/[,|;]+/), plot=plotWords(source)
  return catalog.flatMap(item=>{
    if(item.id===source.id||excluded.has(item.id)||item.catalog_duplicate_of||item.kind!==source.kind||item.imdb_id&&item.imdb_id===source.imdb_id||item.tmdb_type&&source.tmdb_type&&item.tmdb_type!==source.tmdb_type)return []
    const itemGenres=terms(item.genres,/,\s*/), common=overlap(genres,itemGenres)
    const actorCount=overlap(actors,terms(item.cast,/\|/)),directorCount=overlap(directors,terms(item.director,/\|/)),keywordCount=overlap(keywords,terms(item.keywords,/[,|;]+/))
    const itemPlot=plotWords(item),sharedPlot=overlap(plot,itemPlot)
    if(!common&&!actorCount&&!directorCount&&!keywordCount)return []
    const sourceWeight=[...genres].reduce((n,g)=>n+genreWeight(g),0)
    const matchedWeight=[...genres].filter(g=>itemGenres.has(g)).reduce((n,g)=>n+genreWeight(g),0)
    const genreScore=matchedWeight/Math.max(1,sourceWeight)*14+common/Math.max(1,new Set([...genres,...itemGenres]).size)*4
    const yearGap=Math.abs(Number(source.release_year)-Number(item.release_year))
    const eraScore=Number.isFinite(yearGap)?2*Math.exp(-yearGap/12):0
    const audience=Math.min(2,Math.log1p(Number(item.vote_count)||0)/5)
    const score=genreScore+Math.min(2,actorCount)*2.5+Math.min(2,directorCount)*4+Math.min(4,keywordCount)*3+Math.min(5,sharedPlot)*.65+eraScore+audience
    return [{item,score}]
  }).sort((a,b)=>b.score-a.score||a.item.id-b.item.id).slice(0,limit).map(({item})=>item)
}

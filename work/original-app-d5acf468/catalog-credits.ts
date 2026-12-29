import type {CatalogFilm} from './app/cmps/views/film/view/local-catalog'
type Person={name?:string;original_name?:string;profile_path?:string;job?:string;jobs?:{job?:string}[]}
export type Credits={cast?:Person[];crew?:Person[]}
const names=(value:unknown)=>String(value||'').split('|').map(n=>n.trim()).filter(Boolean)
const unique=(values:string[])=>[...new Map(values.map(n=>[n.normalize('NFKC').toLowerCase(),n])).values()]
export function mergeCatalogCredits(film:CatalogFilm,credits:Credits):Partial<CatalogFilm>{
  const cast=(credits.cast??[]).filter(p=>p.name||p.original_name)
  const directors=(credits.crew??[]).filter(p=>p.job==='Director'||p.jobs?.some(j=>j.job==='Director'))
  // Names in other scripts (渡辺謙) come with a Latin spelling in `name`.
  const readable=(value?:string)=>!!value&&/[A-Za-zА-Яа-яЁё]/.test(value)
  const label=(p:Person)=>readable(p.original_name)?p.original_name!:p.name||p.original_name||''
  const photos:Record<string,string>={}
  try{Object.assign(photos,JSON.parse(String(film.people_photos||'{}')))}catch{}
  for(const p of [...cast,...directors])if(label(p)&&/^\/[\w.-]+$/.test(p.profile_path||''))photos[label(p)]=p.profile_path!
  const actors=unique([...cast.map(label).filter(Boolean),...names(film.cast)])
  const directorsNames=unique([...directors.map(label).filter(Boolean),...names(film.director)])
  return {...(actors.length&&{cast:actors.join('|')}),...(directorsNames.length&&{director:directorsNames.join('|')}),...(Object.keys(photos).length&&{people_photos:JSON.stringify(photos)})}
}
export function createCatalogCreditsLookup(token:string|undefined,fetcher:typeof fetch=fetch){
  const cache=new Map<number,{expires:number;task:Promise<Partial<CatalogFilm>>}>()
  return (film:CatalogFilm):Promise<Partial<CatalogFilm>>=>{
    if(!token||film.cast&&film.director&&names(film.cast).length>=8&&film.people_photos)return Promise.resolve({})
    const prior=cache.get(film.id);if(prior&&prior.expires>Date.now())return prior.task
    const task=(async()=>{
      const type=film.tmdb_type==='tv'||(film.tmdb_type!=='movie'&&film.kind==='tv')?'tv':'movie'
      const imdb=String(film.imdb_id||'')
      let id=Number(film.tmdb_id)
      const signal=AbortSignal.timeout(4500)
      const get=async<T>(path:string):Promise<T>=>{
        const r=await fetcher('https://api.themoviedb.org/3/'+path,{headers:{Authorization:'Bearer '+token},signal})
        if(!r.ok)throw Error('Credits unavailable');return r.json() as Promise<T>
      }
      if(!Number.isSafeInteger(id)||id<=0){
        if(!/^tt\d+$/.test(imdb))return {}
        const found=await get<{movie_results?:{id:number}[];tv_results?:{id:number}[]}>('find/'+imdb+'?external_source=imdb_id')
        const candidates=type==='tv'?found.tv_results:found.movie_results
        if(candidates?.length!==1)return {}
        id=candidates[0].id
      }
      const details=await get<{external_ids?:{imdb_id?:string};credits?:Credits;aggregate_credits?:Credits;release_date?:string;first_air_date?:string;original_title?:string;original_name?:string}>(type+'/'+id+'?language=en-US&append_to_response=external_ids,'+(type==='tv'?'aggregate_credits':'credits'))
      if(imdb&&details.external_ids?.imdb_id!==imdb)return {}
      if(!imdb){
        const year=Number(String(details.release_date||details.first_air_date||'').slice(0,4))
        const norm=(s:unknown)=>String(s||'').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'')
        if(!year||Math.abs(year-Number(film.release_year))>1||!norm(film.original_title)||norm(film.original_title)!==norm(details.original_title||details.original_name))return {}
      }
      return {...mergeCatalogCredits(film,details.aggregate_credits||details.credits||{}),...(details.external_ids?.imdb_id&&{imdb_id:details.external_ids.imdb_id})}
    })().catch(()=>{cache.delete(film.id);return {}})
    if(cache.size>=500)cache.delete(cache.keys().next().value!)
    cache.set(film.id,{expires:Date.now()+300000,task});return task
  }
}

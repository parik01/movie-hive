import type { CatalogFilm } from './app/cmps/views/film/view/local-catalog'
import { normalizePersonName } from './app/utils/workspace-films'
type Credit = { id?: number; media_type?: string }
type Person = { id?: number; name?: string; original_name?: string }
type MazeCredit = { _embedded?: { show?: { id?: number; externals?: { imdb?: string } } } }
type Keys = Set<string>
const validId = (value: unknown) => Number.isSafeInteger(Number(value)) && Number(value) > 0
export function personCreditKeys(film: CatalogFilm) {
  const tv = film.tmdb_type === 'tv' || (film.tmdb_type !== 'movie' && film.kind === 'tv')
  const type = tv ? 'tv' : 'movie'
  const tmdb = Number(film.tmdb_id || (!tv && film.id > 0 ? film.id : 0))
  const maze = Number(film.tvmaze_id || (tv && film.id < -1000000 && film.id > -2000000 ? -1000000-film.id : 0))
  return [...(validId(tmdb) ? [type+':'+tmdb] : []), ...(tv && validId(maze) ? ['maze:'+maze] : []), ...(/^tt\d+$/.test(String(film.imdb_id)) ? ['imdb:'+film.imdb_id] : [])]
}
export function createPersonCreditsLookup(token?: string, fetcher: typeof fetch = fetch) {
  const cache = new Map<string,{expires:number; task:Promise<Keys>}>()
  return (raw:string):Promise<Keys> => {
    const name = normalizePersonName(raw)
    if (!name || name.length>120) return Promise.resolve(new Set<string>())
    const saved=cache.get(name)
    if(saved && saved.expires>Date.now())return saved.task
    const signal=AbortSignal.timeout(4500)
    const json=async <T>(url:string,headers?:Record<string,string>):Promise<T>=>{
      const response=await fetcher(url,{headers,signal})
      if(!response.ok)throw Error('Person lookup unavailable')
      return response.json() as Promise<T>
    }
    const exact = (p:Person) => validId(p.id) && [p.name,p.original_name].some(n=>n && normalizePersonName(n)===name)
    const tmdb=async():Promise<string[]>=>{
      if(!token)return []
      const headers={Authorization:'Bearer '+token}
      const language=/[а-яё]/i.test(raw)?'ru-RU':'en-US'
      const search=await json<{results?:Person[]}>('https://api.themoviedb.org/3/search/person?'+new URLSearchParams({query:raw,language,include_adult:'false'}),headers)
      const matches=[...new Set((search.results??[]).filter(exact).map(p=>p.id))]
      if(matches.length!==1)return []
      const result=await json<{cast?:Credit[]}>('https://api.themoviedb.org/3/person/'+matches[0]+'/combined_credits',headers)
      return (result.cast??[]).flatMap(c=>validId(c.id)&&(c.media_type==='movie'||c.media_type==='tv')?[c.media_type+':'+c.id]:[])
    }
    const maze=async():Promise<string[]>=>{
      const search=await json<{person:Person}[]>('https://api.tvmaze.com/search/people?q='+encodeURIComponent(raw))
      const matches=[...new Set(search.filter(x=>exact(x.person)).map(x=>x.person.id))]
      if(matches.length!==1)return []
      const result=await json<MazeCredit[]>('https://api.tvmaze.com/people/'+matches[0]+'/castcredits?embed=show')
      return result.flatMap(c=>{const show=c._embedded?.show;return [...(validId(show?.id)?['maze:'+show!.id]:[]),...(/^tt\d+$/.test(show?.externals?.imdb??'')?['imdb:'+show!.externals!.imdb]:[])]})
    }
    const entry={expires:Date.now()+300000,task:Promise.allSettled([tmdb(),maze()]).then(results=>new Set(results.flatMap(r=>r.status==='fulfilled'?r.value:[])))}
    entry.task.then(keys=>{if(keys.size)entry.expires=Date.now()+3600000;else entry.expires=Date.now()+60000})
    if(cache.size>=256)cache.delete(cache.keys().next().value!)
    cache.set(name,entry)
    return entry.task
  }
}

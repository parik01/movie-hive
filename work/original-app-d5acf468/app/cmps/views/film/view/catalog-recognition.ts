import type { CatalogFilm } from './local-catalog'
type Metadata = Record<string,string|number>
type Label = { title?: string; overview?: string; wikipedia?: string }
const normalize = (s: unknown) => String(s ?? '').normalize('NFKC').toLowerCase().replace(/ё/g,'е').replace(/[^\p{L}\p{N}]/gu,'')
const validImdb = (s: unknown) => /^tt\d{5,12}$/.test(String(s ?? ''))
const isMovie = (f: CatalogFilm) => f.tmdb_type === 'movie' || (f.tmdb_type !== 'tv' && f.kind === 'movie')
const keys = (f: CatalogFilm) => [f.title,f.original_title].map(normalize).filter(Boolean).map(t=>Number(f.release_year)+':'+t)
const positive = (x: unknown) => Number.isFinite(Number(x)) ? Math.max(0,Number(x)) : 0

// A Japanese co-producer alone is not evidence of anime. Prefer original language,
// then explicit anime metadata or a Japan-only production for historical snapshots.
export function recognizedMovieKind(item: Metadata): 'movie' | 'cartoon' | 'anime' {
  if (!String(item.genres ?? '').split(/,\s*/).includes('Animation')) return 'movie'
  if (Number(item.id) === 502356 || item.imdb_id === 'tt6718170') return 'cartoon'
  const language = String(item.original_language ?? '').toLowerCase()
  if (language) return language === 'ja' ? 'anime' : 'cartoon'
  const countries = String(item.production_countries ?? '').split(/,\s*/).filter(Boolean)
  const keywords = String(item.keywords ?? '').toLowerCase().split(/,\s*/)
  return countries.includes('Japan') && (countries.length === 1 || keywords.includes('anime')) ? 'anime' : 'cartoon'
}

// Reuse the existing TMDB snapshot. Never reinterpret a TV ID as a movie,
// replace a library ID, or fabricate audience counts/localized titles.
export function restoreRecognizedMovies(catalog: CatalogFilm[], reference: Metadata[], labels: Record<string,Label>, wiki: Record<string,Label>, excluded: ReadonlySet<number> = new Set()) {
  const byTmdb=new Map(catalog.filter(isMovie).filter(f=>Number(f.tmdb_id)>0 || f.id>0&&f.id<1000000000).map(f=>[Number(f.tmdb_id)||f.id,f]))
  const byImdb=new Map(catalog.filter(isMovie).filter(f=>validImdb(f.imdb_id)).map(f=>[String(f.imdb_id),f]))
  const allIds=new Set(catalog.map(f=>f.id))
  const names=new Set(catalog.filter(isMovie).flatMap(keys))
  let added=0,enriched=0
  for(const item of reference){
    const id=Number(item.id), imdb=String(item.imdb_id??'')
    if(!Number.isSafeInteger(id)||id<=0||id>=1000000000||!validImdb(imdb)||excluded.has(id))continue
    const current=byImdb.get(imdb)??byTmdb.get(id)
    if(current){
      if(validImdb(current.imdb_id)&&current.imdb_id!==imdb)continue
      if(Number(current.release_year)&&Number(item.release_year)!==Number(current.release_year))continue
      let changed=false
      if(!positive(current.vote_count)&&positive(item.vote_count)&&positive(item.vote_average)){
        current.vote_count=item.vote_count;current.vote_average=item.vote_average;current.rating_source='tmdb';changed=true
      }
      if(!positive(current.popularity)&&positive(item.popularity)){current.popularity=item.popularity;changed=true}
      if(!current.tmdb_id){current.tmdb_id=id;changed=true}
      if(!current.imdb_id){current.imdb_id=imdb;changed=true}
      if(changed)enriched++
      continue
    }
    // A substantial audience, valid poster and a sourced Russian name are required.
    const year=Number(item.release_year), title=wiki[id]?.title||labels[id]?.title
    if(allIds.has(id)||year<1950||year>new Date().getUTCFullYear()||positive(item.vote_count)<500||!title||!/[А-Яа-яЁё]/.test(title)||!/^\/[a-zA-Z0-9_.-]+$/.test(String(item.poster_path??''))||/^(true|1)$/i.test(String(item.adult??''))||String(item.genres??'').split(', ').includes('Adult'))continue
    const row:CatalogFilm={...item,id,tmdb_id:id,tmdb_type:'movie',kind:recognizedMovieKind(item),title,original_title:String(item.title??''),cast:'',rating_source:'tmdb',overview:wiki[id]?.overview||'',...(wiki[id]?.overview&&wiki[id]?.wikipedia?{source_wikipedia:wiki[id].wikipedia!}:{})}
    if(keys(row).some(k=>names.has(k)))continue
    catalog.push(row);added++;allIds.add(id);byTmdb.set(id,row);byImdb.set(imdb,row);keys(row).forEach(k=>names.add(k))
  }
  return {added,enriched}
}

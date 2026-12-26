import type { CatalogFilm } from './app/cmps/views/film/view/local-catalog'
import { knownSeasonCounts, mergeSeasonCounts, readSeasonCounts } from './app/cmps/views/film/view/episode-provider'

export interface SeasonIdentityEvidence {
  id:number; kind:string; type:string; year:number; original_title:string; imdb_id:string; source:string; source_id:number; source_property:string
}
export interface VerifiedSeasonSnapshot {
  id:number; tvmaze_id:number; tmdb_id?:number; imdb_id:string; release_year:number; original_title:string; kind:string; counts:[number,number][]; source:string; audited_on:string
}
const validImdb=(value:unknown)=>/^tt\d+$/.test(String(value??''))
const asKey=(value:unknown)=>String(value??'').normalize('NFKC').toLowerCase().replace(/ё/g,'е').replace(/[^\p{L}\p{N}]/gu,'')

// Only the two original TVmaze imports are supplied here. Preserve the actual
// provider ID when a card predates the explicit tvmaze_id field. Never infer a
// provider identity from an arbitrary negative ID on its own: verify the source
// row's type, year, exact normalized title and IMDb (or separately reviewed IMDb).
export function restoreImportedTvmazeIds(catalog:CatalogFilm[], rows:CatalogFilm[], evidence:SeasonIdentityEvidence[]=[]){
  const imported=new Map<number,CatalogFilm[]>()
  for(const row of rows){
    if(row.tmdb_type!=='tv'||row.id>=-1000000||row.id<=-2000000)continue
    const group=imported.get(row.id)??[];group.push(row);imported.set(row.id,group)
  }
  const confirmed=new Map(evidence.filter(e=>e.source_property==='P8600'&&e.type==='tv').map(e=>[e.id,e]))
  const used=new Set(catalog.filter(f=>!f.catalog_duplicate_of&&Number(f.tvmaze_id)>0).map(f=>Number(f.tvmaze_id)))
  let restored=0
  for(const film of catalog){
    if(film.tmdb_type!=='tv'||film.catalog_duplicate_of||Number(film.tvmaze_id)>0||film.id>=-1000000||film.id<=-2000000)continue
    const providerId=-1000000-film.id
    if(used.has(providerId))continue
    const proof=confirmed.get(film.id)
    const reviewed=proof&&proof.source_id===providerId&&proof.source===film.source_identity_metadata&&proof.imdb_id===film.imdb_id&&proof.kind===film.kind&&proof.year===Number(film.release_year)&&proof.original_title===film.original_title
    const title=asKey(film.original_title)
    if(!title)continue
    const match=imported.get(film.id)?.some(row=>Number(row.release_year)===Number(film.release_year)&&asKey(row.original_title)===title&&(!row.tvmaze_id||Number(row.tvmaze_id)===providerId)&&(
      validImdb(row.imdb_id)?row.imdb_id===film.imdb_id:!validImdb(film.imdb_id)||reviewed
    ))
    if(!match)continue
    film.tvmaze_id=providerId
    if(!film.source_tvmaze)film.source_tvmaze='https://www.tvmaze.com/shows/'+providerId
    used.add(providerId);restored++
  }
  return restored
}

// The snapshot includes only confirmed, aired contiguous episode numbers. It
// extends dynamic data by preserving a useful offline first render; never
// invent missing numbers, overwrite an editor's restricted season scheme, or
// erase longer existing counts on a partial metadata response.
export function applyVerifiedSeasonSnapshots(catalog:CatalogFilm[], records:VerifiedSeasonSnapshot[]){
  const byId=new Map(catalog.map(f=>[f.id,f]));const seen=new Set<number>();let updated=0
  const used=new Set(catalog.filter(f=>!f.catalog_duplicate_of&&Number(f.tvmaze_id)>0).map(f=>Number(f.tvmaze_id)))
  for(const row of records){
    if(seen.has(row.id))continue
    seen.add(row.id)
    const film=byId.get(row.id)
    if(!film||film.catalog_duplicate_of||film.tmdb_type!=='tv'||film.kind==='anime'||film.kind!==row.kind||Number(film.release_year)!==row.release_year||String(film.imdb_id??'')!==row.imdb_id||film.original_title!==row.original_title)continue
    if(knownSeasonCounts(film.id,String(film.imdb_id??'')))continue
    if(!Number.isSafeInteger(row.tvmaze_id)||row.tvmaze_id<1||!/^\d{4}-\d{2}-\d{2}$/.test(row.audited_on))continue
    try{const source=new URL(row.source);if(source.protocol!=='https:'||source.hostname!=='www.tvmaze.com'||source.username||source.password||source.port||source.search||source.hash||!new RegExp('^/shows/'+row.tvmaze_id+'(?:/[^/]+)?$').test(source.pathname))continue}catch{continue}
    const counts=readSeasonCounts(row.counts)
    if(!counts.length||counts.length!==row.counts.length||counts.some((pair,i)=>pair[0]!==row.counts[i][0]||pair[1]!==row.counts[i][1]))continue
    // Separately verified TVmaze series identities may also anchor a positive
    // TMDB card: require the reviewed typed TMDB ID and exact local metadata,
    // and never override an existing provider ID or attach a duplicate.
    let anchored=false
    if(Number(film.tvmaze_id)!==row.tvmaze_id){
      if(Number(film.tvmaze_id)>0||used.has(row.tvmaze_id)||!Number.isSafeInteger(row.tmdb_id)||Number(row.tmdb_id)<=0||Number(film.tmdb_id)!==row.tmdb_id)continue
      film.tvmaze_id=row.tvmaze_id;film.source_tvmaze=row.source;used.add(row.tvmaze_id);anchored=true
    }
    const merged=mergeSeasonCounts(film.tmdb_seasons,counts)
    if(!merged||!anchored&&merged===mergeSeasonCounts(film.tmdb_seasons))continue
    film.tmdb_seasons=merged;film.source_season_snapshot=row.source;film.source_season_date=row.audited_on;updated++
  }
  return updated
}

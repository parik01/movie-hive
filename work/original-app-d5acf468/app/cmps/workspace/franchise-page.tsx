import { CatalogBrand } from './catalog-brand'
import { useEffect, useMemo, useState } from 'react'
import { SectionNavigation } from './section-navigation'
import { pluralWorks } from './poster-tile'
import { Film as FilmIcon, Trophy, CheckCircle2, ArrowLeft } from 'lucide-react'
import { useLibrary } from '@/store/library'
import { ShelfFilmMarks,franchiseWatched } from './shelf-film-marks'
import { Film } from '@/vf/utils/films'
import { posterUrl } from '@/utils/film-presentation'
import { updatePageAddress, withSiteName } from '@/utils/page-meta'
import { loadCatalogDetails, type CatalogDetails, type CatalogSummary } from '../views/film/view/local-catalog'
import { orderedFilmParts } from '../views/film/view/franchise-order'
type Scope = 'series'|'world'|'story'
export function franchiseContent(details:CatalogDetails,scope:Scope) {
  const source=details.film
  const group=scope==='world'?details.cinematicUniverse:scope==='story'?details.connectedStories:undefined
  const selected=scope==='series'?details.related:group?.items??[]
  const distinct=new Map<number,CatalogSummary>()
  if(source)distinct.set(source.id,source)
  for(const item of selected)if(![...distinct.values()].some(other=>other.id===item.id || (!!item.imdb_id && item.imdb_id===other.imdb_id)))distinct.set(item.id,item)
  const order=scope==='series'&&details.franchiseIds?.length?details.franchiseIds:undefined
  const ordered=orderedFilmParts([...distinct.values()],order)
  const orderedIds=new Set(ordered.map(item=>item.id))
  const items=[...ordered,...orderedFilmParts([...distinct.values()].filter(item=>!orderedIds.has(item.id)))]
  const missing=scope==='series'?(details.franchiseIds??[]).filter(id=>!distinct.has(id)):[]
  return {title:group?.title||details.collectionName||source?.title||'Франшиза',items,missing}
}
export {franchiseWatched} from './shelf-film-marks'
function FranchiseTile({item}:{item:CatalogSummary}){
  const entry=useLibrary(s=>s.films[item.id])
  const film=useMemo(()=>new Film(item),[item])
  const image=posterUrl(film)
  const watched=franchiseWatched(entry)
  return <article className='hive-franchise-item'>
    <a className='hive-franchise-tile' href={'/film/'+item.id}>
      <div className='hive-franchise-art'>{image?<img src={image} alt='' loading='lazy' decoding='async' width={200} height={300}/>:<FilmIcon size={32}/>}
        {watched&&<span className='hive-franchise-watched'><CheckCircle2 size={16}/> Просмотрено</span>}
      </div>
      <strong>{item.title}</strong><small>{film.year||'—'} · {film.mediaType==='tv'?'Сериал':'Фильм'}{item.relation?' · '+item.relation:''}</small>
    </a>
    <ShelfFilmMarks item={item}/>
  </article>
}
export default function FranchisePage({id,scope}:{id:number;scope:Scope}) {
  const films=useLibrary(s=>s.films)
  const [details,setDetails]=useState<CatalogDetails>()
  const [error,setError]=useState(false)
  const [retry,setRetry]=useState(0)
  const [filter,setFilter]=useState<'all'|'unwatched'>('all')
  useEffect(()=>{const c=new AbortController();setError(false);setDetails(undefined);loadCatalogDetails(id,AbortSignal.any([c.signal,AbortSignal.timeout(15000)])).then(d=>{if(!c.signal.aborted){setDetails(d);setError(!d.film)}}).catch(()=>{if(!c.signal.aborted)setError(true)});return()=>c.abort()},[id,retry])
  const content=useMemo(()=>details?franchiseContent(details,scope):undefined,[details,scope])
  useEffect(()=>{if(content)document.title=withSiteName(content.title);updatePageAddress()},[content])
  const watched=(id:number)=>franchiseWatched(films[id])
  const count=content?.items.filter(x=>watched(x.id)).length??0
  const total=(content?.items.length??0)+(content?.missing.length??0)
  const next=content?.items.find(x=>!watched(x.id))
  const source=details?.film?new Film(details.film):undefined
  return <main className='workspace-page hive-franchise-page' data-page='franchise'>
    <header className='hive-franchise-nav'><CatalogBrand native/><SectionNavigation native/><a className='film-card-page-back' href={'/film/'+id}><ArrowLeft size={16} aria-hidden='true'/> К произведению</a></header>
    <div className='workspace-content'>
    {error?<section role='alert' className='workspace-empty'><h1>Не удалось открыть франшизу</h1><button type='button' className='workspace-primary' onClick={()=>setRetry(v=>v+1)}>Повторить</button></section>:!content?<p role='status'>Загружаем произведения…</p>:<>
    <section className='hive-franchise-hero'>
      {source&&posterUrl(source)&&<img src={posterUrl(source)} alt='' width={150} height={225}/>}
      <div><small>{scope==='series'?'Киносерия':scope==='world'?'Киновселенная':'Связанные истории'}</small><h1>{content.title}</h1><p>{total} {pluralWorks(total)} · просмотрено {count}</p><progress aria-label='Прогресс просмотра' value={count} max={Math.max(1,total)}/>
      {next?<a className='workspace-primary hive-franchise-next' href={'/film/'+next.id}>{count?'Дальше':'Начать с'}: {next.title}</a>:total>0&&count===total?<p><Trophy size={18}/> Все доступные произведения просмотрены</p>:null}
      {details?.cinematicUniverse&&scope!=='world'&&<a className='hive-franchise-link' href={'/franchise/'+id+'/world'}>Киновселенная →</a>}
      {details?.connectedStories&&scope!=='story'&&<a className='hive-franchise-link' href={'/franchise/'+id+'/story'}>Спин-оффы →</a>}</div>
    </section>
    <div className='hive-franchise-filters' role='group' aria-label='Какие части показать'><button type='button' aria-pressed={filter==='all'} onClick={()=>setFilter('all')}>Все</button><button type='button' aria-pressed={filter==='unwatched'} onClick={()=>setFilter('unwatched')}>Не смотрел</button></div>
    <p className='workspace-results-label'>{scope==='series'?'Порядок частей':'Порядок выхода (не хронология сюжета)'}</p>
    <div className='hive-franchise-grid'>{content.items.filter(item=>filter==='all'||!watched(item.id)).map(item=><FranchiseTile key={item.id} item={item}/>)}</div>
    {!!content.missing.length&&<p className='hive-franchise-missing'>Ещё не добавлено в каталог частей: {content.missing.length}.</p>}
    </>}
    </div>
  </main>
}

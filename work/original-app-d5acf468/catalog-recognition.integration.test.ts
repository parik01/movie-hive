// @vitest-environment node
import { expect,it } from 'vitest'
import { loadCatalogData } from './catalog-data'
import { readFileSync } from 'node:fs'
import { compareByPopularity } from './app/cmps/views/film/view/catalog-ranking'
it('audits recognition coverage against the actual reference movie metadata',()=>{
  const root=new URL('../',import.meta.url)
  const {localCatalog,recognition}=loadCatalogData(root)
  const reference=JSON.parse(readFileSync(new URL('catalog-data/reference-metadata.json',root),'utf8')) as {id:number;imdb_id:string;release_year:string;vote_count:number}[]
  const movies=localCatalog.filter(f=>f.tmdb_type==='movie'||(f.kind==='movie'&&f.tmdb_type!=='tv'))
  const ids=new Set(movies.map(f=>Number(f.tmdb_id)||f.id))
  const imdb=new Set(movies.map(f=>f.imdb_id).filter(Boolean))
  const top=reference.filter(r=>Number(r.release_year)>=1950&&r.id!==423204).sort((a,b)=>b.vote_count-a.vote_count).slice(0,250)
  const covered=top.filter(r=>ids.has(r.id)||imdb.has(r.imdb_id))
  console.log('Recognized movie coverage:',JSON.stringify({top:top.length,covered:covered.length,added:recognition.added,enriched:recognition.enriched}))
  expect(covered.length).toBeGreaterThanOrEqual(Math.floor(top.length*.9))
  expect(recognition.enriched).toBeGreaterThan(0)
  const first=[...movies].sort(compareByPopularity).slice(0,48)
  expect(first.filter(f=>Number(f.vote_count)>=1000).length).toBeGreaterThan(30)
})

// Audit imported television separately from movie coverage; count only distinct external identities.
it('audits the recognized television snapshot against the final catalog',()=>{
  const root=new URL('../',import.meta.url)
  const {localCatalog}=loadCatalogData(root)
  const rows=JSON.parse(readFileSync(new URL('catalog-data/historical-series-tvmaze.json',root),'utf8')) as {id:number;imdb_id?:string;tvmaze_id?:number;tvmaze_weight?:number;vote_count?:number}[]
  const series=localCatalog.filter(f=>f.tmdb_type==='tv'||(f.tmdb_type!=='movie'&&(f.kind==='tv'||f.kind==='anime')))
  const ids=new Set(series.map(f=>f.id))
  const imdb=new Set(series.map(f=>f.imdb_id).filter(Boolean))
  const maze=new Set(series.map(f=>String(f.tvmaze_id||'')).filter(Boolean))
  const top=[...rows].sort((a,b)=>Number(b.tvmaze_weight||0)-Number(a.tvmaze_weight||0)||Number(b.vote_count||0)-Number(a.vote_count||0)).slice(0,250)
  const covered=top.filter(f=>ids.has(f.id)||(f.imdb_id&&imdb.has(f.imdb_id))||(f.tvmaze_id&&maze.has(String(f.tvmaze_id))))
  console.log('Recognized television coverage:',JSON.stringify({series:series.length,importedRows:rows.length,top:top.length,covered:covered.length}))
  expect(top.length).toBe(250)
  expect(covered.length).toBeGreaterThanOrEqual(225)
})


it('places the Super Mario Bros Movie in cartoons, not anime, in the actual catalog',()=>{
  const {localCatalog}=loadCatalogData(new URL('../',import.meta.url))
  const mario=localCatalog.filter(f=>f.imdb_id==='tt6718170'||f.id===502356)
  expect(mario.length).toBeGreaterThan(0)
  expect(mario.every(f=>f.kind==='cartoon')).toBe(true)
})

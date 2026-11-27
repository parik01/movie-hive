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

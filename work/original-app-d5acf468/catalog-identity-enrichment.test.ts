// @vitest-environment node
import { expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { applyVerifiedCatalogIdentities, applyVerifiedCatalogPosters, loadCatalogData, type CatalogIdentityRecord, type CatalogPosterRecord } from './catalog-data'
import type { CatalogFilm } from './app/cmps/views/film/view/local-catalog'
import { publicMovieVisible } from './app/cmps/views/film/view/catalog-era'

const record:CatalogIdentityRecord={id:71,kind:'movie',type:'movie',year:2024,original_title:'Fixture',imdb_id:'tt1234567',source:'https://www.imdb.com/title/tt1234567/',source_id:71,source_property:'P4947'}
const fixture=(extra:Partial<CatalogFilm>={}):CatalogFilm=>({id:71,title:'Fixture',original_title:'Fixture',kind:'movie',tmdb_type:'movie',tmdb_id:71,release_year:2024,cast:'',...extra})

it('fills only an exact identity and preserves existing IDs and metadata',()=>{
  const row=fixture();expect(applyVerifiedCatalogIdentities([row],[record])).toBe(1)
  expect(row).toMatchObject({id:71,title:'Fixture',release_year:2024,tmdb_id:71,imdb_id:'tt1234567',source_identity_metadata:record.source})
  expect(applyVerifiedCatalogIdentities([row],[{...record,imdb_id:'tt7654321',source:'https://www.imdb.com/title/tt7654321/'}])).toBe(0)
  expect(row.imdb_id).toBe('tt1234567')
})
it('rejects unknown anchors, conflicting titles, types, sources and duplicate identities',()=>{
  for(const override of [{source_id:72},{original_title:'Other'},{year:2023},{type:'tv'},{source:'https://www.imdb.com/title/tt7654321/'},{source:'https://example.test/'}]){
    const row=fixture();expect(applyVerifiedCatalogIdentities([row],[{...record,...override}])).toBe(0);expect(row.imdb_id).toBeUndefined()
  }
  expect(applyVerifiedCatalogIdentities([fixture(),fixture({id:72,imdb_id:record.imdb_id})],[record])).toBe(0)
  expect(applyVerifiedCatalogIdentities([fixture()],[record,record])).toBe(0)
  expect(applyVerifiedCatalogIdentities([fixture({catalog_duplicate_of:72})],[record])).toBe(0)
})
it('applies the reviewed catalog snapshot without duplicates, including the correct Rebel Moon movie',()=>{
  const root=new URL('../',import.meta.url),{localCatalog}=loadCatalogData(root)
  const records=JSON.parse(readFileSync(new URL('catalog-data/catalog-identity-enrichment.json',root),'utf8')) as CatalogIdentityRecord[]
  expect(records.length).toBeGreaterThanOrEqual(475)
  const byId=new Map(localCatalog.map(f=>[f.id,f]))
  for(const r of records){expect(byId.get(r.id)?.imdb_id,String(r.id)).toBe(r.imdb_id);expect(byId.get(r.id)?.source_identity_metadata,String(r.id)).toBe(r.source)}
  expect(byId.get(848326)).toMatchObject({id:848326,tmdb_type:'movie',imdb_id:'tt14998742'})
  expect(byId.get(-1070770)).toMatchObject({id:-1070770,tmdb_type:'tv',imdb_id:'',title:'Мятежная Луна (серия фильмов)'})
  const publicRows=localCatalog.filter(f=>!f.catalog_duplicate_of&&publicMovieVisible(f))
  const ids=publicRows.flatMap(f=>/^tt\d+$/.test(String(f.imdb_id))?[String(f.imdb_id)]:[])
  expect(new Set(ids).size).toBe(ids.length)
  expect(publicRows.filter(f=>f.kind==='movie'&&!/^tt\d+$/.test(String(f.imdb_id))).length).toBe(0)
})

it('fills only missing posters from a verified exact movie identity',()=>{
  const poster:CatalogPosterRecord={id:71,imdb_id:'tt1234567',year:2024,original_title:'Fixture',source:'https://en.wikipedia.org/wiki/Fixture',poster_url:'https://upload.wikimedia.org/wikipedia/en/a/ab/Fixture.jpg'}
  const row=fixture({imdb_id:poster.imdb_id,poster_url:'/api/catalog/poster?id=71'})
  expect(applyVerifiedCatalogPosters([row],[poster])).toBe(1)
  expect(row.poster_url).toBe(poster.poster_url)
  expect(applyVerifiedCatalogPosters([row],[{...poster,poster_url:'https://thumb.wikimedia.org/wikipedia/en/a/ab/Different.jpg'}])).toBe(0)
  expect(applyVerifiedCatalogPosters([fixture({imdb_id:'tt7654321'})],[poster])).toBe(0)
  expect(applyVerifiedCatalogPosters([fixture({imdb_id:poster.imdb_id})],[{...poster,poster_url:'https://example.test/Fixture.jpg'}])).toBe(0)
  const root=new URL('../',import.meta.url),{localCatalog}=loadCatalogData(root)
  const records=JSON.parse(readFileSync(new URL('catalog-data/catalog-poster-enrichment.json',root),'utf8')) as CatalogPosterRecord[]
  expect(records).toHaveLength(23)
  const byId=new Map(localCatalog.map(f=>[f.id,f]));for(const r of records){expect(byId.get(r.id)?.poster_url,String(r.id)).toBe(r.poster_url)}
  expect(localCatalog.filter(f=>!f.catalog_duplicate_of&&publicMovieVisible(f)&&!f.poster_url&&!f.poster_path)).toHaveLength(0)
})

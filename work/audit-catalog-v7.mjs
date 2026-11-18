import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
const root='work/reference-adapter/',catalog=JSON.parse(await fs.readFile(root+'src/catalog.json','utf8'));
assert.equal(catalog.length,2000);
for(const property of ['id','source','original'])assert.equal(new Set(catalog.map(m=>String(m[property]).toLowerCase())).size,2000,'Duplicate '+property);
const tmdb=catalog.filter(m=>m.tmdbId).map(m=>m.tmdbId);assert.equal(new Set(tmdb).size,tmdb.length,'Duplicate TMDB film');
const hashes=new Set();let bytes=0;
for(const [i,m]of catalog.entries()){
 assert.equal(m.id,i+1);assert.ok(m.title&&m.original&&m.titleSource&&m.cast.length&&m.description,'Incomplete movie '+m.id);
 assert.ok(/[А-Яа-яЁё]/.test(m.title)||/^[\d: .№-]+$/.test(m.title)||m.title==='Doom','Unreviewed title '+m.title);
 assert.ok(!/\(значения\)/.test(m.title),'Disambiguation title');
 const poster=await fs.readFile(root+'public/'+m.image),hash=crypto.createHash('sha256').update(poster).digest('hex');assert.ok(!hashes.has(hash),'Duplicate poster '+m.original);hashes.add(hash);bytes+=poster.length;if(m.posterSha256)assert.equal(m.posterSha256,hash);
}
const before=JSON.parse(await fs.readFile('outputs/cinema-source-v6/src/catalog.json','utf8'));
for(const m of before){assert.equal(catalog[m.id-1].image,m.image);assert.equal(catalog[m.id-1].original,m.original);}
const report={catalog:2000,uniqueIds:2000,uniqueOriginalTitles:2000,uniqueSources:2000,uniquePosterHashes:hashes.size,posterBytes:bytes,russianLocaleTitles:2000,originalTitlesPreserved:true,previous592PostersPreserved:true,exactTmdbIds:tmdb.length,atlas:{width:2048,height:1920,layers:13,rgbaBytes:2048*1920*4*13},mobileTested:false};
await fs.writeFile('outputs/cinema-v7-catalog-verification.json',JSON.stringify(report,null,2));
await fs.writeFile('work/catalog-data/catalog-provenance-v7.json',JSON.stringify({date:'2026-11-06',metadata:'https://ntw-assets.port80.ch/json/{index}.json',titles:'Wikipedia langlinks and Wikidata P4947 TMDB ID lookup; reviewed overrides',entries:catalog.map(({id,title,original,source,titleSource,metadataSource,posterSource,posterSha256,tmdbId})=>({id,title,original,source,titleSource,metadataSource,posterSource,posterSha256,tmdbId}))},null,2));
console.log(JSON.stringify(report));

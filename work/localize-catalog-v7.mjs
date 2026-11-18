import fs from 'node:fs/promises';
const dir='work/catalog-data/';
const catalog=JSON.parse(await fs.readFile(dir+'catalog-v7-unreviewed.json','utf8'));
const overrides=JSON.parse(await fs.readFile(dir+'russian-title-overrides-v7.json','utf8'));
const curated=JSON.parse(await fs.readFile('outputs/cinema-source-v6/src/catalog.json','utf8')).slice(0,148);
const metadata=JSON.parse(await fs.readFile(dir+'reference-metadata.json','utf8'));
const metadataSource=new Map(metadata.map((m,i)=>[Number(m.id),`https://ntw-assets.port80.ch/json/${Math.floor(i/216)}.json`]));
for(const m of catalog){if(overrides[m.original]){if(overrides[m.original].year&&m.year!==overrides[m.original].year)m.releaseYearUS=m.year;Object.assign(m,overrides[m.original]);}}
let cache={};try{cache=JSON.parse(await fs.readFile(dir+'tmdb-russian-labels-v7.json','utf8'));}catch{}
const ids=[...new Set(catalog.filter(m=>m.tmdbId).map(m=>String(m.tmdbId)))].filter(id=>!Object.hasOwn(cache,id));
for(let i=0;i<ids.length;i+=80){
 const batch=ids.slice(i,i+80),values=batch.map(id=>`'${Number(id)}'`).join(' ');
 const query=`SELECT ?tmdb ?item ?label WHERE { VALUES ?tmdb { ${values} } ?item <http://www.wikidata.org/prop/direct/P4947> ?tmdb . ?item <http://www.w3.org/2000/01/rdf-schema#label> ?label FILTER(LANG(?label)='ru') }`;
 const url=new URL('https://query.wikidata.org/sparql');url.search=new URLSearchParams({query,format:'json'});
 const r=await fetch(url,{headers:{Accept:'application/sparql-results+json','User-Agent':'MovieHivePrototype/0.7 (local movie metadata lookup)'},signal:AbortSignal.timeout(45000)});
 if(r.status===429){await new Promise(resolve=>setTimeout(resolve,Number(r.headers.get('retry-after')||30)*1000));i-=80;continue;}
 if(!r.ok)throw Error('Wikidata labels HTTP '+r.status);
 const data=await r.json();for(const id of batch)cache[id]=null;
 for(const row of data.results.bindings)if(!cache[row.tmdb.value])cache[row.tmdb.value]={title:row.label.value.replace(/\s*\((?:фильм|мультфильм|телесериал|аниме)[^)]*\)$/i,''),source:row.item.value.replace('http:','https:')};
 await fs.writeFile(dir+'tmdb-russian-labels-v7.json',JSON.stringify(cache,null,2));console.log('Precise TMDB → Russian labels '+Math.min(i+80,ids.length)+'/'+ids.length);
 await new Promise(resolve=>setTimeout(resolve,400));
}
for(const m of catalog){const translated=cache[String(m.tmdbId)];if(translated&&(!/[А-Яа-яЁё]/.test(m.title)||/[А-Яа-яЁё]/.test(translated.title))){m.title=translated.title;m.titleSource=translated.source;m.titleLanguage='ru';}if(m.id<=148&&/[А-Яа-яЁё]/.test(curated[m.id-1].title)){m.title=curated[m.id-1].title;m.titleSource=curated[m.id-1].source;m.titleLanguage='ru';}if(overrides[m.original]){Object.assign(m,overrides[m.original]);m.titleLanguage='ru';}if(!m.titleSource&&/[А-Яа-яЁё]/.test(m.title))m.titleSource=m.source;if(m.tmdbId){m.ratingSource='TMDB';m.metadataSource=metadataSource.get(m.tmdbId);}}
await fs.writeFile(dir+'catalog-v7-localized.json',JSON.stringify(catalog,null,2));
console.log('Localised '+catalog.length+'; Latin title review: '+JSON.stringify(catalog.filter(m=>!/[А-Яа-яЁё]/.test(m.title)).map(m=>({id:m.id,title:m.title,original:m.original,source:m.titleSource}))));

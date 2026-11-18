import fs from 'node:fs/promises';
import crypto from 'node:crypto';
const dir='work/catalog-data/',root='work/reference-adapter/';
const catalog=JSON.parse(await fs.readFile(root+'src/catalog.json','utf8'));
const ru=JSON.parse(await fs.readFile(dir+'russian-titles-v7.json','utf8'));
const metadata=JSON.parse(await fs.readFile(dir+'reference-metadata.json','utf8'));
const key=s=>s.toLowerCase().normalize('NFKC').replace(/[’‘]/g,"'").replace(/[^\p{L}\p{N}]/gu,'');
const metaByTitle=new Map(metadata.map(m=>[key(m.title)+'|'+m.release_year,m]));
const ruFor=m=>ru[m.href?.replaceAll('_',' ')||decodeURIComponent(m.source?.split('/wiki/')[1]||'').replaceAll('_',' ')];
const hashes=new Set();for(const m of catalog)hashes.add(crypto.createHash('sha256').update(await fs.readFile(root+'public/'+m.image)).digest('hex'));
const seen=new Set(catalog.map(m=>key(m.original))),sources=new Set(catalog.map(m=>m.source));
const candidates=JSON.parse(await fs.readFile(dir+'candidates-2000.json','utf8')).filter(m=>ruFor(m)?.title);
const completed=[];let next=0,stopUntil=0;
const wait=ms=>new Promise(r=>setTimeout(r,ms));
async function worker(){while(next<candidates.length&&completed.length<2000-catalog.length){const order=next++,m=candidates[order],source='https://en.wikipedia.org/wiki/'+m.href;
 if(seen.has(key(m.title))||sources.has(source))continue;
 const posterSource='https://image.tmdb.org/t/p/w342'+m.tmdb.poster_path,cache=dir+'posters/'+crypto.createHash('sha256').update(posterSource).digest('hex');
 try{let bytes;try{bytes=await fs.readFile(cache);}catch{let r;for(let attempt=0;attempt<4;attempt++){await wait(Math.max(160,stopUntil-Date.now()));r=await fetch(posterSource,{signal:AbortSignal.timeout(25000)});if(r.status!==429)break;const retry=r.headers.get('retry-after'),seconds=Number(retry)||Math.max(15,(Date.parse(retry)-Date.now())/1000)||15;stopUntil=Math.max(stopUntil,Date.now()+seconds*1000);console.log('Poster rate limit, pausing');}if(r.status===429)throw Error('RATE_LIMIT_STOP');if(!r.ok)continue;const mime=r.headers.get('content-type');if(!mime?.startsWith('image/'))continue;bytes=Buffer.from(await r.arrayBuffer());if(bytes.length<1000)continue;await fs.writeFile(cache,bytes);}
 const hash=crypto.createHash('sha256').update(bytes).digest('hex');if(hashes.has(hash)||seen.has(key(m.title))||sources.has(source))continue;
 hashes.add(hash);seen.add(key(m.title));sources.add(source);completed.push({order,m,bytes,hash,posterSource});if(completed.length%100===0)console.log('New posters '+completed.length+'/1408');
 }catch(error){if(error.message==='RATE_LIMIT_STOP')throw error;console.log('Poster skip '+m.title+' '+error.message);}
}}
await Promise.all(Array.from({length:8},()=>worker()));
const additions=completed.sort((a,b)=>a.order-b.order).slice(0,2000-catalog.length);
if(catalog.length+additions.length!==2000)throw Error('Not enough translated poster candidates: '+additions.length);
for(const item of additions){const {m,bytes,hash,posterSource}=item,id=catalog.length+1,image=`posters/${id}.jpg`,translation=ruFor(m);
 await fs.writeFile(root+'public/'+image,bytes);catalog.push({id,title:translation.title,titleLanguage:'ru',titleSource:translation.source,original:m.title,year:Number(m.year),kind:'movie',genres:m.genres||[],cast:m.cast.slice(0,4),description:m.tmdb.overview||m.extract,descriptionLanguage:'en',image,source:'https://en.wikipedia.org/wiki/'+m.href,posterSource,posterSha256:hash,tmdbId:Number(m.tmdb.id),rating:Number(m.tmdb.vote_average),ratingSource:'TMDB · архив',tagline:m.tmdb.tagline||''});
}
for(const m of catalog){const translation=ruFor(m);if(translation?.title){m.title=translation.title;m.titleLanguage='ru';m.titleSource=translation.source;}const meta=metaByTitle.get(key(m.original)+'|'+m.year);if(meta){m.tmdbId=Number(meta.id);m.rating=Number(meta.vote_average);m.ratingSource='TMDB · архив';m.tagline=meta.tagline||'';}}
await fs.writeFile(dir+'catalog-v7-unreviewed.json',JSON.stringify(catalog,null,2));
console.log('DONE: 2000 posters; titles requiring review '+JSON.stringify(catalog.filter(m=>!m.titleSource&&!/[А-Яа-яЁё]/.test(m.title)).map(m=>({id:m.id,title:m.title,original:m.original}))));

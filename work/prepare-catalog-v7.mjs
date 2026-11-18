import fs from 'node:fs/promises';
const dir='work/catalog-data/';
function csv(text){const rows=[];let row=[],value='',quoted=false;for(let i=0;i<text.length;i++){const c=text[i];if(c==='"'){if(quoted&&text[i+1]==='"'){value+='"';i++;}else quoted=!quoted;}else if(!quoted&&(c===','||c==='\n')){row.push(value.replace(/\r$/,''));value='';if(c==='\n'){rows.push(row);row=[];}}else value+=c;}if(value||row.length){row.push(value);rows.push(row);}const keys=rows.shift();return rows.filter(r=>r.length===keys.length).map(r=>Object.fromEntries(keys.map((k,i)=>[k,r[i]])));}
const file=dir+'movies-metadata.csv';
try{await fs.access(file);}catch{const r=await fetch('https://raw.githubusercontent.com/MikkelHansen95/dataset/master/movies_metadata.csv',{signal:AbortSignal.timeout(90000)});if(!r.ok)throw Error(r.status);await fs.writeFile(file,await r.text());}
const all=csv(await fs.readFile(file,'utf8')).filter(m=>m.poster_path?.startsWith('/')).map(m=>({...m,release_year:m.release_date?.slice(0,4)}));
all.push(...JSON.parse(await fs.readFile(dir+'reference-batch-0.json','utf8')));
const normal=s=>s.toLowerCase().normalize('NFKC').replace(/[’‘]/g,"'").replace(/[^\p{L}\p{N}]/gu,'');
const byTitle=new Map(all.map(m=>[normal(m.title)+'|'+m.release_year,m]));
const catalog=JSON.parse(await fs.readFile('work/reference-adapter/src/catalog.json','utf8'));
const seen=new Set(catalog.map(m=>normal(m.original))),sources=new Set(catalog.map(m=>m.source));
const source=[];for(const decade of ['1990s','2000s','2010s','2020s'])source.push(...JSON.parse(await fs.readFile(dir+`movies-${decade}.json`,'utf8')));
const candidates=[];
for(const m of source){const meta=byTitle.get(normal(m.title)+'|'+m.year);if(meta?.poster_path&&Number(meta.vote_count)>=40&&m.cast.length>=2&&!seen.has(normal(m.title))&&!sources.has('https://en.wikipedia.org/wiki/'+m.href))candidates.push({...m,tmdb:meta});}
candidates.sort((a,b)=>Number(b.tmdb.vote_count)-Number(a.tmdb.vote_count));
await fs.writeFile(dir+'candidates-2000.json',JSON.stringify(candidates));
await fs.writeFile(dir+'reference-metadata.json',JSON.stringify(all));
console.log('Metadata '+all.length+'; matched additional candidates '+candidates.length);

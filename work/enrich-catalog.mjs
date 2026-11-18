import fs from 'node:fs/promises';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
const root='work/reference-adapter/';
const file=root+'src/catalog.json',catalog=JSON.parse(await fs.readFile(file,'utf8'));
const descriptions=JSON.parse(await fs.readFile('work/catalog-original-descriptions.json','utf8'));
for(const movie of catalog){
  if(descriptions[movie.id])movie.description=descriptions[movie.id];if(movie.id===22&&!movie.genres.length)movie.genres=['Horror','Thriller'];
  if(!movie.cast.length&&movie.source.startsWith('https://www.tvmaze.com/shows/')){
    const showId=new URL(movie.source).pathname.split('/')[2],cache=`work/catalog-data/cast-${showId}.json`;let credits;
    try{credits=JSON.parse(await fs.readFile(cache,'utf8'));}catch{const response=await fetch(`https://api.tvmaze.com/shows/${showId}/cast`,{signal:AbortSignal.timeout(15000)});if(!response.ok)throw Error('TVMaze '+response.status);credits=await response.json();await fs.writeFile(cache,JSON.stringify(credits));}
    movie.cast=[...new Set(credits.map(item=>item.person?.name).filter(Boolean))].slice(0,4);
    movie.castSource=`https://api.tvmaze.com/shows/${showId}/cast`;
  }
}
assert.equal(catalog.length,148);assert.equal(new Set(catalog.map(m=>m.id)).size,148);assert.equal(new Set(catalog.map(m=>m.original)).size,148);
const hashes=[];
for(const movie of catalog){assert.ok(movie.title&&movie.description&&movie.image&&movie.source);assert.ok(movie.cast.length>0);const bytes=await fs.readFile(root+'public/'+movie.image);assert.ok(bytes.length>1000);hashes.push(crypto.createHash('sha256').update(bytes).digest('hex'));}
assert.equal(new Set(hashes).size,148,'Every referenced poster must be distinct');
await fs.writeFile(file,JSON.stringify(catalog,null,2));
console.log('PASS: 148 unique IDs, titles, poster files and poster hashes; all descriptions, actors and sources present');

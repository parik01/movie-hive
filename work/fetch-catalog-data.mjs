import fs from 'node:fs/promises';
await fs.mkdir('work/catalog-data',{recursive:true});
for(const decade of ['1990s','2000s','2010s','2020s']){
  const file=`work/catalog-data/movies-${decade}.json`;
  try{await fs.stat(file);continue;}catch{}
  const response=await fetch(`https://raw.githubusercontent.com/servant-42/wikipedia-movie-data/master/movies-${decade}.json`,{signal:AbortSignal.timeout(60000)});
  if(!response.ok)throw new Error(`${decade}: ${response.status}`);
  const json=await response.json();if(!Array.isArray(json))throw new Error('Invalid data');
  await fs.writeFile(file,JSON.stringify(json));console.log(`${decade}: ${json.length} metadata records`);
}

import { mkdir, writeFile, rm, rename } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../public/hive-static/', import.meta.url))
const staging = join(root, 'staging')
const origin = 'https://lampac.48-102-181-54.sslip.io'
const atlasVersion = process.env.MOVIE_HIVE_ATLAS_VERSION
if (atlasVersion && !/^[a-f0-9]{20}$/.test(atlasVersion)) throw Error('Invalid atlas revision')
const remoteAtlas = atlasVersion ? '/movie-hive-assets/atlas/'+atlasVersion : '/movie-hive-assets/media'
const fields = ['id','title','original_title','release_year','release_date','vote_average','vote_count','poster_path','poster_url','backdrop_path','imdb_id','tmdb_id','tmdb_type','tvmaze_id','kind','genres','tagline','overview','cast','director','runtime','popularity']
const tasks = []
for(let i=0;i<241;i++) tasks.push({type:'metadata',key:String(i),path:'json/'+i+'.json',source:'/movie-hive-localized/json/'+i+'.json'})
// Low and medium atlases cover the entire Hive. The central 10 HD layers cover
// the initial view; other HD layers remain available through the existing origin.
for(const [quality,count,width,height] of [['low',1,2048,624],['mid',10,1980,1980],['high',10,1980,1980]]){
  for(const format of ['dds','ktx']) for(let i=0;i<count;i++){
    const key=quality+'/'+format+'/'+i+'.'+format
    tasks.push({type:'atlas',key,path:'atlas/'+key,source:remoteAtlas+'/'+key,width,height,format})
  }
}
function validateAtlas(bytes, task){
  const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength)
  if(task.format==='dds'){
    if(bytes.length!==128+task.width*task.height/2||v.getUint32(0,true)!==0x20534444||v.getUint32(12,true)!==task.height||v.getUint32(16,true)!==task.width||v.getUint32(84,true)!==0x31545844)throw Error('DDS identity or dimensions')
  }else{
    if(bytes.length<64+task.width*task.height/2||v.getUint32(0,false)!==0xab4b5458||v.getUint32(36,true)!==task.width||v.getUint32(40,true)!==task.height)throw Error('KTX identity or dimensions')
  }
}
async function download(task){
  // Build-only public assets; no authentication headers or user data.
  const response=await fetch(origin+task.source,{signal:AbortSignal.timeout(18000),redirect:'error'})
  if(!response.ok)throw Error('HTTP '+response.status)
  if(task.type==='metadata'){
    const rows=await response.json()
    if(!Array.isArray(rows)||!rows.length||rows.length>216||rows.some(row=>row!==null&&(!Number.isSafeInteger(Number(row.id))||!row.title)))throw Error('Invalid metadata batch')
    // Keep exact positions: atlas cell 216*n+i must always point to original row i.
    return Buffer.from(JSON.stringify(rows.map(row=>row===null?null:Object.fromEntries(fields.filter(key=>typeof row[key]==='string'||typeof row[key]==='number').map(key=>[key,row[key]])))))
  }
  const bytes=Buffer.from(await response.arrayBuffer())
  validateAtlas(bytes,task)
  return bytes
}
await mkdir(root,{recursive:true})
await rm(staging,{recursive:true,force:true})
await mkdir(staging,{recursive:true})
const done=[]
const failed=[]
let cursor=0
await Promise.all(Array.from({length:10},async()=>{
  while(cursor<tasks.length){
    const task=tasks[cursor++]
    try{
      const data=await download(task)
      await mkdir(join(staging,task.path,'..'),{recursive:true})
      await writeFile(join(staging,task.path),data)
      done.push({...task,hash:createHash('sha256').update(data).digest('hex'),size:data.length})
    }catch(error){failed.push({path:task.path,error:String(error.message||error)})}
  }
}))
const revision=createHash('sha256').update(done.sort((a,b)=>a.path.localeCompare(b.path)).map(x=>x.path+':'+x.hash).join('\n')).digest('hex').slice(0,20)
await rm(join(root,revision),{recursive:true,force:true})
await rename(staging,join(root,revision))
const manifest={revision,metadata:done.filter(x=>x.type==='metadata').map(x=>Number(x.key)),atlas:done.filter(x=>x.type==='atlas').map(x=>x.key)}
await writeFile(join(root,'manifest.json'),JSON.stringify(manifest))
console.log('HIVE_STATIC_ASSETS',JSON.stringify({revision,metadata:manifest.metadata.length,atlas:manifest.atlas.length,bytes:done.reduce((sum,x)=>sum+x.size,0),failed:failed.length,examples:failed.slice(0,5)}))
// A partial mirror is safe: the client uses the existing origin for missing files.

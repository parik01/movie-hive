// Explicit opt-in read-only smoke test. Never logs signed media URLs, tokens or user data.
// Usage: node scripts/check-preview.mjs https://your-preview.example [--playback]
const origin = process.argv[2]
if (!origin || !/^https?:\/\//.test(origin)) throw new Error('Pass a development or preview origin.')
const playback = process.argv.includes('--playback')
const report=[]
async function check(path, validate, timeout=15000) {
  const start=performance.now()
  try {
    const response=await fetch(new URL(path,origin),{signal:AbortSignal.timeout(timeout)})
    if(!response.ok)throw new Error('HTTP '+response.status)
    const data=await response.json()
    if(!validate(data))throw new Error('Unexpected response')
    report.push({path,ok:true,ms:Math.round(performance.now()-start)})
  } catch(error){report.push({path,ok:false,ms:Math.round(performance.now()-start),error:String(error.message).slice(0,100)})}
}
for(const kind of ['movie','tv','cartoon','anime']) await check('/api/catalog?kind='+kind+'&page=1',d=>Array.isArray(d.items)&&d.items.length>0&&Number.isFinite(d.total))
await check('/api/catalog/lookup?ids=19995,76600,83533',d=>Array.isArray(d)&&[19995,76600,83533].every(id=>d.some(item=>item.id===id)))
await check('/api/catalog/item?id=1084244',d=>d.film?.id===1084244)
if(playback)for(const id of [19995,76600,862])await check('/api/playback?id='+id,d=>Array.isArray(d.sources)&&d.sources.length>0,35000)
console.table(report)
if(report.some(item=>!item.ok))process.exitCode=1

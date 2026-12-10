import type { IncomingMessage, ServerResponse } from 'node:http'

// Known channel receives priority. Other public embeddable search results require user selection.
const channels: Record<string,string> = {'tt0283226':'UCpRCUAfOMcVkZndsT60TWzA'}
type Video = {id?:string;snippet?:{channelId?:string;title?:string;channelTitle?:string;defaultAudioLanguage?:string;defaultLanguage?:string;liveBroadcastContent?:string};status?:{embeddable?:boolean;privacyStatus?:string};contentDetails?:{duration?:string}}
export function matchesEpisode(title:string,season:number,episode:number){
  const match=title.match(/\b(?:season)\s*(\d+)\s*[,·:–-]?\s*(?:episode)\s*(\d+)(?!\d|\s*[-–&+]\s*\d)/i)??title.match(/сезон\s*(\d+)\s*[,·:–-]?\s*(?:эпизод|серия)\s*(\d+)(?!\d|\s*[-–&+]\s*\d)/i)
  return !!match&&Number(match[1])===season&&Number(match[2])===episode&&/полная серия|полный эпизод/i.test(title)&&!/(?:сборник|подряд|трейлер|компиляция)/i.test(title)
}
export function eligibleVideo(v:Video,channel:string,season:number,episode:number){
  const m=v.contentDetails?.duration?.match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/)
  const seconds=m?Number(m[1]??0)*3600+Number(m[2]??0)*60+Number(m[3]??0):0
  return /^[\w-]{11}$/.test(v.id??'')&&v.snippet?.channelId===channel&&matchesEpisode(v.snippet?.title??'',season,episode)&&v.status?.embeddable===true&&v.status.privacyStatus==='public'&&seconds>=15*60&&seconds<=35*60
}
type Candidate={videoId:string;title:string;channel:string;seconds:number;audioLanguage:string;knownChannel:boolean}
const normalize=(s:string)=>s.normalize('NFKC').toLowerCase().replace(/ё/g,'е').replace(/[^\p{L}\p{N}]+/gu,' ').trim()
const contains=(text:string,phrase:string)=>!!phrase&&(' '+text+' ').includes(' '+phrase+' ')
export function episodeNumbers(title:string):[number,number]|undefined {
  const m=title.match(/(?:сезон|season)\s*(\d+)\s*[,·:–-]?\s*(?:эпизод|серия|episode)\s*(\d+)(?!\d|\s*[-–&+]\s*\d)/i)
    ??title.match(/(?:^|[\s(])s(\d+)\s*e(\d+)(?!\d|\s*[-–&+]\s*\d)/i)
    ??title.match(/(?:^|\s)(\d+)\s*(?:сезон|season)\s*[,·:–-]?\s*(\d+)\s*(?:серия|эпизод|episode)(?!\p{L})/iu)
  return m?[Number(m[1]),Number(m[2])]:undefined
}
export function candidateVideo(v:Video,showTitles:string[],season:number,episode:number,episodeName:string,runtime:number,knownChannel?:string):Candidate|undefined{
  const raw=v.snippet?.title??'', title=normalize(raw)
  const known=!!knownChannel&&v.snippet?.channelId===knownChannel
  if(!/^[\w-]{11}$/.test(v.id??'')||v.status?.privacyStatus!=='public'||!v.status.embeddable||['live','upcoming'].includes(v.snippet?.liveBroadcastContent??''))return
  if(/сборник|подряд|трейлер|компиляц|обзор|реакция|нарезка|все серии|trailer|compilation|reaction|review|all episodes|shorts/i.test(raw))return
  if(/(?:s\d+\s*e\d+|(?:эпизод|серия|episode)\s*\d+)\s*[-–&+]\s*\d+/i.test(raw))return
  const numbers=episodeNumbers(raw)
  const named=normalize(episodeName)
  if(numbers&&(numbers[0]!==season||numbers[1]!==episode))return
  if(!numbers&&!(named.length>=5&&contains(title,named)))return
  if(!known&&!showTitles.some(t=>contains(title,normalize(t))))return
  const m=v.contentDetails?.duration?.match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/)
  const seconds=m?Number(m[1]??0)*3600+Number(m[2]??0)*60+Number(m[3]??0):0
  if(runtime>0?(seconds<runtime*60*.65||seconds>runtime*60*1.4):seconds<240||seconds>2700)return
  const audio=v.snippet?.defaultAudioLanguage??''
  if(audio&&!/^ru(?:-|$)/i.test(audio))return
  return {videoId:v.id!,title:raw,channel:v.snippet?.channelTitle??'',seconds,audioLanguage:audio,knownChannel:known}
}
const cache=new Map<string,{expires:number;candidates:Candidate[]}>()
const pending=new Map<string,Promise<Candidate[]>>()
let searchWindow=0,searchCount=0
export default async function handler(req:IncomingMessage,res:ServerResponse){
  function send(status:number,data:unknown){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(data))}
  if(req.method!=='GET')return send(405,{error:'Метод не поддерживается.'})
  const q=new URL(req.url??'/', 'http://localhost').searchParams
  const imdb=q.get('imdb')??'',season=Number(q.get('season')),episode=Number(q.get('episode'))
  const title=(q.get('title')??'').trim().slice(0,120),original=(q.get('original')??'').trim().slice(0,120),name=(q.get('name')??'').trim().slice(0,120)
  const runtime=Number(q.get('runtime'))||0
  const channel=Object.hasOwn(channels,imdb)?channels[imdb]:undefined
  if(!title||!Number.isSafeInteger(season)||season<1||season>100||!Number.isSafeInteger(episode)||episode<1||episode>1000||runtime<0||runtime>180)return send(400,{error:'Недостаточно данных для поиска серии.'})
  const key=process.env.MOVIE_HIVE_YOUTUBE_API_KEY
  if(!key)return send(503,{error:'YouTube Data API пока не настроен.'})
  const cacheKey=JSON.stringify([imdb,normalize(title),normalize(original),season,episode,normalize(name),runtime])
  const reply=(candidates:Candidate[])=>candidates.length?send(200,{candidates}):send(404,{error:'На YouTube не найдено подходящего видео. Попробуйте другой источник.'})
  const saved=cache.get(cacheKey)
  if(saved&&saved.expires>Date.now())return reply(saved.candidates)
  try{
    async function get(resource:string,params:Record<string,string>){
      const url=new URL('https://www.googleapis.com/youtube/v3/'+resource)
      for(const [k,v] of Object.entries({...params,key:key!}))url.searchParams.set(k,v)
      if(resource==='search'){
        const now=Date.now()
        if(now-searchWindow>60000){searchWindow=now;searchCount=0}
        if(searchCount>=8)throw Error('Search busy')
        searchCount++
      }
      const response=await fetch(url,{signal:AbortSignal.timeout(7000)})
      if(!response.ok)throw Error('YouTube API unavailable')
      return await response.json()
    }
    async function find():Promise<Candidate[]>{
      async function details(ids:string[]){
        const unique=[...new Set(ids.filter(id=>/^[\w-]{11}$/.test(id)))].slice(0,50)
        const videos:Video[]=unique.length?(await get('videos',{part:'snippet,status,contentDetails',id:unique.join(',')})).items??[]:[]
        return videos.flatMap(v=>{const c=candidateVideo(v,[title,original],season,episode,name,runtime,channel);return c?[c]:[]})
      }
      if(channel){
        const data=await get('search',{part:'snippet',channelId:channel,type:'video',q:'Сезон '+season+' Эпизод '+episode,videoEmbeddable:'true',maxResults:'20',relevanceLanguage:'ru'})
        const found=await details((data.items??[]).map((i:{id?:{videoId?:string}})=>i.id?.videoId??''))
        if(found.length)return found.slice(0,6)
      }
      const query=title+' '+season+' сезон '+episode+' серия'+(name?' '+name:'')+' на русском'
      const data=await get('search',{part:'snippet',type:'video',q:query,videoEmbeddable:'true',videoSyndicated:'true',maxResults:'25',relevanceLanguage:'ru'})
      let found=await details((data.items??[]).map((i:{id?:{videoId?:string}})=>i.id?.videoId??''))
      if(!found.length&&original&&normalize(original)!==normalize(title)&&searchCount<8){
        const alt=await get('search',{part:'snippet',type:'video',q:original+' S'+String(season).padStart(2,'0')+'E'+String(episode).padStart(2,'0')+' Russian',videoEmbeddable:'true',videoSyndicated:'true',maxResults:'25',relevanceLanguage:'ru'})
        found=await details((alt.items??[]).map((i:{id?:{videoId?:string}})=>i.id?.videoId??''))
      }
      return found.sort((a,b)=>Number(b.knownChannel)-Number(a.knownChannel)||Number(!!b.audioLanguage)-Number(!!a.audioLanguage)).slice(0,6)
    }
    let promise=pending.get(cacheKey)
    if(!promise){promise=find();pending.set(cacheKey,promise)}
    const candidates=await promise
    if(cache.size>=256)cache.delete(cache.keys().next().value!)
    cache.set(cacheKey,{candidates,expires:Date.now()+(candidates.length?3600000:300000)})
    return reply(candidates)
  }catch{return send(503,{error:'YouTube временно недоступен или превышена квота API.'})}
  finally{pending.delete(cacheKey)}
}

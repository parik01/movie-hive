import type { IncomingMessage, ServerResponse } from 'node:http'

// Pilot: only the identified Russian-language series channel, not unrestricted video search.
const channels: Record<string,string> = {'tt0283226':'UCpRCUAfOMcVkZndsT60TWzA'}
type Video = {id?:string;snippet?:{channelId?:string;title?:string};status?:{embeddable?:boolean;privacyStatus?:string};contentDetails?:{duration?:string}}
export function matchesEpisode(title:string,season:number,episode:number){
  const match=title.match(/\b(?:season)\s*(\d+)\s*[,·:–-]?\s*(?:episode)\s*(\d+)(?!\d|\s*[-–&+]\s*\d)/i)??title.match(/сезон\s*(\d+)\s*[,·:–-]?\s*(?:эпизод|серия)\s*(\d+)(?!\d|\s*[-–&+]\s*\d)/i)
  return !!match&&Number(match[1])===season&&Number(match[2])===episode&&/полная серия|полный эпизод/i.test(title)&&!/(?:сборник|подряд|трейлер|компиляция)/i.test(title)
}
export function eligibleVideo(v:Video,channel:string,season:number,episode:number){
  const m=v.contentDetails?.duration?.match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/)
  const seconds=m?Number(m[1]??0)*3600+Number(m[2]??0)*60+Number(m[3]??0):0
  return /^[\w-]{11}$/.test(v.id??'')&&v.snippet?.channelId===channel&&matchesEpisode(v.snippet?.title??'',season,episode)&&v.status?.embeddable===true&&v.status.privacyStatus==='public'&&seconds>=15*60&&seconds<=35*60
}
const cache=new Map<string,{expires:number;videoId:string|null}>()
export default async function handler(req:IncomingMessage,res:ServerResponse){
  function send(status:number,data:unknown){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(data))}
  if(req.method!=='GET')return send(405,{error:'Метод не поддерживается.'})
  const q=new URL(req.url??'/', 'http://localhost').searchParams
  const imdb=q.get('imdb')??'',season=Number(q.get('season')),episode=Number(q.get('episode'))
  const channel=Object.hasOwn(channels,imdb)?channels[imdb]:undefined
  if(!channel||!Number.isSafeInteger(season)||season<1||season>100||!Number.isSafeInteger(episode)||episode<1||episode>1000)return send(404,{error:'Для этой серии пока нет проверенного канала YouTube.'})
  const key=process.env.MOVIE_HIVE_YOUTUBE_API_KEY
  if(!key)return send(503,{error:'YouTube Data API пока не настроен.'})
  const cacheKey=imdb+':'+season+':'+episode
  const saved=cache.get(cacheKey)
  if(saved&&saved.expires>Date.now())return saved.videoId?send(200,{videoId:saved.videoId}):send(404,{error:'Полная серия на проверенном канале не найдена.'})
  try{
    async function get(resource:string,params:Record<string,string>){
      const url=new URL('https://www.googleapis.com/youtube/v3/'+resource)
      for(const [k,v] of Object.entries({...params,key:key!}))url.searchParams.set(k,v)
      const response=await fetch(url,{signal:AbortSignal.timeout(7000)})
      if(!response.ok)throw Error('YouTube API unavailable')
      return await response.json()
    }
    // Read the channel uploads playlist rather than making costly unrestricted searches.
    const ids:string[]=[]
    let pageToken=''
    for(let page=0;page<4;page++){
      const data=await get('playlistItems',{part:'snippet,contentDetails',playlistId:'UU'+channel.slice(2),maxResults:'50',...(pageToken?{pageToken}:{})})
      for(const item of data.items??[])if(matchesEpisode(item.snippet?.title??'',season,episode)&&/^[\w-]{11}$/.test(item.contentDetails?.videoId??''))ids.push(item.contentDetails.videoId)
      pageToken=data.nextPageToken??''
      if(!pageToken)break
    }
    const unique=[...new Set(ids)].slice(0,50)
    const videos:Video[]=unique.length?(await get('videos',{part:'snippet,status,contentDetails',id:unique.join(',')})).items??[]:[]
    const valid=videos.filter(v=>eligibleVideo(v,channel,season,episode))
    const videoId=valid.length===1?valid[0].id!:null
    if(cache.size>=256)cache.delete(cache.keys().next().value!)
    cache.set(cacheKey,{videoId,expires:Date.now()+(videoId?3600000:300000)})
    return videoId?send(200,{videoId}):send(404,{error:'Полная серия на проверенном канале не найдена однозначно.'})
  }catch{return send(503,{error:'YouTube временно недоступен или превышена квота API.'})}
}

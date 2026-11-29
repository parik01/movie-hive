import { createChoiceRoomApi } from '../../../choice-room-api'
import type { ChoiceState, RoomSettings } from '../../../choice-games'
import { loadCatalogBasic,type CatalogFilm } from '../views/film/view/local-catalog'
type Engine=ReturnType<typeof createChoiceRoomApi>
const rooms=new Map<string,Engine>()
export const hasLocalRoom=(code:string)=>rooms.has(code)
export async function localChoiceRequest(player:string,code:string,action:string|undefined,data:object|undefined,signal?:AbortSignal):Promise<ChoiceState>{
 signal?.throwIfAborted()
 const settings=(data as {settings?:RoomSettings})?.settings
 let engine=rooms.get(code)
 if(action==='practice'||action==='create'){
   const response=await fetch('/api/catalog/game-pool?kind='+encodeURIComponent(settings?.kind||'all'),{signal})
   if(!response.ok)throw Error('Не удалось загрузить фильмы для локальной игры. Повторите попытку.')
   const pool=await response.json() as CatalogFilm[]
   if(!Array.isArray(pool)||!pool.length)throw Error('Нет подходящих произведений для игры.')
   engine=createChoiceRoomApi(pool,undefined,async ids=>(await Promise.all(ids.map(id=>loadCatalogBasic(id,AbortSignal.timeout(8000)).then(d=>d.film).catch(()=>null)))).filter((f):f is CatalogFilm=>!!f))
 }
 if(!engine)throw Error('Локальная игра завершилась. Начните новую.')
 const url='/api/choice-room?'+new URLSearchParams({code,action:action??''})
 const req={url,method:action?'POST':'GET',headers:{'x-room-player':player},setEncoding:()=>{},async *[Symbol.asyncIterator](){yield JSON.stringify(data??{})}}
 let status=500,result:ChoiceState|{error?:string}={error:'Не удалось выполнить действие'}
 const res={writeHead(value:number){status=value},end(value:string){result=JSON.parse(value)}}
 await engine(req as unknown as Parameters<Engine>[0],res as unknown as Parameters<Engine>[1],()=>{})
 signal?.throwIfAborted()
 if(status!==200)throw Error('error' in result?result.error||'Ошибка игры':'Ошибка игры')
 const state=result as ChoiceState
 if(action==='leave')rooms.delete(code)
 else{if(!rooms.has(state.code)&&rooms.size>=8)rooms.delete(rooms.keys().next().value!);rooms.set(state.code,engine)}
 return state
}

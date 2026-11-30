import { useEffect,useState } from 'react'
import { accountClient } from '@/store/account'
export type CollectionAccess = { mode:'private'|'selected'|'friends'; allowed_accounts:string[] }
export const privateAccess:CollectionAccess={mode:'private',allowed_accounts:[]}
type Friend={account_id:string;name:string;code:string}

export async function saveCollectionAccess(owner:string,id:string,value:CollectionAccess){
  const db=accountClient
  if(!db)throw Error('Войдите в аккаунт')
  const {data:session}=await db.auth.getSession()
  if(session.session?.user.id!==owner)throw Error('Аккаунт изменился')
  const allowed=value.mode==='selected'?[...new Set(value.allowed_accounts)].slice(0,100):[]
  const {error}=await db.from('personal_collection_access').upsert({owner_id:owner,collection_id:id,mode:value.mode,allowed_accounts:allowed},{onConflict:'owner_id,collection_id'})
  if(error)throw error
}
export function CollectionAccessFields({owner,value,onChange,disabled=false}:{owner:string;value:CollectionAccess;onChange:(value:CollectionAccess)=>void;disabled?:boolean}){
  const [friends,setFriends]=useState<Friend[]>()
  const [failed,setFailed]=useState(false)
  const [retry,setRetry]=useState(0)
  useEffect(()=>{
    if(value.mode!=='selected'||!accountClient)return
    const request=new AbortController()
    setFriends(undefined);setFailed(false)
    void Promise.resolve(accountClient.rpc('get_friends_directory').abortSignal(request.signal)).then(({data,error})=>{
      if(request.signal.aborted)return
      if(error){setFailed(true);return}
      setFriends((data as Friend[]??[]).filter(f=>f.account_id!==owner))
    }).catch(()=>{if(!request.signal.aborted)setFailed(true)})
    return ()=>request.abort()
  },[owner,value.mode,retry])
  return <fieldset className='collection-access-fields' disabled={disabled}>
    <legend>Кто может видеть коллекцию</legend>
    {([['private','Только я'],['selected','Выбранные друзья'],['friends','Все друзья']] as const).map(([mode,label])=>
      <label key={mode}><input type='radio' checked={value.mode===mode} onChange={()=>onChange({mode,allowed_accounts:mode==='selected'?value.allowed_accounts:[]})}/>{label}</label>)}
    {value.mode==='selected'&&<div className='collection-access-friends'>
      <p>Отметьте друзей, которым разрешён просмотр. Остальные не увидят коллекцию.</p>
      {failed?<button type='button' onClick={()=>setRetry(n=>n+1)}>Не удалось загрузить друзей · Повторить</button>:friends===undefined?<p role='status'>Загрузка друзей…</p>:!friends.length?<p>Список друзей пуст</p>:friends.map(friend=>
        <label key={friend.account_id}><input type='checkbox' checked={value.allowed_accounts.includes(friend.account_id)} onChange={e=>onChange({...value,allowed_accounts:e.target.checked?[...new Set([...value.allowed_accounts,friend.account_id])]:value.allowed_accounts.filter(id=>id!==friend.account_id)})}/>{friend.name}</label>)}
      <small>Выбрано: {value.allowed_accounts.length}. Доступ только для просмотра.</small>
    </div>}
  </fieldset>
}
export function CollectionAccessSettings({owner,id}:{owner:string;id:string}){
  const [value,setValue]=useState<CollectionAccess>()
  const [busy,setBusy]=useState(false)
  const [status,setStatus]=useState('')
  useEffect(()=>{
    const request=new AbortController()
    if(!accountClient){setStatus('Настройки доступа недоступны');return}
    void Promise.resolve(accountClient.from('personal_collection_access').select('mode,allowed_accounts').eq('owner_id',owner).eq('collection_id',id).abortSignal(request.signal).maybeSingle()).then(({data,error})=>{
      if(request.signal.aborted)return
      if(error){setStatus('Не удалось загрузить настройки доступа');return}
      setValue(data as CollectionAccess??privateAccess)
    }).catch(()=>{if(!request.signal.aborted)setStatus('Не удалось загрузить настройки доступа')})
    return ()=>request.abort()
  },[owner,id])
  return <section className='collection-access-settings'>
    {value&&<><CollectionAccessFields owner={owner} value={value} onChange={setValue} disabled={busy}/>
      <button type='button' className='workspace-primary' disabled={busy||(value.mode==='selected'&&!value.allowed_accounts.length)} onClick={async()=>{
        setBusy(true);setStatus('')
        try{await saveCollectionAccess(owner,id,value);setStatus('Доступ сохранён')}catch{setStatus('Не удалось сохранить доступ. Прежние настройки не изменены.')}finally{setBusy(false)}
      }}>Сохранить доступ</button></>}
    {status&&<p role='status'>{status}</p>}
  </section>
}

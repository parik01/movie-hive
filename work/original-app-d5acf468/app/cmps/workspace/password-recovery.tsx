import {useEffect,useState,type FormEvent} from 'react'
import { accountClient } from '@/store/account'
import { recoveryProof } from '@/utils/password-recovery'

type RecoveryResult = {userId:string}|{userId:null}
// One exchange per document, including React StrictMode's second effect.
let pending:Promise<RecoveryResult>|undefined
function exchange():Promise<RecoveryResult>{
  if(pending)return pending
  const proof=recoveryProof(location)
  // Remove credentials from the visible URL before rendering anything else.
  history.replaceState(null,'','/reset-password')
  pending=(async()=>{
    if(!proof||!accountClient)return {userId:null}
    try{
      const result=proof.kind==='code'
        ?await accountClient.auth.exchangeCodeForSession(proof.code)
        :await accountClient.auth.setSession({access_token:proof.access_token,refresh_token:proof.refresh_token})
      if(result.error||!result.data.session)return {userId:null}
      const verified=await accountClient.auth.getUser()
      return {userId:!verified.error&&verified.data.user?.id===result.data.session.user.id?result.data.session.user.id:null}
    }catch{return {userId:null}}
  })()
  return pending
}
export default function PasswordRecovery(){
  const [state,setState]=useState<'loading'|'ready'|'invalid'|'done'>('loading')
  const [userId,setUserId]=useState<string|null>(null)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  useEffect(()=>{
    let active=true
    void exchange().then(result=>{if(active){setUserId(result.userId);setState(result.userId?'ready':'invalid')}})
    return ()=>{active=false}
  },[])
  async function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault()
    if(!accountClient||!userId||busy||state!=='ready')return
    const form=new FormData(event.currentTarget)
    const password=String(form.get('password')??'')
    if(password.length<8){setError('Пароль должен содержать не менее 8 символов.');return}
    if(password!==form.get('confirm')){setError('Пароли не совпадают.');return}
    setBusy(true);setError('')
    try{
      const verified=await accountClient.auth.getUser()
      if(verified.error||verified.data.user?.id!==userId){setState('invalid');return}
      const {error}=await accountClient.auth.updateUser({password})
      if(error){setError('Не удалось изменить пароль. Проверьте требования к паролю или запросите новую ссылку.');return}
      setState('done')
      try{await accountClient.auth.signOut({scope:'local'})}catch{}
    }catch{setError('Не удалось подключиться. Попробуйте ещё раз.')}
    finally{setBusy(false)}
  }
  return <main className='workspace-page workspace-profile-auth' data-page='profile'>
    <header className='workspace-header'><a href='/catalog' className='workspace-brand'>Что смотреть <strong>будем?</strong></a></header>
    <section className='account-profile workspace-profile-auth-card'>
      <h1>Восстановление пароля</h1>
      {state==='loading'&&<p role='status'>Проверяем ссылку…</p>}
      {state==='invalid'&&<><p role='alert'>Ссылка недействительна или устарела. Запросите новую ссылку и откройте её в том же браузере.</p><a href='/profile'>Вернуться ко входу</a></>}
      {state==='ready'&&<form className='account-profile-form' onSubmit={submit}>
        <label>Новый пароль<input name='password' type='password' autoComplete='new-password' minLength={8} required/></label>
        <label>Повторите пароль<input name='confirm' type='password' autoComplete='new-password' minLength={8} required/></label>
        <button className='friends-button' disabled={busy}>Сохранить новый пароль</button>
        {error&&<p role='alert'>{error}</p>}
      </form>}
      {state==='done'&&<><p role='status'>Пароль изменён. Теперь можно войти с новым паролем.</p><a href='/profile'>Перейти в профиль</a></>}
    </section>
  </main>
}

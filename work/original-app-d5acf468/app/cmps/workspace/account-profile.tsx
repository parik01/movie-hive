import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { Settings, X, ArrowLeft, ChevronRight, UserRound, Shield, Share2, HardDrive, LogOut } from 'lucide-react'
import * as Dialog from '@radix-ui/react-dialog'
import { accountClient } from '@/store/account'
import { hasGuestLibrary, importGuestLibrary, useLibrarySync } from '@/store/library-sync'
import { useWorkspace } from '@/store/workspace'

type Profile = { username: string; display_name: string; avatar_path: string | null }
const imageTypes = ['image/jpeg', 'image/png', 'image/webp']

export function AccountSignIn() {
  const ownerSetupCode = useWorkspace(state => state.ownerSetupCode)
  const clearOwnerSetup = useWorkspace(state => state.clearOwnerSetup)
  const [mode, setMode] = useState<'signin' | 'signup' | 'recover'>('signin')
  const recovering = mode === 'recover' && !ownerSetupCode
  const [notice,setNotice]=useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const registering = Boolean(ownerSetupCode) || mode === 'signup'
  function selectMode(next: 'signin' | 'signup' | 'recover') {
    if (ownerSetupCode) clearOwnerSetup()
    setMode(next)
    setError('');setNotice('')
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!accountClient || busy) return
    const data = new FormData(event.currentTarget)
    const email = String(data.get('email')).trim().toLowerCase()
    if(recovering){
      setBusy(true);setError('');setNotice('')
      try {
        const {error}=await accountClient.auth.resetPasswordForEmail(email,{redirectTo:window.location.origin+'/reset-password'})
        if(error) setError('Не удалось отправить письмо. Попробуйте позже.')
        else setNotice('Если аккаунт существует, на почту отправлена ссылка. Откройте её в том же браузере.')
      } catch {setError('Не удалось подключиться. Попробуйте ещё раз.')}
      finally{setBusy(false)}
      return
    }
    const password = String(data.get('password'))
    const invite = String(data.get('invite') ?? '').trim().toLowerCase()
    const displayName = String(data.get('displayName') ?? '').trim()
    if (registering && (!displayName || [...displayName].length > 60)) {
      setError('Введите имя длиной до 60 символов.')
      return
    }
    if (registering && !ownerSetupCode && !/^[a-f0-9]{32}$/.test(invite)) {
      setError('Проверьте код приглашения.')
      return
    }
    setBusy(true)
    setError('')
    try {
      const { data: auth, error } = registering
        ? await accountClient.auth.signUp({ email, password, options: {
          data: {
            movie_hive_display_name: displayName,
            ...(ownerSetupCode ? { movie_hive_owner_setup: ownerSetupCode } : { movie_hive_invite: invite }),
          },
        } })
        : await accountClient.auth.signInWithPassword({ email, password })
      if (error) {
        if (error.code === 'signup_disabled') setError('Регистрация по приглашениям ещё не открыта.')
        else if (error.code === 'weak_password') setError('Выберите более надёжный пароль.')
        else if (ownerSetupCode) setError('Проверьте почту, срок действия ссылки и имя аккаунта.')
        else if (registering) setError('Проверьте код приглашения или попробуйте другое имя.')
        else setError(error.code === 'invalid_credentials' ? 'Проверьте почту и пароль.' : 'Не удалось войти. Попробуйте ещё раз.')
      } else {
        if (ownerSetupCode) clearOwnerSetup()
        if (registering && !auth.session) {
          setError('Аккаунт создан. Войдите с почтой и паролем.')
          setMode('signin')
        }
      }
    } catch {
      setError('Не удалось подключиться. Попробуйте ещё раз.')
    } finally {
      setBusy(false)
    }
  }
  return <section className='account-profile workspace-profile-auth-card' aria-labelledby='workspace-profile-auth-title'>
    <h1 id='workspace-profile-auth-title'>{ownerSetupCode ? 'Аккаунт владельца' : registering ? 'Создать аккаунт' : recovering ? 'Восстановление пароля' : 'Вход в профиль'}</h1>
    {accountClient ? <form key={registering ? 'signup' : recovering ? 'recover' : 'signin'} className='account-profile-form' onSubmit={submit}>
      {registering && <label>Имя<input name='displayName' autoComplete='nickname' maxLength={60} required /></label>}
      <label>Почта<input name='email' type='email' autoComplete='username' required /></label>
      {!recovering && <label>Пароль<input name='password' type='password' autoComplete={registering ? 'new-password' : 'current-password'} minLength={registering ? 8 : undefined} required /></label>}
      {registering && !ownerSetupCode && <label>Код приглашения<input name='invite' autoCapitalize='none' autoComplete='off' spellCheck={false} required /></label>}
      <button className='friends-button' disabled={busy}>{registering ? 'Зарегистрироваться' : recovering ? 'Отправить ссылку' : 'Войти в Movie Hive'}</button>
      {error && <p role='alert'>{error}</p>}
      {notice && <p role='status'>{notice}</p>}
    </form> : <p>Вход сейчас недоступен.</p>}
    {accountClient && !registering && !recovering && <button type='button' className='workspace-profile-auth-switch' disabled={busy} onClick={() => selectMode('recover')}>Забыли пароль?</button>}
    {accountClient && <button type='button' className='workspace-profile-auth-switch' disabled={busy}
      onClick={() => selectMode(registering || recovering ? 'signin' : 'signup')}>
      {registering || recovering ? 'Вернуться ко входу' : 'Создать аккаунт'}
    </button>}
  </section>
}

export function AccountProfile({ userId, actions, transfer }: { userId: string; actions?: ReactNode; transfer?: ReactNode }) {
  const syncStatus = useLibrarySync(state => state.status)
  const [canImport] = useState(hasGuestLibrary)
  const [imported, setImported] = useState(false)
  const [profile, setProfile] = useState<Profile | null>()
  const [avatar, setAvatar] = useState('')
  const [screen, setScreen] = useState<'menu'|'edit'|'privacy'|'showcase'|'transfer'|'invites'>('menu')
  const [settingsOpen,setSettingsOpen]=useState(false)
  const [canInvite,setCanInvite]=useState(false)
  useEffect(()=>{
    if(!settingsOpen||!accountClient)return
    const controller=new AbortController()
    void accountClient.rpc('movie_hive_can_issue_invites').abortSignal(controller.signal).then(({data})=>{if(!controller.signal.aborted)setCanInvite(data===true)})
    return()=>controller.abort()
  },[settingsOpen,userId])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)

  useEffect(() => {
    if (!accountClient) return
    const controller = new AbortController()
    const client = accountClient
    setError('')
    void (async () => {
      const result = await client.from('profiles').select('username,display_name,avatar_path').eq('id', userId)
        .abortSignal(controller.signal).maybeSingle<Profile>()
      if (controller.signal.aborted) return
      if (result.error) { setError('Не удалось загрузить профиль.'); return }
      setProfile(result.data)
      if (result.data?.avatar_path) {
        const signed = await client.storage.from('avatars').createSignedUrl(result.data.avatar_path, 3600)
        if (!controller.signal.aborted) setAvatar(signed.data?.signedUrl ?? '')
      }
    })().catch(() => { if (!controller.signal.aborted) setError('Не удалось загрузить профиль.') })
    return () => controller.abort()
  }, [userId, retry])

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!accountClient || busy) return
    const fields = new FormData(event.currentTarget)
    const displayName = String(fields.get('displayName')).trim()
    const file = fields.get('avatar')
    const image = file instanceof File && file.size ? file : undefined
    if (!displayName || [...displayName].length > 60) {
      setError('Введите имя длиной до 60 символов.')
      return
    }
    if (image && (!imageTypes.includes(image.type) || image.size > 2_097_152)) {
      setError('Выберите JPG, PNG или WebP размером до 2 МБ.')
      return
    }
    setBusy(true)
    setError('')
    const client = accountClient
    const storage = client.storage.from('avatars')
    const previousPath = profile?.avatar_path ?? null
    let newPath: string | undefined
    try {
      if (image) {
        const path = `${userId}/${crypto.randomUUID()}`
        const { error } = await storage.upload(path, image, { contentType: image.type })
        if (error) throw error
        newPath = path
      }
      const username = profile?.username ?? userId.replaceAll('-', '').slice(0, 24)
      const updated: Profile = { username, display_name: displayName, avatar_path: newPath ?? previousPath }
      const { error: saveError } = await client.from('profiles').upsert({ id: userId, ...updated })
      if (saveError) {
        if (newPath) void storage.remove([newPath]).catch(() => {})
        setError(saveError.code === '23505' ? 'Это имя уже занято.' : 'Не удалось сохранить профиль.')
        return
      }
      setProfile(updated)
      setScreen('menu')
      if (newPath) {
        const signed = await storage.createSignedUrl(newPath, 3600)
        setAvatar(signed.data?.signedUrl ?? '')
        if (previousPath) void storage.remove([previousPath]).catch(() => {})
      }
    } catch {
      setError('Не удалось сохранить профиль. Попробуйте ещё раз.')
    } finally {
      setBusy(false)
    }
  }

  async function signOut() {
    if (!accountClient || busy) return
    setBusy(true)
    setError('')
    try {
      const { error } = await accountClient.auth.signOut({ scope: 'local' })
      if (error) setError('Не удалось выйти. Попробуйте ещё раз.')
    } catch {
      setError('Не удалось выйти. Попробуйте ещё раз.')
    } finally {
      setBusy(false)
    }
  }

  return <div className='account-profile'>
    <div className='account-profile-identity'>
      <div className='workspace-profile-avatar' aria-hidden='true'>
        {avatar ? <img src={avatar} alt='' onError={() => setAvatar('')} /> : profile?.display_name[0]?.toUpperCase() ?? 'Я'}
      </div>
      {profile && <strong>{profile.display_name}</strong>}
      <Dialog.Root open={settingsOpen} onOpenChange={open=>{setSettingsOpen(open);if(!open){setScreen('menu');setError('')}}}>
        <Dialog.Trigger type='button' className='account-profile-settings-trigger' aria-label='Настройки профиля' title='Настройки профиля'><Settings size={18} aria-hidden='true' /></Dialog.Trigger>
        <Dialog.Portal>
          <Dialog.Overlay className='workspace-settings-overlay profile-settings-overlay'/>
          <Dialog.Content className='account-profile account-profile-modal' aria-describedby={undefined}>
            <header className='account-profile-modal-heading'>
              {screen !== 'menu' && <button type='button' className='account-profile-modal-close' aria-label='Назад к настройкам' disabled={busy} onClick={()=>{setScreen('menu');setError('')}}><ArrowLeft size={20}/></button>}
              <Dialog.Title>{({menu:'Настройки профиля',edit:'Редактирование профиля',privacy:'Приватность',showcase:'Публичная витрина',transfer:'Перенос библиотеки',invites:'Приглашения'})[screen]}</Dialog.Title>
              <Dialog.Close type='button' className='account-profile-modal-close' aria-label='Закрыть настройки профиля'><X size={20} aria-hidden='true'/></Dialog.Close>
            </header>
            <div className='account-profile-modal-body' key={screen}>
              {screen==='menu' && <>
                <div className='profile-settings-identity'><div className='workspace-profile-avatar' aria-hidden='true'>{avatar?<img src={avatar} alt=''/>:profile?.display_name[0]?.toUpperCase()??'Я'}</div><div><strong>{profile?.display_name??'Мой профиль'}</strong><small>Управление аккаунтом</small></div></div>
                <div className='profile-settings-menu'>
                  {profile !== undefined && <button type='button' disabled={busy} onClick={()=>{setError('');setScreen('edit')}}><UserRound size={19}/><span><strong>{profile?'Редактировать профиль':'Настроить профиль'}</strong><small>Имя и фотография</small></span><ChevronRight size={16}/></button>}
                  <button type='button' onClick={()=>setScreen('privacy')}><Shield size={19}/><span><strong>Приватность</strong><small>Что видят ваши друзья</small></span><ChevronRight size={16}/></button>
                  {actions&&<button type='button' onClick={()=>setScreen('showcase')}><Share2 size={19}/><span><strong>Публичная витрина</strong><small>Профиль по ссылке</small></span><ChevronRight size={16}/></button>}
                  {transfer&&<button type='button' onClick={()=>setScreen('transfer')}><HardDrive size={19}/><span><strong>Перенос библиотеки</strong><small>Импорт и экспорт данных</small></span><ChevronRight size={16}/></button>}
                  {canInvite&&<button type='button' onClick={()=>setScreen('invites')}><Share2 size={19}/><span><strong>Приглашения</strong><small>Создание кода доступа</small></span><ChevronRight size={16}/></button>}
                  <button type='button' className='profile-settings-signout' disabled={busy} onClick={()=>void signOut()}><LogOut size={19}/><span><strong>Выйти из аккаунта</strong></span></button>
                </div>
                {error&&profile===undefined&&<button type='button' className='friends-button' onClick={()=>setRetry(value=>value+1)}>Повторить</button>}
                {syncStatus==='loading'&&<p role='status'>Загружаем библиотеку аккаунта…</p>}
                {syncStatus==='error'&&<p role='status'>Библиотека доступна на этом устройстве. Синхронизация временно недоступна.</p>}
                {canImport&&!imported&&syncStatus==='ready'&&<button type='button' className='friends-button' onClick={()=>{try{if(!importGuestLibrary(userId))throw new Error('Local library import failed');setImported(true)}catch{setError('Не удалось добавить данные этого браузера.')}}}>Добавить данные этого браузера</button>}
                {imported&&<p role='status'>Данные браузера добавлены в библиотеку.</p>}
              </>}
              {screen==='edit'&&<form className='account-profile-form profile-settings-form' onSubmit={save}>
                <div className='profile-settings-identity'><div className='workspace-profile-avatar' aria-hidden='true'>{avatar?<img src={avatar} alt=''/>:profile?.display_name[0]?.toUpperCase()??'Я'}</div><span>Фотография профиля</span></div>
                <label>Имя<input name='displayName' required maxLength={60} defaultValue={profile?.display_name}/></label>
                <label>Новое фото<input name='avatar' type='file' accept={imageTypes.join(',')}/><small>JPG, PNG или WebP · до 2 МБ</small></label>
                <button className='friends-button profile-settings-save' disabled={busy}>{busy?'Сохраняем…':'Сохранить профиль'}</button>
              </form>}
              {screen==='privacy'&&<FriendProfilePrivacy userId={userId}/>}
              {screen==='showcase'&&actions}
              {screen==='transfer'&&transfer}
              {screen==='invites'&&canInvite&&<OwnerInvites/>}
              {error&&<p role='alert'>{error}</p>}
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  </div>
}

const friendVisibilityFields = [
  ['show_favorites', 'Любимое'],
  ['show_watchlist', 'Хочу посмотреть'],
  ['show_stats', 'Статистика'],
] as const
type FriendVisibility = Record<typeof friendVisibilityFields[number][0], boolean>
const privateFriendProfile: FriendVisibility = { show_favorites: false, show_watchlist: false, show_stats: false }

function FriendProfilePrivacy({ userId }: { userId: string }) {
  const [preferences, setPreferences] = useState<FriendVisibility>()
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState('')

  useEffect(() => {
    if (!accountClient) return
    const request = new AbortController()
    const client = accountClient
    setStatus('')
    setPreferences(undefined)
    void (async () => {
      const { data, error } = await client.from('friend_profile_visibility')
        .select('show_favorites,show_watchlist,show_stats').eq('account_id', userId)
        .abortSignal(request.signal).maybeSingle<FriendVisibility>()
      if (request.signal.aborted) return
      if (error) setStatus('Не удалось загрузить настройки приватности.')
      else setPreferences(data ?? privateFriendProfile)
    })().catch(() => {
      if (!request.signal.aborted) setStatus('Не удалось загрузить настройки приватности.')
    })
    return () => request.abort()
  }, [userId])

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!accountClient || !preferences || busy) return
    setBusy(true)
    setStatus('')
    try {
      const { error } = await accountClient.from('friend_profile_visibility').upsert({ account_id: userId, ...preferences })
      if (error) throw error
      setStatus('Настройки приватности сохранены.')
    } catch {
      setStatus('Не удалось сохранить настройки приватности.')
    } finally {
      setBusy(false)
    }
  }

  return <section className='profile-settings-form'>
    <p>Друзья видят ваше имя и фото профиля. Выберите, какие разделы им открыть.</p>
    {preferences && <form className='account-friend-privacy' onSubmit={save}>
      {friendVisibilityFields.map(([field, label]) => <label key={field}>
        <input type='checkbox' checked={preferences[field]} disabled={busy} onChange={event => {
          setPreferences({ ...preferences, [field]: event.target.checked })
          setStatus('')
        }} />
        {label}
      </label>)}
      <button className='friends-button' disabled={busy}>Сохранить приватность</button>
    </form>}
    {!preferences && !status && <p role='status'>Загружаем настройки…</p>}
    {status && <p role='status'>{status}</p>}
  </section>
}

function OwnerInvites() {
  const [allowed, setAllowed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [invite, setInvite] = useState<{ code: string; expires_at: string }>()
  const [error, setError] = useState('')

  useEffect(() => {
    if (!accountClient) return
    const controller = new AbortController()
    const client = accountClient
    void (async () => {
      const { data } = await client.rpc('movie_hive_can_issue_invites').abortSignal(controller.signal)
      if (!controller.signal.aborted) setAllowed(data === true)
    })().catch(() => {})
    return () => controller.abort()
  }, [])

  useEffect(() => {
    if (!invite) return
    const timer = window.setTimeout(() => setInvite(undefined), Math.max(0, Date.parse(invite.expires_at) - Date.now()))
    return () => window.clearTimeout(timer)
  }, [invite])

  async function generate() {
    if (!accountClient || busy) return
    setBusy(true)
    setError('')
    try {
      const { data, error } = await accountClient.rpc('movie_hive_generate_invite')
      if (error || typeof data?.code !== 'string' || !Number.isFinite(Date.parse(data?.expires_at))) {
        setError('Не удалось сгенерировать код.')
        return
      }
      setInvite(data)
    } catch {
      setError('Не удалось сгенерировать код.')
    } finally {
      setBusy(false)
    }
  }

  if (!allowed) return null

  return <section className='account-profile-form' aria-labelledby='account-invites-title'>
    <h2 id='account-invites-title'>Приглашения</h2>
    <button type='button' className='friends-button' disabled={busy} onClick={() => void generate()}>Сгенерировать код</button>
    <small>Код действует 10 минут. Новый код отменяет предыдущий.</small>
    {invite && <label>Код приглашения
      <input value={invite.code} readOnly onFocus={event => event.currentTarget.select()} />
    </label>}
    {error && <p role='alert'>{error}</p>}
  </section>
}

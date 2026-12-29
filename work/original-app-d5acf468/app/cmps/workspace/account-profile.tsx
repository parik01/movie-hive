import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { Bookmark, Settings, Ticket, Users, X, ArrowLeft, ChevronRight, UserRound, Shield, Share2, HardDrive, LogOut, Trash2, Copy } from 'lucide-react'
import * as Dialog from '@radix-ui/react-dialog'
import { accountClient } from '@/store/account'
import { hasGuestLibrary, importGuestLibrary, useLibrarySync } from '@/store/library-sync'
import { useWorkspace } from '@/store/workspace'
import { posterUrl } from '@/utils/film-presentation'
import { Film } from '@/vf/utils/films'
import { loadCatalogPage } from '../views/film/view/local-catalog'
import './sign-in.css'

type Profile = { username: string; display_name: string; avatar_path: string | null }
const imageTypes = ['image/jpeg', 'image/png', 'image/webp']

const accountReasons = [
  { Icon: Bookmark, title: 'Списки всегда с вами. ', text: 'Планы, оценки и рецензии открываются на любом устройстве.' },
  { Icon: Ticket, title: 'Киноальбом. ', text: 'Просмотры превращаются в сорок коллекционных билетов.' },
  { Icon: Users, title: 'Друзья. ', text: 'Видно, что они посмотрели, и можно позвать на вечер.' },
]
const friendReasons = [
  { Icon: Users, title: 'Общая лента. ', text: 'Просмотры, оценки и рецензии тех, кого вы добавили сами.' },
  { Icon: Bookmark, title: 'Приглашения. ', text: 'Выберите фильм и позовите друга посмотреть вместе.' },
  { Icon: Shield, title: 'Без посторонних. ', text: 'Добавить вас может только тот, кому вы дали код дружбы.' },
]

/** A dim wall of catalog posters; the page works the same without it. */
function SignInPosters() {
  const [posters, setPosters] = useState<string[]>([])
  useEffect(() => {
    const request = new AbortController()
    loadCatalogPage({ query: '', kind: 'movie', genre: '', actor: '', director: '', pageNumber: 1, sort: 'popular' }, AbortSignal.any([request.signal, AbortSignal.timeout(8000)]))
      .then(page => { if (!request.signal.aborted) setPosters(page.items.map(item => posterUrl(new Film(item))).filter(Boolean).slice(0, 48)) }).catch(() => {})
    return () => request.abort()
  }, [])
  return <div className='sign-in-posters' aria-hidden='true'>{posters.map(source => <img key={source} src={source} alt='' decoding='async' onError={event => { event.currentTarget.hidden = true }} />)}</div>
}

export function AccountSignIn() {
  const page = useWorkspace(state => state.page)
  const ownerSetupCode = useWorkspace(state => state.ownerSetupCode)
  const clearOwnerSetup = useWorkspace(state => state.clearOwnerSetup)
  const inviteCode = useWorkspace(state => state.inviteCode)
  const [mode, setMode] = useState<'signin' | 'signup' | 'recover'>(inviteCode ? 'signup' : 'signin')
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
  const forFriends = page === 'friends' && !registering && !recovering
  return <div className='sign-in-page'>
    <SignInPosters />
    <section className='sign-in-reasons' aria-label='Зачем нужен аккаунт'>
      <h2>{page === 'friends' ? 'Кино интереснее обсуждать вместе' : 'Ваше кино в одном месте'}</h2>
      <ul>{(page === 'friends' ? friendReasons : accountReasons).map(({ Icon, title, text }) => <li key={title}><Icon size={20} aria-hidden='true' /><span><strong>{title}</strong>{text}</span></li>)}</ul>
      <p>Каталог, Улей и игры за одним экраном работают и без аккаунта.</p>
    </section>
    <section className='account-profile workspace-profile-auth-card' aria-labelledby='workspace-profile-auth-title'>
    <h1 id='workspace-profile-auth-title'>{ownerSetupCode ? 'Аккаунт владельца' : registering ? 'Создать аккаунт' : recovering ? 'Восстановление пароля' : forFriends ? 'Войдите к друзьям' : 'Вход в профиль'}</h1>
    {accountClient ? <form key={registering ? 'signup' : recovering ? 'recover' : 'signin'} className='account-profile-form' onSubmit={submit}>
      {registering && <label>Имя<input name='displayName' autoComplete='nickname' maxLength={60} required /></label>}
      <label>Почта<input name='email' type='email' autoComplete='username' required /></label>
      {!recovering && <label>Пароль<input name='password' type='password' autoComplete={registering ? 'new-password' : 'current-password'} minLength={registering ? 8 : undefined} required /></label>}
      {registering && !ownerSetupCode && <label>Код приглашения<input name='invite' defaultValue={inviteCode} autoCapitalize='none' autoComplete='off' spellCheck={false} required /><small>{inviteCode ? 'Подставлен из вашей ссылки.' : 'Код или ссылку присылает владелец сайта.'}</small></label>}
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
  </div>
}

export function AccountProfile({ userId, actions, transfer }: { userId: string; actions?: ReactNode; transfer?: ReactNode }) {
  const syncStatus = useLibrarySync(state => state.status)
  const [canImport] = useState(hasGuestLibrary)
  const [imported, setImported] = useState(false)
  const [profile, setProfile] = useState<Profile | null>()
  const [avatar, setAvatar] = useState('')
  const [screen, setScreen] = useState<'menu'|'edit'|'privacy'|'showcase'|'transfer'|'invites'|'delete'>('menu')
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
              <Dialog.Title>{({menu:'Настройки профиля',edit:'Редактирование профиля',privacy:'Приватность',showcase:'Публичная витрина',transfer:'Перенос библиотеки',invites:'Приглашения',delete:'Удаление аккаунта'})[screen]}</Dialog.Title>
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
                  {canInvite&&<button type='button' onClick={()=>setScreen('invites')}><Share2 size={19}/><span><strong>Приглашения</strong><small>Ссылки для новых людей</small></span><ChevronRight size={16}/></button>}
                  <button type='button' className='profile-settings-signout' disabled={busy} onClick={()=>void signOut()}><LogOut size={19}/><span><strong>Выйти из аккаунта</strong></span></button>
                  {!canInvite&&<button type='button' className='profile-settings-delete' disabled={busy} onClick={()=>setScreen('delete')}><Trash2 size={19}/><span><strong>Удалить аккаунт</strong><small>Вместе со всеми данными</small></span><ChevronRight size={16}/></button>}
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
              {screen==='delete'&&<DeleteAccount userId={userId} avatarPath={profile?.avatar_path??null}/>}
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

function DeleteAccount({ userId, avatarPath }: { userId: string; avatarPath: string | null }) {
  const [word, setWord] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function remove(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!accountClient || busy || word.trim().toLowerCase() !== 'удалить') return
    setBusy(true)
    setError('')
    try {
      const { error } = await accountClient.rpc('delete_movie_hive_account')
      if (error) {
        setError(error.code === 'PGRST202' ? 'Удаление появится после обновления базы.' : 'Не удалось удалить аккаунт. Попробуйте ещё раз.')
        return
      }
      // The account is gone, so its access token may already be rejected here.
      if (avatarPath) await accountClient.storage.from('avatars').remove([avatarPath]).catch(() => {})
      for (const key of Object.keys(localStorage)) if (key.includes(userId)) localStorage.removeItem(key)
      await accountClient.auth.signOut({ scope: 'local' })
    } catch { setError('Не удалось подключиться. Попробуйте ещё раз.') }
    finally { setBusy(false) }
  }
  return <form className='account-profile-form profile-settings-form' onSubmit={remove}>
    <p>Удалятся профиль, библиотека, оценки, рецензии, коллекции, достижения и список друзей. Вернуть их будет нельзя. Копию библиотеки можно заранее сохранить в разделе «Перенос библиотеки».</p>
    <label>Чтобы подтвердить, введите слово «удалить»<input value={word} autoComplete='off' autoCapitalize='none' onChange={event => setWord(event.target.value)} /></label>
    <button className='friends-button profile-delete-confirm' disabled={busy || word.trim().toLowerCase() !== 'удалить'}>{busy ? 'Удаляем…' : 'Удалить аккаунт навсегда'}</button>
    {error && <p role='alert'>{error}</p>}
  </form>
}

type PendingInvite = { id: string; created_at: string; expires_at: string }

function OwnerInvites() {
  const [busy, setBusy] = useState(false)
  const [link, setLink] = useState('')
  const [pending, setPending] = useState<PendingInvite[]>([])
  const [status, setStatus] = useState('')
  const day = (value: string) => new Date(value).toLocaleDateString('ru', { day: 'numeric', month: 'long' })

  async function refresh() {
    const { data } = await accountClient!.rpc('movie_hive_list_invites')
    setPending(Array.isArray(data) ? data as PendingInvite[] : [])
  }
  useEffect(() => { void refresh().catch(() => {}) }, [])

  async function run(action: () => Promise<void>) {
    if (busy) return
    setBusy(true)
    setStatus('')
    try { await action() } catch { setStatus('Не получилось. Попробуйте ещё раз.') } finally { setBusy(false) }
  }
  const create = () => run(async () => {
    let { data, error } = await accountClient!.rpc('movie_hive_create_invite')
    const older = error?.code === 'PGRST202'
    // Until the database is updated only the previous ten-minute codes exist.
    if (older) ({ data, error } = await accountClient!.rpc('movie_hive_generate_invite'))
    if (error || typeof data?.code !== 'string') {
      setStatus(error?.message?.includes('too many') ? 'Уже есть 20 неиспользованных приглашений. Отзовите лишние.' : 'Не удалось создать приглашение.')
      return
    }
    setLink(`${location.origin}/profile#invite/${data.code}`)
    if (older) setStatus('Ссылка действует 10 минут, новая отменяет предыдущую. Недельные приглашения появятся после обновления базы.')
    else await refresh()
  })
  const revoke = (id: string) => run(async () => {
    const { error } = await accountClient!.rpc('movie_hive_revoke_invite', { invite_id: id })
    if (error) throw error
    setLink('')
    await refresh()
  })

  return <section className='account-profile-form profile-invites'>
    <p>Одна ссылка подходит для одного человека и действует 7 дней. Можно создать несколько сразу.</p>
    <button type='button' className='friends-button profile-settings-save' disabled={busy} onClick={() => void create()}>Создать ссылку</button>
    {link && <label>Новая ссылка<span className='profile-invite-link'><input value={link} readOnly onFocus={event => event.currentTarget.select()} />
      <button type='button' aria-label='Скопировать ссылку' title='Скопировать' onClick={async () => {
        try { await navigator.clipboard.writeText(link); setStatus('Ссылка скопирована.') } catch { setStatus('Выделите ссылку и скопируйте её вручную.') }
      }}><Copy size={17} aria-hidden='true' /></button></span><small>Сохраните её сейчас: повторно показать ссылку нельзя.</small></label>}
    {status && <p role='status'>{status}</p>}
    {pending.length > 0 && <><h3>Ещё не использованы</h3><ul>{pending.map(invite => <li key={invite.id}>
      <span>От {day(invite.created_at)}, действует до {day(invite.expires_at)}</span>
      <button type='button' disabled={busy} onClick={() => void revoke(invite.id)}>Отозвать</button></li>)}</ul></>}
  </section>
}

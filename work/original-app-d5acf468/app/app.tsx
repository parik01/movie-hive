import { isRecoveryLocation } from './utils/password-recovery'
import { CatalogBrand } from './cmps/workspace/catalog-brand'
import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { WorkspaceToast } from './store/toast'
import { ThemeProvider } from './cmps/layout/theme'
import { selectIsSelectMode, useShallowState } from './store'
import { accountConfigured, accountStorageKey, hasStoredAccount, useAccount } from './store/account-state'
import { filmIdFromHash, useWorkspace, workspaceLocation } from './store/workspace'
import { posterUrl } from './utils/film-presentation'
import { sectionTitle, updatePageAddress, withSiteName } from './utils/page-meta'
import './cmps/workspace/workspace.css'

const Workspace = lazy(() => import('./cmps/workspace/workspace').then(module => ({ default: module.Workspace })))
const Navbar = lazy(() => import('./cmps/layout/navbar').then(module => ({ default: module.Navbar })))
const PasswordRecovery = lazy(() => import('./cmps/workspace/password-recovery'))
const AccountSession = lazy(() => import('./cmps/workspace/account-session'))
const PrimaryViews = lazy(() => import('./cmps/views'))
const Intro = lazy(() => import('./cmps/views/intro').then(module => ({ default: module.Intro })))
const Voroforce = lazy(() => import('./voroforce').then(module => ({ default: module.Voroforce })))
const FilmCardDialog = lazy(() => import('./cmps/views/film/view/film-card-dialog').then(module => ({ default: module.FilmCardDialog })))
const FranchisePage = lazy(() => import('./cmps/workspace/franchise-page'))
const PublicShowcase = lazy(() => import('./cmps/workspace/profile-showcase').then(module => ({ default: module.PublicShowcase })))
const ProfileTicketNotice = lazy(() => import('./cmps/workspace/profile-ticket-notice'))

function FilmOpening() {
  const { filmPageId, selectedFilm, filmHasBack, closeFilm } = useWorkspace()
  if (filmPageId === undefined) return <p className='workspace-route-notice' role='status'>Открываем карточку…</p>
  const poster = selectedFilm && posterUrl(selectedFilm)
  return <main className='workspace-page workspace-film-opening' aria-label='Страница фильма'>
    <header className='film-card-site-header'><CatalogBrand/><button type='button' className='film-card-page-back' onClick={closeFilm}>{filmHasBack ? '← Назад' : '← В каталог'}</button></header>
    <div className='workspace-content'>
      <div className='workspace-film-opening-summary'>
        {poster && <img src={poster} width={150} height={225} alt='' />}
        <div>
          {selectedFilm && <h1>{selectedFilm.title}</h1>}
          <p role='status'>Загружаем подробности…</p>
        </div>
      </div>
    </div>
  </main>
}

/** Same frame as the real page, so nothing jumps when it arrives. */
function PageSkeleton() {
  return <main className='workspace-page workspace-shell' aria-busy='true'>
    <header className='workspace-header'><CatalogBrand native /></header>
    <div className='workspace-content'>
      <p className='sr-only' role='status'>Открываем раздел…</p>
      <div className='workspace-shell-title' /><div className='workspace-shell-panel' />
      <div className='workspace-film-grid' aria-hidden='true'>{Array.from({ length: 14 }, (_, index) => <div key={index} className='workspace-poster-skeleton'><span /><i /></div>)}</div>
    </div>
  </main>
}

function NotFound() {
  useEffect(() => { document.title = withSiteName('Страница не найдена'); updatePageAddress() }, [])
  return <main className='workspace-page workspace-shell'>
    <header className='workspace-header'><CatalogBrand native /></header>
    <div className='workspace-empty workspace-not-found'><h1>Такой страницы нет</h1><p>Возможно, ссылка устарела или в адресе опечатка.</p><a className='workspace-primary' href='/catalog'>Открыть каталог</a></div>
  </main>
}
const knownPath = /^\/(?:|hive|catalog|together|friends|profile|index\.html|film\/-?\d+)\/?$/

function MovieHive() {
  const page = useWorkspace(state => state.page)
  const filmPageId = useWorkspace(state => state.filmPageId)
  const selectedFilm = useWorkspace(state => state.selectedFilm)
  const showHive = page === 'hive'
  const { engine, mediaReady, hiveFilmOpen } = useShallowState(state => ({
    engine: state.voroforce, mediaReady: state.voroforceMediaPreloaded, hiveFilmOpen: selectIsSelectMode(state),
  }))
  const [graphicsLost, setGraphicsLost] = useState(false)
  const onGraphicsFailure = useCallback(() => setGraphicsLost(true), [])
  const ready = useAccount(state => state.ready)
  const [storedAccount, setStoredAccount] = useState(hasStoredAccount)
  const workspaceVisited = useRef(false)
  const accountVisited = useRef(false)
  if (filmPageId === undefined) workspaceVisited.current = true
  if (accountConfigured && (page === 'profile' || page === 'friends' || storedAccount)) accountVisited.current = true

  useEffect(() => {
    if (!accountConfigured) return
    const onStorage = (event: StorageEvent) => {
      if (event.key === accountStorageKey && event.newValue !== null) setStoredAccount(true)
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  useEffect(() => {
    const updateLocation = () => {
      const workspace = useWorkspace.getState()
      if (workspace.openOwnerSetup()) return
      const route = workspaceLocation()
      const id = filmIdFromHash(route)
      if (id === undefined) workspace.restorePage(route)
      else workspace.showFilmPage(id)
    }
    window.addEventListener('hashchange', updateLocation)
    window.addEventListener('popstate', updateLocation)
    updateLocation()
    return () => {
      window.removeEventListener('hashchange', updateLocation)
      window.removeEventListener('popstate', updateLocation)
    }
  }, [])

  // An open film page sets its own title.
  useEffect(() => {
    if (filmPageId === undefined) document.title = sectionTitle(page)
    updatePageAddress()
  }, [page, filmPageId])

  useEffect(() => {
    if (!engine) return
    const gl = engine.display.renderer.gl
    if (!gl) return
    const canvas = gl.canvas
    const onLost = () => setGraphicsLost(true)
    const onLayerError = () => {
      // A failed high-resolution layer must not stop the base atlas from rendering.
      if (!mediaReady && engine.loader.failedLayers.has('0:0')) { engine.ticker.freeze(); onGraphicsFailure() }
    }
    engine.loader.addEventListener('mediaLayerError', onLayerError)
    if (!mediaReady && engine.loader.failedLayers.size > 0) onLayerError()
    canvas.addEventListener('webglcontextlost', onLost)
    if (gl.isContextLost()) onLost()
    return () => {
      canvas.removeEventListener('webglcontextlost', onLost)
      engine.loader.removeEventListener('mediaLayerError', onLayerError)
    }
  }, [engine, mediaReady, onGraphicsFailure])

  useLayoutEffect(() => {
    document.documentElement.dataset.workspacePage = page
    const field = document.getElementById('voroforce')
    if (field) field.inert = !showHive
  }, [page, showHive])

  useEffect(() => {
    if (!engine || !mediaReady || showHive || graphicsLost) return
    const wasRunning = engine.ticker.running
    engine.ticker.freeze()
    let pendingFrame: number | undefined
    const keepPaused = () => {
      if (pendingFrame !== undefined) cancelAnimationFrame(pendingFrame)
      pendingFrame = requestAnimationFrame(() => {
        pendingFrame = undefined
        if (useWorkspace.getState().page !== 'hive') engine.ticker.freeze()
      })
    }
    document.addEventListener('visibilitychange', keepPaused)
    return () => {
      document.removeEventListener('visibilitychange', keepPaused)
      if (pendingFrame !== undefined) cancelAnimationFrame(pendingFrame)
      engine.ticker.unfreeze(wasRunning && document.visibilityState !== 'hidden')
    }
  }, [engine, mediaReady, showHive, graphicsLost])

  const showFilm = filmPageId !== undefined || !!selectedFilm || showHive && hiveFilmOpen
  return <ThemeProvider>
    <Suspense fallback={null}><ProfileTicketNotice /></Suspense>
    <WorkspaceToast />
    {accountVisited.current && <Suspense fallback={null}><AccountSession /></Suspense>}
    {showHive && graphicsLost && <section className='workspace-hive-recovery' role='alert'>
      <h1>Улей сейчас не открылся</h1>
      <p>Для него нужна поддержка 3D-графики в браузере. Те же фильмы и сериалы есть в каталоге.</p>
      <div><button type='button' className='workspace-primary' onClick={() => useWorkspace.getState().navigate('catalog')}>Открыть каталог</button>
      <button type='button' onClick={() => window.location.reload()}>Попробовать ещё раз</button></div>
    </section>}
    {showHive && !graphicsLost && <Suspense fallback={<p className='workspace-route-notice' role='status'>Открываем Улей…</p>}>
      <Navbar />
      <PrimaryViews />
      <Intro />
      <Voroforce onFailure={onGraphicsFailure} />
    </Suspense>}
    {workspaceVisited.current && <Suspense fallback={filmPageId === undefined && !showHive ? <PageSkeleton /> : null}><Workspace /></Suspense>}
    {showFilm && !(showHive && graphicsLost) && (accountVisited.current && !ready ? <FilmOpening />
      : <Suspense fallback={<FilmOpening />}><FilmCardDialog /></Suspense>)}
  </ThemeProvider>
}

const App = () => {
  if(isRecoveryLocation(location)) return <ThemeProvider><Suspense fallback={<p className='workspace-route-notice' role='status'>Открываем восстановление пароля…</p>}><PasswordRecovery/></Suspense></ThemeProvider>
  const franchise = /^\/franchise\/(-?\d+)\/(series|world|story)\/?$/.exec(location.pathname)
  if (franchise && Number.isSafeInteger(Number(franchise[1]))) return <ThemeProvider><Suspense fallback={<PageSkeleton />}><FranchisePage id={Number(franchise[1])} scope={franchise[2] as 'series'|'world'|'story'} /></Suspense><WorkspaceToast/>{accountConfigured && <Suspense fallback={null}><AccountSession /></Suspense>}</ThemeProvider>
  const showcaseToken = /^\/showcase\/([a-f0-9-]{36})$/iu.exec(location.pathname)?.[1]
  return showcaseToken
    ? <ThemeProvider><Suspense fallback={null}><PublicShowcase token={showcaseToken} /></Suspense></ThemeProvider>
    : knownPath.test(location.pathname) ? <MovieHive /> : <ThemeProvider><NotFound /></ThemeProvider>
}

export default App

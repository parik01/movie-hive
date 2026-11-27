import { useEffect, useState } from 'react'
import { getPersistentSettings, updatePersistentSetting } from '@/utils/settings'
import { recentPlaybackDiagnostics } from '../views/film/view/playback-performance'
type InstallPrompt = Event & { prompt: () => Promise<void>; userChoice: Promise<{outcome:string}> }
let installPrompt: InstallPrompt | undefined
window.addEventListener('beforeinstallprompt', event => { event.preventDefault(); installPrompt = event as InstallPrompt; window.dispatchEvent(new Event('hive-install-ready')) })
window.addEventListener('appinstalled', () => { installPrompt=undefined; window.dispatchEvent(new Event('hive-install-ready')) })
export function DeviceTools() {
  const [installable,setInstallable] = useState(!!installPrompt)
  const [tv,setTv] = useState(getPersistentSettings().tvNavigation === true)
  const [metrics,setMetrics] = useState(recentPlaybackDiagnostics)
  const [status,setStatus] = useState('')
  useEffect(() => {
    const update = () => setInstallable(!!installPrompt)
    window.addEventListener('hive-install-ready',update)
    return () => window.removeEventListener('hive-install-ready',update)
  },[])
  const starts = metrics.flatMap(item=>item.startupMs === null ? [] : [item.startupMs])
  return <section className='workspace-settings-section' aria-label='Устройства и диагностика'>
    <h3>Устройства и диагностика</h3>
    {installable ? <button type='button' className='workspace-settings-fullscreen' onClick={async()=>{
      try { const prompt=installPrompt; if (!prompt) return; await prompt.prompt(); const choice=await prompt.userChoice; setStatus(choice.outcome === 'accepted' ? 'Установка подтверждена' : 'Установка отменена'); installPrompt=undefined; setInstallable(false) } catch { setStatus('Не удалось открыть установку') }
    }}>Установить Movie Hive</button> : <p>Установка: меню браузера → «Установить приложение» или «На экран Домой», если поддерживается.</p>}
    <label className='workspace-settings-option'><span>Управление пультом / стрелками</span><input type='checkbox' checked={tv} onChange={event=>{setTv(event.target.checked);updatePersistentSetting('tvNavigation',event.target.checked);window.dispatchEvent(new Event('hive-tv-navigation'))}}/></label>
    <button type='button' className='workspace-settings-fullscreen' onClick={()=>setMetrics(recentPlaybackDiagnostics())}>Обновить диагностику плеера</button>
    <p>Сеансов: {metrics.length} · Средний запуск: {starts.length ? (starts.reduce((a,b)=>a+b,0)/starts.length/1000).toFixed(1)+' с' : '—'} · Ошибок: {metrics.reduce((sum,item)=>sum+item.errors,0)}</p>
    <p>Буферизации: {metrics.reduce((sum,item)=>sum+item.stalls,0)} · Время ожидания: {(metrics.reduce((sum,item)=>sum+item.stallMs,0)/1000).toFixed(1)} с</p>
    {status && <p role='status'>{status}</p>}
  </section>
}
export function installRemoteNavigation() {
  const update=()=>{document.documentElement.dataset.tvNavigation=getPersistentSettings().tvNavigation ? 'true' : 'false'}
  const keydown=(event:KeyboardEvent)=>{
    if(getPersistentSettings().tvNavigation !== true || event.defaultPrevented || !['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(event.key))return
    const active=document.activeElement
    if(active?.closest('input,textarea,select,[role=listbox],.hive-player-surface,[contenteditable=true]'))return
    const dialog=document.querySelector<HTMLElement>('[role=dialog][data-state=open]:not([aria-hidden=true])')
    const scope=dialog ?? document
    const nodes=[...scope.querySelectorAll<HTMLElement>('button:not(:disabled),a[href],summary,[tabindex="0"]')].filter(node=>{
      const r=node.getBoundingClientRect()
      return r.width>0&&r.height>0&&!node.closest('[inert],[aria-hidden=true]')&&getComputedStyle(node).visibility!=='hidden'
    })
    if(!nodes.length)return
    if(!(active instanceof HTMLElement)||!nodes.includes(active)){nodes[0].focus();event.preventDefault();return}
    const a=active.getBoundingClientRect(), x=a.left+a.width/2,y=a.top+a.height/2
    const horizontal=event.key==='ArrowLeft'||event.key==='ArrowRight',sign=event.key==='ArrowLeft'||event.key==='ArrowUp'?-1:1
    const next=nodes.filter(node=>node!==active).map(node=>{const r=node.getBoundingClientRect(),dx=r.left+r.width/2-x,dy=r.top+r.height/2-y;const primary=(horizontal?dx:dy)*sign,secondary=Math.abs(horizontal?dy:dx);return {node,primary,score:primary+secondary*3}}).filter(row=>row.primary>3).sort((a,b)=>a.score-b.score)[0]
    if(next){event.preventDefault();next.node.focus({preventScroll:true});next.node.scrollIntoView({block:'nearest',inline:'nearest'})}
  }
  update()
  window.addEventListener('hive-tv-navigation',update)
  document.addEventListener('keydown',keydown)
}

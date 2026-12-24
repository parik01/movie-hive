import * as Dialog from '@radix-ui/react-dialog'
import { Settings2, X } from 'lucide-react'
import { useState } from 'react'
import { THEME } from '@/consts'
import { store } from '@/store'
import { getPersistentSettings, reduceMotionEnabled, updatePersistentSetting, type AudioPreference, type HiveGraphics, type PlaybackQuality } from '@/utils/settings'
import { useTheme } from '../layout/theme/theme-provider'
import { DeviceTools } from './device-tools'
import { ThemeCord } from '../views/settings/theme-cord'

export function DisplaySettings({initialTab='player'}:{initialTab?:'player'|'appearance'|'hive'|'diagnostics'}={}) {
  const [tab,setTab]=useState(initialTab)
  const { theme, setTheme } = useTheme()
  const [error, setError] = useState('')
  const [preferences, setPreferences] = useState(getPersistentSettings)
  const [graphics, setGraphics] = useState<HiveGraphics>(preferences.hiveGraphics ?? 'auto')
  const [reduceMotion, setReduceMotion] = useState(reduceMotionEnabled)
  const [originalMotion] = useState(reduceMotion)
  const showCellCenters = store(state => state.voroforceDevSceneEnabled)
  const setShowCellCenters = store(state => state.setVoroforceDevSceneEnabled)
  const light = theme === THEME.light || (
    theme === THEME.system && window.matchMedia('(prefers-color-scheme: light)').matches
  )

  const toggleFullscreen = async () => {
    setError('')
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
    } catch {
      setError('Не удалось переключить полноэкранный режим.')
    }
  }

  return <div className='workspace-settings-tabs-layout'>
    <div className='workspace-settings-tabs' role='group' aria-label='Разделы настроек'>{([{id:'player',label:'Плеер'},{id:'appearance',label:'Оформление'},{id:'hive',label:'Улей'},{id:'diagnostics',label:'Диагностика'}] as const).map(item=><button type='button' key={item.id} aria-pressed={tab===item.id} onClick={()=>setTab(item.id)}>{item.label}</button>)}</div>
    <div className='workspace-settings-grid'>
    <section className='workspace-settings-section workspace-settings-appearance' aria-label='Оформление' hidden={tab!=='appearance'}>
      <ThemeCord light={light} toggle={() => setTheme(light ? THEME.dark : THEME.light)} />
      <label className='workspace-settings-option'>
        <span>Тема</span>
        <select value={theme} onChange={event => setTheme(event.target.value as THEME)}>
          <option value={THEME.system}>Как в системе</option>
          <option value={THEME.light}>Светлая</option>
          <option value={THEME.dark}>Тёмная</option>
        </select>
      </label>
      {document.fullscreenEnabled && <button type='button' className='workspace-settings-fullscreen'
        onClick={toggleFullscreen}>Переключить полноэкранный режим</button>}
      {error && <p role='alert'>{error}</p>}
    </section>
    <section className='workspace-settings-section' aria-label='Плеер' hidden={tab!=='player'}>
      <h3>Плеер</h3>
      <label className='workspace-settings-option'>
        <span>Качество по умолчанию</span>
        <select value={preferences.playbackQuality ?? 'auto'} onChange={event =>
          setPreferences(updatePersistentSetting('playbackQuality', event.target.value as PlaybackQuality))}>
          <option value='auto'>Авто</option>
          <option value='2160'>2160p (4K, если доступно)</option>
          <option value='1440'>1440p (2K, если доступно)</option>
          <option value='1080'>1080p</option>
          <option value='720'>720p</option>
        </select>
      </label>
      <label className='workspace-settings-option'>
        <span>Предпочитаемая озвучка</span>
        <select value={preferences.audioPreference ?? 'dub'} onChange={event =>
          setPreferences(updatePersistentSetting('audioPreference', event.target.value as AudioPreference))}>
          <option value='dub'>Дубляж</option>
          <option value='any'>Любая</option>
          <option value='last'>Запоминать последнюю</option>
        </select>
      </label>
      <label className='workspace-settings-option'>
        <span>Автоматически менять источник при ошибке</span>
        <input type='checkbox' checked={preferences.autoFallback !== false} onChange={event => setPreferences(updatePersistentSetting('autoFallback', event.target.checked))} />
      </label>
      <label className='workspace-settings-option'>
        <span>Скрывать спойлеры непросмотренных серий</span>
        <input type='checkbox' checked={preferences.hideEpisodeSpoilers !== false} onChange={event => setPreferences(updatePersistentSetting('hideEpisodeSpoilers', event.target.checked))} />
      </label>
      <label className='workspace-settings-option'>
        <span>Автопереход к следующей серии</span>
        <input type='checkbox' checked={preferences.autoplayNextEpisode ?? false} onChange={event =>
          setPreferences(updatePersistentSetting('autoplayNextEpisode', event.target.checked))} />
      </label>
    </section>
    <section className='workspace-settings-section' aria-label='Улей' hidden={tab!=='hive'}>
      <h3>Улей</h3>
      <label className='workspace-settings-option'>
        <span>Качество графики</span>
        <select value={graphics} onChange={event => setGraphics(event.target.value as HiveGraphics)}>
          <option value='auto'>Авто</option>
          <option value='light'>Лёгкий</option>
          <option value='standard'>Стандарт</option>
          <option value='max'>Максимум</option>
        </select>
      </label>
      <label className='workspace-settings-option'>
        <span>Снизить анимации</span>
        <input type='checkbox' checked={reduceMotion} onChange={event => setReduceMotion(event.target.checked)} />
      </label>
      {(graphics !== (preferences.hiveGraphics ?? 'auto') || reduceMotion !== originalMotion) &&
        <button type='button' className='workspace-settings-fullscreen' onClick={() => {
          updatePersistentSetting('hiveGraphics', graphics)
          if (reduceMotion !== originalMotion) updatePersistentSetting('reduceMotion', reduceMotion)
          window.location.reload()
        }}>Применить и обновить страницу</button>}
      <button type='button' className='workspace-settings-fullscreen' onClick={() => {
        store.getState().setPlayedIntro(false)
        if (window.location.pathname === '/hive' && !window.location.hash) window.location.reload()
        else window.location.assign('/hive')
      }}>Повторить заставку</button>
      <details>
        <summary>Отладка</summary>
        <label className='workspace-settings-option'>
          <span>Центры ячеек</span>
          <input type='checkbox' checked={showCellCenters} onChange={event => setShowCellCenters(event.target.checked)} />
        </label>
      </details>
    </section>
    <div className='workspace-settings-device-tab' hidden={tab!=='diagnostics'}><DeviceTools /></div>
    </div>
  </div>
}

export function WorkspaceSettings() {
  return <Dialog.Root>
    <Dialog.Trigger type='button' className='workspace-settings-trigger' aria-label='Настройки' title='Настройки'>
      <Settings2 size={19} aria-hidden='true' />
    </Dialog.Trigger>
    <Dialog.Portal>
      <Dialog.Overlay className='workspace-settings-overlay' />
      <Dialog.Content className='workspace-settings-panel workspace-display-settings hive-settings-panel' aria-describedby={undefined}>
        <Dialog.Title>Настройки</Dialog.Title>
        <Dialog.Close type='button' className='workspace-settings-close' aria-label='Закрыть настройки'>
          <X size={20} aria-hidden='true' />
        </Dialog.Close>
        <DisplaySettings />
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>
}

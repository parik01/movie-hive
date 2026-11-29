import { useEffect } from 'react'
import { store, selectIsPreviewMode } from './store'
import { useWorkspace } from './store/workspace'
import { initVoroforce } from './vf'

export function Voroforce({ onFailure }: { onFailure: () => void }) {
  const showHive = useWorkspace(state => state.page === 'hive')

  useEffect(() => {
    if (!showHive) return
    let timer: ReturnType<typeof setTimeout> | undefined
    const tryInit = () => {
      if (useWorkspace.getState().page !== 'hive') return
      try {
        initVoroforce()
      } catch (e) {
        console.warn('Hive initialization failed', e)
        onFailure()
      }
    }

    let middleId:number|undefined
    const middleDown=(event:MouseEvent)=>{if(event.button!==1||!(event.target instanceof Element)||!event.target.closest('#voroforce'))return;const state=store.getState();middleId=selectIsPreviewMode(state)?state.film?.tmdbId:undefined;if(middleId!==undefined)event.preventDefault()}
    const middleClick=(event:MouseEvent)=>{if(event.button!==1||!(event.target instanceof Element)||!event.target.closest('#voroforce'))return;const id=middleId;middleId=undefined;if(id===undefined)return;event.preventDefault();event.stopPropagation();window.open('/film/'+id,'_blank','noopener,noreferrer')}
    window.addEventListener('mousedown',middleDown,true);window.addEventListener('auxclick',middleClick,true)
    // attempt initial
    void tryInit()
    const unsub = store.subscribe(
      (s) => s.preset,
      () => {
        clearTimeout(timer)
        timer = setTimeout(tryInit, 700)
      },
    )
    return () => {
      clearTimeout(timer)
      window.removeEventListener('mousedown',middleDown,true);window.removeEventListener('auxclick',middleClick,true)
      unsub()
    }
  }, [showHive, onFailure])

  return null
}

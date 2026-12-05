import type { MouseEvent } from 'react'
import { useWorkspace } from '@/store/workspace'

// Preserve the visible site branding used throughout the workspace.
export function CatalogBrand({onNavigate,native=false,className=''}:{onNavigate?:()=>void;native?:boolean;className?:string}){
  const navigate=(event:MouseEvent<HTMLAnchorElement>)=>{
    if(native||event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return
    event.preventDefault()
    onNavigate?.()
    useWorkspace.getState().navigate('catalog')
  }
  return <a href='/catalog' className={'workspace-brand catalog-brand '+className} aria-label='Что смотреть будем? — Открыть каталог' onClick={navigate}>Что смотреть <strong>будем?</strong></a>
}

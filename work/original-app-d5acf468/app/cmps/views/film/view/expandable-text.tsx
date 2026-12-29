import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'

/** Long descriptions start as a few lines; the button appears only when something is hidden. */
export function ExpandableText({ children }: { children: ReactNode }) {
  const text = useRef<HTMLParagraphElement>(null)
  const [open, setOpen] = useState(false)
  const [cut, setCut] = useState(false)
  useLayoutEffect(() => {
    const element = text.current
    if (!element || open) return
    const measure = () => setCut(element.scrollHeight > element.clientHeight + 4)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [open, children])
  return <>
    <p className='expandable-text' ref={text} data-open={open || undefined}>{children}</p>
    {(cut || open) && <button type='button' className='expandable-text-toggle' aria-expanded={open} onClick={() => setOpen(value => !value)}>{open ? 'Свернуть' : 'Читать дальше'}</button>}
  </>
}

import { useLayoutEffect, useRef, type ComponentPropsWithoutRef } from 'react'

/** The filled marker always stays on the open section; hovering only tints an item. */
export function SlidingSelection({ children, className, ...props }: ComponentPropsWithoutRef<'div'>) {
  const group = useRef<HTMLDivElement>(null)
  const marker = useRef<HTMLSpanElement>(null)

  useLayoutEffect(() => {
    const root = group.current
    const indicator = marker.current
    if (!root || !indicator) return

    const target = root.querySelector<HTMLElement>(':scope > [aria-pressed="true"], :scope > [aria-current="page"]')
    const highlighted = root.querySelector(':scope > [data-selection-highlighted]')
    if (highlighted !== target) highlighted?.removeAttribute('data-selection-highlighted')
    if (!target) {
      indicator.dataset.visible = 'false'
      return
    }
    target.setAttribute('data-selection-highlighted', '')

    const measure = () => {
      indicator.style.width = `${target.offsetWidth}px`
      indicator.style.height = `${target.offsetHeight}px`
      indicator.style.transform = `translate(${target.offsetLeft}px, ${target.offsetTop}px)`
      indicator.dataset.visible = 'true'
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(root)
    for (const child of root.children) {
      if (child !== indicator) observer.observe(child)
    }
    return () => observer.disconnect()
  })

  return <div {...props} className={`workspace-sliding-selection ${className ?? ''}`} ref={group}>
    <span className='workspace-tab-marker' ref={marker} aria-hidden='true' />
    {children}
  </div>
}

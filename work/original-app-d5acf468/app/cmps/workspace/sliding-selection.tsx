import { useLayoutEffect, useRef, useState, type ComponentPropsWithoutRef } from 'react'

function selectionControl(target: EventTarget | null, group: HTMLDivElement) {
  const control = target instanceof Element ? target.closest<HTMLElement>('a, button:not(:disabled)') : null
  return control?.parentElement === group ? control : null
}

export function SlidingSelection({ children, className, ...props }: ComponentPropsWithoutRef<'div'>) {
  const group = useRef<HTMLDivElement>(null)
  const marker = useRef<HTMLSpanElement>(null)
  const [preview, setPreview] = useState<HTMLElement | null>(null)

  useLayoutEffect(() => {
    const root = group.current
    const indicator = marker.current
    if (!root || !indicator) return

    const target = selectionControl(preview, root)
      ?? root.querySelector<HTMLElement>(':scope > [aria-pressed="true"], :scope > [aria-current="page"]')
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

  return <div {...props} className={`workspace-sliding-selection ${className ?? ''}`} ref={group}
    onPointerOver={event => {
      if (event.pointerType === 'touch') return
      const control = selectionControl(event.target, event.currentTarget)
      if (control) setPreview(control)
    }}
    onPointerLeave={() => setPreview(null)}
    onFocus={event => {
      const control = selectionControl(event.target, event.currentTarget)
      if (control?.matches(':focus-visible')) setPreview(control)
    }}
    onBlur={event => {
      if (!selectionControl(event.relatedTarget, event.currentTarget)) setPreview(null)
    }}>
    <span className='workspace-tab-marker' ref={marker} aria-hidden='true' />
    {children}
  </div>
}

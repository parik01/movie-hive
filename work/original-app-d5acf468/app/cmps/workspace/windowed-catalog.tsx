import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { observePoster } from './use-windowed-poster'

type Item = { id: number }
const GROUP_SIZE = 12

function CatalogGroup({ children, pinned, enabled, revision }: {
  children: ReactNode; pinned: boolean; enabled: boolean; revision: string
}) {
  const ref = useRef<HTMLDivElement>(null)
  const [near, setNear] = useState(true)
  const [focused, setFocused] = useState(false)
  const [size, setSize] = useState<{ height: number; width: number; revision: string }>()
  const validSize = size?.revision === revision ? size : undefined
  const mounted = !enabled || near || focused || pinned || !validSize

  useEffect(() => {
    const node = ref.current
    const root = node?.closest('.workspace-page')
    if (!enabled || !node || !root || typeof IntersectionObserver === 'undefined') {
      setNear(true)
      return
    }
    return observePoster(root, node, setNear)
  }, [enabled])

  useLayoutEffect(() => {
    const node = ref.current
    if (!node || !mounted) return
    const measure = () => {
      const { height, width } = node.getBoundingClientRect()
      if (height > 0 && width > 0) setSize(old =>
        old?.height === height && old.width === width && old.revision === revision
          ? old : { height, width, revision })
    }
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(node)
    return () => observer.disconnect()
  }, [mounted, revision])

  useEffect(() => {
    const node = ref.current
    if (!node || !validSize || mounted || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(() => {
      if (Math.abs(node.getBoundingClientRect().width - validSize.width) > 1) setSize(undefined)
    })
    observer.observe(node)
    return () => observer.disconnect()
  }, [mounted, validSize])

  return <div ref={ref} className='workspace-film-grid'
    style={mounted ? undefined : { minHeight: validSize?.height }}
    onFocusCapture={() => setFocused(true)}
    onBlurCapture={event => {
      if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) setFocused(false)
    }}>
    {mounted && children}
  </div>
}

export function WindowedCatalog<T extends Item>({ items, pinnedId, renderTile }: {
  items: T[]; pinnedId?: number; renderTile: (item: T, index: number) => ReactNode
}) {
  const [showAll, setShowAll] = useState(false)
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Tab') setShowAll(true)
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [])
  const enabled = !showAll && typeof ResizeObserver !== 'undefined' && typeof IntersectionObserver !== 'undefined'
  return <>
    <button className='workspace-catalog-accessible-toggle' type='button' aria-pressed={showAll}
      onClick={() => setShowAll(value => !value)}>
      {showAll ? 'Включить экономию памяти' : 'Показывать все карточки'}
    </button>
    <div className='workspace-windowed-catalog'>
      {Array.from({ length: Math.ceil(items.length / GROUP_SIZE) }, (_, group) => {
        const start = group * GROUP_SIZE
        const batch = items.slice(start, start + GROUP_SIZE)
        return <CatalogGroup key={group} enabled={enabled} pinned={batch.some(item => item.id === pinnedId)}
          revision={batch.map(item => item.id).join(',')}>
          {batch.map((item, index) => renderTile(item, start + index))}
        </CatalogGroup>
      })}
    </div>
  </>
}

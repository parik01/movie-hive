import { create } from 'zustand'

export type ToastTone = 'default' | 'accent' | 'ticket'

type ToastItem = {
  id: number
  message: string
  tone: ToastTone
}

type ToastState = {
  items: ToastItem[]
  show: (message: string, tone?: ToastTone, duration?: number) => void
  dismiss: (id: number) => void
}

const timers = new Map<number, ReturnType<typeof setTimeout>>()
let nextId = 1

export const useToast = create<ToastState>(set => ({
  items: [],
  show: (message, tone = 'default', duration = 2600) => {
    const id = nextId++
    set(state => {
      // Replace previous action toast of the same quick-action category so rapid clicks stay clean,
      // while preserving ticket notices separately in the vertical stack so they never overlap.
      const kept = tone === 'ticket'
        ? state.items
        : state.items.filter(item => item.tone === 'ticket')
      const items = [...kept, { id, message, tone }].slice(-3)
      for (const old of state.items) if (!items.some(item => item.id === old.id)) { clearTimeout(timers.get(old.id)); timers.delete(old.id) }
      return { items }
    })
    const timer = setTimeout(() => {
      timers.delete(id)
      set(state => ({ items: state.items.filter(item => item.id !== id) }))
    }, duration)
    timers.set(id, timer)
  },
  dismiss: id => {
    const timer = timers.get(id)
    if (timer) clearTimeout(timer)
    timers.delete(id)
    set(state => ({ items: state.items.filter(item => item.id !== id) }))
  },
}))

export function showToast(message: string, tone: ToastTone = 'default', duration?: number) {
  useToast.getState().show(message, tone, duration)
}

export function WorkspaceToast() {
  const items = useToast(state => state.items)
  if (!items.length) return null
  return <div className='workspace-toast-stack' aria-live='polite'>
    {items.map(item => <div key={item.id} className='workspace-toast' data-tone={item.tone} role='status'>
      {item.message}
    </div>)}
  </div>
}

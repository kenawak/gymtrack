import { create } from 'zustand'

export type Tab = 'today' | 'plan' | 'progress' | 'profile'

export type Screen =
  | { name: 'exercise'; id: string }
  | { name: 'session'; id: string }
  | { name: 'train' }
  | { name: 'live' }
  | { name: 'history' }
  | { name: 'routine'; id?: string }
  | { name: 'routines' }
  | { name: 'medals' }
  | { name: 'settings' }
  | { name: 'pick'; purpose: 'live' | 'routine' }
  | { name: 'planner'; template?: string }
  | { name: 'plans' }
  | { name: 'plan' }
  | { name: 'coach' }
  | { name: 'library' }

interface Nav {
  tab: Tab
  stack: Screen[]
  setTab: (tab: Tab) => void
  push: (s: Screen) => void
  pop: () => void
  replace: (s: Screen) => void
  reset: () => void
}

// The stack mirrors browser history, so Android's back gesture and Telegram's back button
// both just call history.back().
export const useNav = create<Nav>((set, get) => ({
  tab: 'today',
  stack: [],
  // Clearing the stack updates state right away, so a second call before the popstate
  // arrives can't step back past the app's first history entry.
  setTab: (tab) => {
    const n = get().stack.length
    set({ tab, stack: [] })
    if (n) history.go(-n)
  },
  push: (s) => {
    history.pushState({ depth: get().stack.length + 1 }, '')
    set((n) => ({ stack: [...n.stack, s] }))
  },
  pop: () => history.back(),
  replace: (s) => set((n) => ({ stack: [...n.stack.slice(0, -1), s] })),
  reset: () => {
    const n = get().stack.length
    set({ stack: [] })
    if (n) history.go(-n)
  },
}))

window.addEventListener('popstate', (e) => {
  const depth = (e.state as { depth?: number } | null)?.depth ?? 0
  useNav.setState((n) => ({ stack: n.stack.slice(0, depth) }))
})

// Exercise picker hands its choice back through here.
interface Picker {
  onPick: ((ids: string[]) => void) | null
  setOnPick: (f: ((ids: string[]) => void) | null) => void
}

export const usePicker = create<Picker>((set) => ({
  onPick: null,
  setOnPick: (onPick) => set({ onPick }),
}))

interface Toast {
  id: number
  text: string
  tone?: 'accent' | 'sage' | 'danger'
}

interface Toasts {
  toasts: Toast[]
  show: (text: string, tone?: Toast['tone']) => void
}

export const useToasts = create<Toasts>((set) => ({
  toasts: [],
  show: (text, tone) => {
    const id = Date.now() + Math.random()
    set((t) => ({ toasts: [...t.toasts, { id, text, tone }] }))
    setTimeout(() => set((t) => ({ toasts: t.toasts.filter((x) => x.id !== id) })), 2600)
  },
}))

export const toast = (text: string, tone?: Toast['tone']) => useToasts.getState().show(text, tone)

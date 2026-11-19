import { create } from 'zustand'
import type { Film } from '@/vf/utils/films'
import type { CatalogFilters } from '@/cmps/views/film/view/local-catalog'

const initialFilters: CatalogFilters = { query: '', kind: 'all', genre: '', actor: '', director: '', pageNumber: 1 }

export type WorkspacePage = 'hive' | 'catalog' | 'together' | 'friends' | 'profile'
export const destinations: { id: WorkspacePage; label: string; soon?: boolean }[] = [
  { id: 'hive', label: 'Улей' }, { id: 'catalog', label: 'Каталог' },
  { id: 'together', label: 'Вместе' },
  { id: 'friends', label: 'Друзья' }, { id: 'profile', label: 'Мой профиль' },
]
export function pageFromHash(hash: string): WorkspacePage {
  const id = hash.replace(/^#\/?/, '')
  return destinations.some(item => item.id === id) ? id as WorkspacePage : 'hive'
}
interface WorkspaceState {
  page: WorkspacePage
  menuOpen: boolean
  randomOpen: boolean
  setRandomOpen: (open: boolean) => void
  selectedFilm?: Film
  inviteFilm?: Film
  catalogFilters: CatalogFilters
  setCatalogFilters: (patch: Partial<CatalogFilters>) => void
  browseCatalog: (filter: Partial<Pick<CatalogFilters, 'genre' | 'actor' | 'director'>>) => void
  navigate: (page: WorkspacePage) => void
  openFilm: (film: Film) => void
  openInvite: (film: Film) => void
  clearInvite: () => void
  closeFilm: () => void
  setMenuOpen: (open: boolean) => void
}
export const useWorkspace = create<WorkspaceState>((set, get) => ({
  page: pageFromHash(location.hash), menuOpen: false, randomOpen: false,
  setRandomOpen: randomOpen => set({ randomOpen, menuOpen: false }),
  catalogFilters: initialFilters,
  setCatalogFilters: patch => set(state => ({
    catalogFilters: { ...state.catalogFilters, pageNumber: 1, ...patch },
  })),
  browseCatalog(filter) {
    set({ catalogFilters: { ...initialFilters, ...filter } })
    get().navigate('catalog')
  },
  navigate(page) {
    set(state => ({ page, menuOpen: false, randomOpen: false, selectedFilm: undefined, inviteFilm: page === 'friends' ? state.inviteFilm : undefined }))
    if (pageFromHash(location.hash) !== page) location.hash = page === 'hive' ? '#hive' : `#${page}`
  },
  openFilm: selectedFilm => set({ selectedFilm }),
  openInvite(film) {
    get().navigate('friends')
    set({ inviteFilm: film })
  },
  clearInvite: () => set({ inviteFilm: undefined }),
  closeFilm: () => set({ selectedFilm: undefined }),
  setMenuOpen: menuOpen => set({ menuOpen }),
}))

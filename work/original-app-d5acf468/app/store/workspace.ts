import { create } from 'zustand'
import type { Film } from '@/vf/utils/films'
import type { CatalogFilters } from '@/cmps/views/film/view/local-catalog'

const initialFilters: CatalogFilters = { query: '', kind: 'all', genre: '', actor: '', pageNumber: 1 }

export type WorkspacePage = 'hive' | 'catalog' | 'together' | 'friends' | 'profile'
export const destinations: { id: WorkspacePage; label: string; soon?: boolean }[] = [
  { id: 'hive', label: 'Улей' }, { id: 'catalog', label: 'Каталог' },
  { id: 'together', label: 'Вместе' },
  { id: 'friends', label: 'Друзья', soon: true }, { id: 'profile', label: 'Мой профиль' },
]
export function pageFromHash(hash: string): WorkspacePage {
  const id = hash.replace(/^#\/?/, '')
  return destinations.some(item => item.id === id) ? id as WorkspacePage : 'hive'
}
interface WorkspaceState {
  page: WorkspacePage
  menuOpen: boolean
  selectedFilm?: Film
  catalogFilters: CatalogFilters
  setCatalogFilters: (patch: Partial<CatalogFilters>) => void
  browseCatalog: (filter: Partial<Pick<CatalogFilters, 'genre' | 'actor'>>) => void
  navigate: (page: WorkspacePage) => void
  openFilm: (film: Film) => void
  closeFilm: () => void
  setMenuOpen: (open: boolean) => void
}
export const useWorkspace = create<WorkspaceState>((set, get) => ({
  page: pageFromHash(location.hash), menuOpen: false,
  catalogFilters: initialFilters,
  setCatalogFilters: patch => set(state => ({
    catalogFilters: { ...state.catalogFilters, pageNumber: 1, ...patch },
  })),
  browseCatalog(filter) {
    set({ catalogFilters: { ...initialFilters, ...filter } })
    get().navigate('catalog')
  },
  navigate(page) {
    set({ page, menuOpen: false, selectedFilm: undefined })
    if (pageFromHash(location.hash) !== page) location.hash = page === 'hive' ? '#hive' : `#${page}`
  },
  openFilm: selectedFilm => set({ selectedFilm }),
  closeFilm: () => set({ selectedFilm: undefined }),
  setMenuOpen: menuOpen => set({ menuOpen }),
}))

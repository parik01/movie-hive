import { cartoonChannelLabels, cartoonStudioLabels } from '@/cmps/views/film/view/cartoon-filters'
import { isTheme } from '@/cmps/views/film/view/catalog-themes'
import { create } from 'zustand'
import type { Film } from '@/vf/utils/films'
import type { CatalogFilters } from '@/cmps/views/film/view/local-catalog'

const initialFilters: CatalogFilters = { query: '', kind: 'movie', genre: '', actor: '', director: '', pageNumber: 1 }
function takeOwnerSetupCode() {
  const code = /^#owner-setup\/([a-f0-9]{32})$/.exec(location.hash)?.[1]
  if (code) history.replaceState(history.state, '', '#profile')
  return code
}

/** Personal invitation links look like /profile#invite/<code>; the code never reaches the server log. */
function takeInviteCode() {
  const code = /^#invite\/([a-f0-9]{32})$/.exec(location.hash)?.[1]
  if (code) history.replaceState(history.state, '', '/profile')
  return code
}

export type WorkspacePage = 'hive' | 'catalog' | 'together' | 'friends' | 'profile'
export const destinations: { id: WorkspacePage; label: string; soon?: boolean }[] = [
  { id: 'hive', label: 'Улей' }, { id: 'catalog', label: 'Каталог' },
  { id: 'together', label: 'Вместе' },
  { id: 'friends', label: 'Друзья' }, { id: 'profile', label: 'Профиль' },
]
export function filmIdFromHash(hash: string) {
  const match = /^#film\/(-?\d+)$/.exec(hash)
  const id = match ? Number(match[1]) : undefined
  return id !== undefined && Number.isSafeInteger(id) ? id : undefined
}

export function pageFromHash(hash: string): WorkspacePage {
  if (filmIdFromHash(hash) !== undefined) return 'catalog'
  const id = hash.replace(/^#\/?/, '').split('?')[0]
  return destinations.some(item => item.id === id) ? id as WorkspacePage : 'hive'
}

export function workspaceLocation() {
  if (location.hash) return location.hash
  const path = location.pathname.slice(1).replace(/\/$/, '')
  if (!path) return '#hive'
  return path === 'catalog' ? `#catalog${location.search}` : `#${path}`
}

function filtersFromLocation(route: string): CatalogFilters {
  const params = new URLSearchParams(route.split('?')[1])
  const page = Number(params.get('page'))
  const personSearch = !!(params.get('actor')?.trim() || params.get('director')?.trim())
  const kind = personSearch ? 'all' : params.get('kind') ?? ''
  const sort = params.get('sort') ?? ''
  const decade = params.get('decade') ?? ''
  const minRating = params.get('minRating') ?? ''
  return {
    query: (params.get('q') ?? '').slice(0, 120),
    kind: ['all', 'movie', 'tv', 'cartoon', 'anime'].includes(kind) ? kind : initialFilters.kind,
    genre: (params.get('genre') ?? '').slice(0, 120),
    actor: (params.get('actor') ?? '').slice(0, 120),
    director: (params.get('director') ?? '').slice(0, 120),
    pageNumber: Number.isSafeInteger(page) && page > 0 ? page : 1,
    sort: ['popular', 'rating', 'newest', 'oldest', 'shuffle'].includes(sort) ? sort : 'default',
    decade: /^\d{4}$/.test(decade) ? decade : '',
    minRating: ['6', '7', '8', '9'].includes(minRating) ? minRating : '',
    hideWatched: params.get('hideWatched') === '1',
    cartoonChannel: kind==='cartoon'&&Object.hasOwn(cartoonChannelLabels,params.get('cartoonChannel')??'') ? params.get('cartoonChannel')! : undefined,
    cartoonStudio: kind==='cartoon'&&Object.hasOwn(cartoonStudioLabels,params.get('cartoonStudio')??'') ? params.get('cartoonStudio')! : undefined,
    cartoonChildhood: false,
    personal: params.get('personal') === 'watchlist' ? 'watchlist' : params.get('personal') === 'favorite' ? 'favorite' : undefined,
    theme: isTheme(params.get('theme') ?? '') ? params.get('theme')! : undefined,
    genres: [...new Set([...params.getAll('genres'),...(kind==='cartoon'&&params.get('cartoonChildhood')==='1'?['cg-childhood']:[])])].filter(value => value.length > 0 && value.length <= 120).slice(0, 3),
    includeAdult: params.get('adult') === '1',
    beforeYear: params.get('beforeYear') === '1990' ? '1990' : '',
    maxRuntime: ['30', '100'].includes(params.get('maxRuntime') ?? '') ? params.get('maxRuntime')! : '',
    seed: /^\d{1,10}$/.test(params.get('seed') ?? '') ? params.get('seed')! : '',
  }
}

function catalogPath(filters: CatalogFilters) {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries({
    q: filters.query, kind: filters.kind === initialFilters.kind ? '' : filters.kind, genre: filters.genre,
    actor: filters.actor, director: filters.director, sort: filters.sort === 'default' ? '' : filters.sort,
    decade: filters.decade, minRating: filters.minRating,
    hideWatched: filters.hideWatched ? '1' : '', personal: filters.personal, theme: filters.theme, page: filters.pageNumber > 1 ? String(filters.pageNumber) : '',
    cartoonChannel: filters.kind==='cartoon'?filters.cartoonChannel:'', cartoonStudio: filters.kind==='cartoon'?filters.cartoonStudio:'', cartoonChildhood: filters.kind==='cartoon'&&filters.cartoonChildhood?'1':'',
    adult: filters.includeAdult ? '1' : '', beforeYear: filters.beforeYear, maxRuntime: filters.maxRuntime,
    seed: filters.sort === 'shuffle' ? filters.seed : '',
  })) if (value) params.set(key, value)
  for (const genre of filters.genres ?? []) params.append('genres', genre)
  return params.size ? `/catalog?${params}` : '/catalog'
}

function internalFilmEntry() {
  return typeof history.state?.movieHiveFrom === 'string'
}
interface WorkspaceState {
  page: WorkspacePage
  menuOpen: boolean
  randomOpen: boolean
  setRandomOpen: (open: boolean) => void
  searchOpen: boolean
  setSearchOpen: (open: boolean) => void
  selectedFilm?: Film
  filmPageId?: number
  filmHasBack: boolean
  showFilmPage: (id: number) => void
  restorePage: (route: string) => void
  resumeFilm?: boolean
  inviteFilm?: Film
  ownerSetupCode?: string
  inviteCode?: string
  openOwnerSetup: () => boolean
  clearOwnerSetup: () => void
  catalogFilters: CatalogFilters
  setCatalogFilters: (patch: Partial<CatalogFilters>) => void
  browseCatalog: (filter: Partial<Pick<CatalogFilters, 'query' | 'kind' | 'genre' | 'actor' | 'director'>>) => void
  navigate: (page: WorkspacePage) => void
  openFilm: (film: Film, resume?: boolean) => void
  openInvite: (film: Film) => void
  clearInvite: () => void
  closeFilm: () => void
  setMenuOpen: (open: boolean) => void
}
export const useWorkspace = create<WorkspaceState>((set, get) => ({
  ownerSetupCode: takeOwnerSetupCode(),
  inviteCode: takeInviteCode(),
  page: pageFromHash(workspaceLocation()), menuOpen: false, randomOpen: false, searchOpen: false,
  filmPageId: filmIdFromHash(workspaceLocation()),
  filmHasBack: internalFilmEntry(),
  showFilmPage(id) {
    if (get().filmPageId === id) return
    set({ page: 'catalog', filmPageId: id, filmHasBack: internalFilmEntry(), selectedFilm: undefined, resumeFilm: false, menuOpen: false, randomOpen: false, searchOpen: false })
  },
  restorePage(route) {
    const page = pageFromHash(route)
    set(state => {
      const filters = page === 'catalog' ? filtersFromLocation(route) : state.catalogFilters
      return {
        page, menuOpen: false, randomOpen: false, searchOpen: false, selectedFilm: undefined, filmPageId: undefined, filmHasBack: false, resumeFilm: false,
        catalogFilters: catalogPath(filters) === catalogPath(state.catalogFilters) ? state.catalogFilters : filters,
        inviteFilm: page === 'friends' ? state.inviteFilm : undefined,
        ownerSetupCode: page === 'profile' ? state.ownerSetupCode : undefined,
      }
    })
  },
  openOwnerSetup() {
    const invite = takeInviteCode()
    if (invite) {
      set({ inviteCode: invite })
      get().navigate('profile')
      return true
    }
    const code = takeOwnerSetupCode()
    if (!code) return false
    set({ ownerSetupCode: code })
    get().navigate('profile')
    return true
  },
  clearOwnerSetup: () => set({ ownerSetupCode: undefined }),
  setRandomOpen: randomOpen => set({ randomOpen, menuOpen: false, searchOpen: false }),
  setSearchOpen: searchOpen => set({ searchOpen, menuOpen: false, randomOpen: false }),
  catalogFilters: pageFromHash(workspaceLocation()) === 'catalog' ? filtersFromLocation(workspaceLocation()) : initialFilters,
  setCatalogFilters(patch) {
    const state = get()
    const switchesCartoon = patch.kind && patch.kind!==state.catalogFilters.kind && (patch.kind==='cartoon'||state.catalogFilters.kind==='cartoon')
    const catalogFilters = { ...state.catalogFilters, ...(switchesCartoon && {genre:'',genres:[],cartoonChannel:undefined,cartoonStudio:undefined,cartoonChildhood:false}), pageNumber: 1,
      // Any other way of choosing titles leaves the themed shelf.
      ...((patch.kind || patch.query || patch.actor || patch.director || patch.personal) && { theme: undefined }), ...patch }
    if (catalogFilters.actor.trim() || catalogFilters.director.trim()) {
      catalogFilters.kind = 'all'
      catalogFilters.cartoonChannel = undefined; catalogFilters.cartoonStudio = undefined; catalogFilters.cartoonChildhood = false
    } else if ((state.catalogFilters.actor || state.catalogFilters.director) && catalogFilters.kind === 'all') catalogFilters.kind = initialFilters.kind
    set({ catalogFilters })
    if (state.page !== 'catalog' || state.filmPageId !== undefined) return
    const target = catalogPath(catalogFilters)
    if (location.pathname + location.search === target && !location.hash) return
    if (patch.query !== undefined) history.replaceState(history.state, '', target)
    else history.pushState(null, '', target)
  },
  browseCatalog(filter) {
    const catalogFilters = { ...initialFilters, ...filter, ...(filter.actor || filter.director ? { kind: 'all' } : {}) }
    set({ catalogFilters })
    get().navigate('catalog')
  },
  navigate(page) {
    set(state => ({
      page, menuOpen: false, randomOpen: false, searchOpen: false, selectedFilm: undefined, filmPageId: undefined, filmHasBack: false, resumeFilm: false,
      inviteFilm: page === 'friends' ? state.inviteFilm : undefined,
      ownerSetupCode: page === 'profile' ? state.ownerSetupCode : undefined,
    }))
    const current = workspaceLocation()
    const target = page === 'catalog' ? catalogPath(get().catalogFilters) : `/${page}`
    if (page === 'catalog' ? location.pathname + location.search !== target || !!location.hash
      : pageFromHash(current) !== page || filmIdFromHash(current) !== undefined) history.pushState(null, '', target)
  },
  openFilm(selectedFilm, resumeFilm = false) {
    const filmPageId = get().page === 'catalog' ? selectedFilm.tmdbId : undefined
    const target = `/film/${selectedFilm.tmdbId}`
    if (location.pathname !== target || location.hash) {
      const from = location.pathname + location.search + location.hash
      history.pushState(filmPageId !== undefined ? { movieHiveFrom: from } : get().page === 'together' ? { movieHiveTogether: from } : null, '', target)
    }
    set({ selectedFilm, resumeFilm, filmPageId, filmHasBack: filmPageId !== undefined && internalFilmEntry() })
  },
  openInvite(film) {
    get().navigate('friends')
    set({ inviteFilm: film })
  },
  clearInvite: () => set({ inviteFilm: undefined }),
  closeFilm() {
    const { page, filmHasBack, catalogFilters } = get()
    if (filmHasBack) { history.back(); return }
    if (filmIdFromHash(workspaceLocation()) !== undefined) {
      const together = history.state?.movieHiveTogether
      const target = page === 'together' && typeof together === 'string' && /^\/(?:together|#together)(?:\?|$)/.test(together) ? together
        : page === 'catalog' ? catalogPath(catalogFilters) : `/${page}`
      history.replaceState(null, '', target)
    }
    set({ selectedFilm: undefined, filmPageId: undefined, filmHasBack: false, resumeFilm: false })
  },
  setMenuOpen: menuOpen => set({ menuOpen, ...(menuOpen ? { randomOpen: false, searchOpen: false } : {}) }),
}))

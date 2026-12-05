import { CatalogBrand } from '../workspace/catalog-brand'
import { useEffect } from 'react'
import { Clapperboard, Heart, Search, Settings, Shuffle } from 'lucide-react'
import { useWorkspace } from '@/store/workspace'

import { useShallowState } from '@/store'
import { cn } from '../../utils/tw'
import { Button } from '../ui/button'

export const Navbar = () => {
  const {
    settingsOpen,
    toggleSettingsOpen,
    favoritesOpen,
    toggleFavoritesOpen,
    hasFavorites,
  } = useShallowState((state) => ({
    settingsOpen: state.settingsOpen,
    toggleSettingsOpen: state.toggleSettingsOpen,
    favoritesOpen: state.favoritesOpen,
    toggleFavoritesOpen: state.toggleFavoritesOpen,
    hasFavorites:
      state.userConfig.favorites &&
      Object.keys(state.userConfig.favorites).length > 0,
  }))

  const buttonClassnames =
    'workspace-menu-trigger pointer-events-auto'
  const { page, menuOpen, setMenuOpen, setRandomOpen, searchOpen, setSearchOpen, selectedFilm } = useWorkspace()
  useEffect(() => {
    if (page !== 'hive' || selectedFilm || settingsOpen || favoritesOpen) return
    const keydown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.repeat || (event.target as HTMLElement | null)?.closest('input, textarea, select, [contenteditable], [role=dialog]') || document.querySelector('[role=dialog]')) return
      if (!((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') && !(!event.ctrlKey && !event.metaKey && !event.altKey && event.key === '/')) return
      event.preventDefault(); setSearchOpen(true)
    }
    window.addEventListener('keydown', keydown)
    return () => window.removeEventListener('keydown', keydown)
  }, [page, selectedFilm, settingsOpen, favoritesOpen, setSearchOpen])
  if (page !== 'hive') return null

  return (<>
    <CatalogBrand className='hive-catalog-brand' />
    <div className='workspace-hive-nav pointer-events-none fixed inset-x-0 bottom-0 z-60 flex w-full flex-row items-center justify-between gap-1 p-3 md:top-0 md:bottom-auto md:justify-end md:px-9 md:py-9'>
      <button type='button' className='workspace-menu-trigger pointer-events-auto' aria-label='Быстрый поиск' title='Быстрый поиск (/)' aria-expanded={searchOpen} onClick={() => setSearchOpen(!searchOpen)}><Search size={18} aria-hidden='true' /><span>Поиск</span></button>
      <button className='workspace-menu-trigger pointer-events-auto' aria-label='Случайный фильм' title='Случайный фильм' onClick={() => setRandomOpen(true)}>
        <Shuffle size={18} aria-hidden='true' />
        <span>Случайный фильм</span>
      </button>
      <button
        className='workspace-menu-trigger pointer-events-auto'
        aria-label='Меню'
        title='Меню'
        aria-controls='workspace-menu'
        aria-expanded={menuOpen}
        onClick={() => setMenuOpen(!menuOpen)}
      >
        <Clapperboard size={18} aria-hidden='true' />
        <span>Меню</span>
      </button>
      <div className='flex flex-row gap-1'>
        <Button
          variant='ghost'
          size='default'
          aria-label='Настройки'
          onClick={toggleSettingsOpen}
          onPointerDown={(event) => {
            if (settingsOpen) {
              event.preventDefault()
              event.stopPropagation()
            }
          }}
          className={cn(buttonClassnames, {
            'border border-foreground': settingsOpen,
          })}
        >
          <Settings size={18} aria-hidden='true' />
          <span>Настройки</span>
        </Button>
        {hasFavorites && (
          <Button
            variant='ghost'
            size='default'
            aria-label='Избранное'
            onClick={toggleFavoritesOpen}
            onPointerDown={(event) => {
              if (favoritesOpen) {
                event.preventDefault()
                event.stopPropagation()
              }
            }}
            className={cn(buttonClassnames, {
              'border border-foreground': favoritesOpen,
            })}
          >
            <Heart size={18} aria-hidden='true' />
            <span>Избранное</span>
          </Button>
        )}
      </div>

    </div>
  </>)
}

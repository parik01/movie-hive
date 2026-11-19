import { Clapperboard, Heart, Settings, Shuffle } from 'lucide-react'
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
    '!size-6 [&_svg]:!size-4 lg:!size-8 lg:[&_svg]:!size-5 pointer-events-auto rounded-full cursor-pointer'
  const { page, menuOpen, setMenuOpen, setRandomOpen } = useWorkspace()
  if (page !== 'hive') return null

  return (
    <div className='workspace-hive-nav pointer-events-none fixed inset-x-0 bottom-0 z-60 flex w-full flex-row items-center justify-between gap-1 p-3 md:top-0 md:bottom-auto md:justify-end md:px-9 md:py-9'>
      <button className='workspace-menu-trigger pointer-events-auto' aria-label='Случайный фильм' title='Случайный фильм' onClick={() => setRandomOpen(true)}>
        <Shuffle size={18} aria-hidden='true' />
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
      </button>
      <div className='flex flex-row gap-1'>
        <Button
          variant='ghost'
          size='icon'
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
          <Settings />
        </Button>
        {hasFavorites && (
          <Button
            variant='ghost'
            size='icon'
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
            <Heart />
          </Button>
        )}
      </div>

    </div>
  )
}

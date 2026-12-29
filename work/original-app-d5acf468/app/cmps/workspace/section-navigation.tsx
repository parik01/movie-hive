import { useFriendNews } from '@/store/friend-news'
import { useEpisodeNews } from '@/store/new-episodes'
import { destinations, useWorkspace, type WorkspacePage } from '@/store/workspace'
import { SlidingSelection } from './sliding-selection'

export const loadFriends = () => import('./friends')
export const loadTogether = () => import('./together')
export const loadAccountProfile = () => import('./account-profile')
export const loadProfile = () => import('./profile-page')

function preloadSection(page: WorkspacePage) {
  if (page === 'hive') void import('@/voroforce').catch(() => {})
  if (page === 'together') void loadTogether().catch(() => {})
  if (page === 'profile' || page === 'friends') {
    void loadAccountProfile().catch(() => {})
    void import('./account-session').catch(() => {})
  }
  if (page === 'profile') void loadProfile().catch(() => {})
  if (page === 'friends') void loadFriends().catch(() => {})
}

export function SectionNavigation({ compact = false, native = false }: { compact?: boolean; native?: boolean }) {
  const unseen = useEpisodeNews(state => state.unseen)
  const waiting = useFriendNews(state => state.waiting)
  const page = useWorkspace(state => state.page)
  const navigate = useWorkspace(state => state.navigate)
  return <nav aria-label='Разделы сайта' className='workspace-tab-scroll'>
    <SlidingSelection className='workspace-tabs'>
      {destinations.map(item => <a key={item.id} href={`/${item.id}`}
        aria-current={!native && page === item.id ? 'page' : undefined}
        onPointerEnter={event => { if (event.pointerType === 'mouse' && page !== item.id) preloadSection(item.id) }}
        onFocus={() => { if (page !== item.id) preloadSection(item.id) }}
        onClick={event => {
          if (native || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
          event.preventDefault()
          navigate(item.id)
        }}>
        {item.label}{item.soon && !compact && <small>Скоро</small>}
        {item.id === 'friends' && waiting > 0 && <span className='workspace-tab-badge' aria-label={`Ждут ответа: ${waiting}`}>{waiting}</span>}
        {item.id === 'profile' && unseen > 0 && <span className='workspace-tab-badge' aria-label={`Новые серии: ${unseen}`}>{unseen}</span>}
      </a>)}
    </SlidingSelection>
  </nav>
}

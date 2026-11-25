import { useEffect, useRef, useState } from 'react'
import { achievementTickets, readyAchievementTickets, type AchievementTicketId } from '@/store/achievement-tickets'
import { useLibrary } from '@/store/library'

export default function ProfileTicketNotice() {
  const previous = useRef<{ owner: string | null; ready: AchievementTicketId[] }>(undefined)
  const [notice, setNotice] = useState('')
  useEffect(() => {
    const observe = (library: ReturnType<typeof useLibrary.getState>) => {
      const ready = readyAchievementTickets(library)
      const baseline = previous.current
      previous.current = { owner: library.ownerId, ready }
      if (!baseline || baseline.owner !== library.ownerId) { setNotice(''); return }
      const arrived = ready.filter(id => !baseline.ready.includes(id))
      if (arrived.length) setNotice(arrived.length === 1 ? `Новый билет готов к печати: ${achievementTickets[arrived[0]].title}`
        : `Готовы к печати новые билеты: ${arrived.length}`)
    }
    observe(useLibrary.getState())
    return useLibrary.subscribe((current, old) => {
      if (current.ownerId !== old.ownerId || current.films !== old.films || current.collections !== old.collections ||
        current.earnedTickets !== old.earnedTickets || current.togetherResults !== old.togetherResults) observe(current)
    })
  }, [])
  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(() => setNotice(''), 5500)
    return () => clearTimeout(timer)
  }, [notice])
  return notice ? <div className='profile-ticket-toast' role='status'>{notice}</div> : null
}

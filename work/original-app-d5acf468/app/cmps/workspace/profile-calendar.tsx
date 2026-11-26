import { useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useLibrary } from '@/store/library'

export function ProfileCalendar() {
  const films = useLibrary(state => state.films)
  const [offset, setOffset] = useState(0)
  const now = new Date()
  const month = new Date(now.getFullYear(), now.getMonth() + offset, 1)
  const year = month.getFullYear(), monthIndex = month.getMonth()
  const counts = useMemo(() => {
    const days = new Map<number, number>()
    for (const entry of Object.values(films)) {
      if (!entry.watched || !entry.watchedAt || !Number.isFinite(entry.watchedAt)) continue
      const date = new Date(entry.watchedAt)
      if (date.getFullYear() !== year || date.getMonth() !== monthIndex) continue
      days.set(date.getDate(), (days.get(date.getDate()) ?? 0) + 1)
    }
    return days
  }, [films, year, monthIndex])
  const count = [...counts.values()].reduce((sum, value) => sum + value, 0)
  return <section className='profile-calendar-panel' aria-label='Календарь просмотров'>
    <h3>Календарь просмотров</h3>
    <div className='profile-calendar-nav'>
      <button type='button' aria-label='Предыдущий месяц' onClick={() => setOffset(value => value - 1)}><ChevronLeft size={18}/></button>
      <strong>{month.toLocaleDateString('ru', { month: 'long', year: 'numeric' })}</strong>
      <button type='button' aria-label='Следующий месяц' disabled={offset === 0} onClick={() => setOffset(value => value + 1)}><ChevronRight size={18}/></button>
    </div>
    <div className='profile-watch-calendar'>
      {['Пн','Вт','Ср','Чт','Пт','Сб','Вс'].map(label => <small key={label}>{label}</small>)}
      {Array.from({length:(month.getDay() + 6) % 7}, (_, index) => <i key={index} aria-hidden='true'/>)}
      {Array.from({length:new Date(year,monthIndex + 1,0).getDate()}, (_, index) => {
        const day = index + 1, count = counts.get(day) ?? 0
        return <span key={day} data-active={count > 0 || undefined} title={count + ' отметок'} aria-label={day + ': ' + count + ' отметок'}>{day}{count > 0 && <small>{count}</small>}</span>
      })}
    </div>
    <p>{count} отметок · {counts.size} активных дней</p>
  </section>
}

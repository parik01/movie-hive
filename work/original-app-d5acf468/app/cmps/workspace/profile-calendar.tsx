import { useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useLibrary } from '@/store/library'

export function ProfileCalendar({ titles = {} }: { titles?: Record<string, string> }) {
  const films = useLibrary(state => state.films)
  const [offset, setOffset] = useState(0)
  const [activeDay, setActiveDay] = useState<number>()
  const now = new Date()
  const month = new Date(now.getFullYear(), now.getMonth() + offset, 1)
  const year = month.getFullYear(), monthIndex = month.getMonth()
  const counts = useMemo(() => {
    const days = new Map<number, string[]>()
    for (const [id, entry] of Object.entries(films)) {
      if (!entry.watched || !entry.watchedAt || !Number.isFinite(entry.watchedAt)) continue
      const date = new Date(entry.watchedAt)
      if (date.getFullYear() !== year || date.getMonth() !== monthIndex) continue
      const items = days.get(date.getDate()) ?? []
      items.push(String(entry.details?.title || titles[id] || `Фильм №${id}`))
      days.set(date.getDate(), items)
    }
    return days
  }, [films, year, monthIndex, titles])
  const count = [...counts.values()].reduce((sum, value) => sum + value.length, 0)
  return <section className='profile-calendar-panel' aria-label='Календарь просмотров'>
    <h3>Календарь просмотров</h3>
    <div className='profile-calendar-nav'>
      <button type='button' aria-label='Предыдущий месяц' onClick={() => { setActiveDay(undefined); setOffset(value => value - 1) }}><ChevronLeft size={18}/></button>
      <strong>{month.toLocaleDateString('ru', { month: 'long', year: 'numeric' })}</strong>
      <button type='button' aria-label='Следующий месяц' disabled={offset === 0} onClick={() => { setActiveDay(undefined); setOffset(value => value + 1) }}><ChevronRight size={18}/></button>
    </div>
    <div className='profile-watch-calendar'>
      {['Пн','Вт','Ср','Чт','Пт','Сб','Вс'].map(label => <small key={label}>{label}</small>)}
      {Array.from({length:(month.getDay() + 6) % 7}, (_, index) => <i key={index} aria-hidden='true'/>)}
      {Array.from({length:new Date(year,monthIndex + 1,0).getDate()}, (_, index) => {
        const day = index + 1, titles = counts.get(day) ?? [], count = titles.length
        return <button type='button' key={day} data-active={count > 0 || undefined} aria-label={`${day}: ${titles.join(', ') || 'Нет отметок'}`} aria-pressed={activeDay === day} onMouseEnter={() => setActiveDay(day)} onMouseLeave={() => setActiveDay(current => current === day ? undefined : current)} onFocus={() => setActiveDay(day)} onClick={() => setActiveDay(day)}>{day}{count > 0 && <small>{count}</small>}</button>
      })}
    </div>
    {activeDay !== undefined && <div className='profile-calendar-detail' role='status'><strong>{new Date(year, monthIndex, activeDay).toLocaleDateString('ru', { day: 'numeric', month: 'long' })}</strong>{counts.get(activeDay)?.length ? <ul>{counts.get(activeDay)!.map((title, index) => <li key={index}>{title}</li>)}</ul> : <p>Нет отмеченных просмотров</p>}</div>}
    <p>{count} отметок · {counts.size} активных дней</p>
  </section>
}

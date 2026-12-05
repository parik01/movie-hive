import { useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useLibrary } from '@/store/library'

export function calendarIntensity(count: number) { return count <= 0 ? 0 : count === 1 ? 1 : count <= 3 ? 2 : count <= 6 ? 3 : 4 }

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
      const prefix = year + '-' + String(monthIndex + 1).padStart(2, '0') + '-'
      const title = String(entry.details?.title || titles[id] || `Фильм №${id}`)
      for (const [date, keys] of Object.entries(entry.watchDays ?? {})) {
        if (!date.startsWith(prefix)) continue
        const day = Number(date.slice(-2))
        if (!Number.isInteger(day) || day < 1 || day > new Date(year, monthIndex + 1, 0).getDate()) continue
        const items = days.get(day) ?? []
        for (const [key, recorded] of Object.entries(keys ?? {})) {
          if (recorded !== true) continue
          const episode = key.match(/^(\d+):(\d+)$/)
          if (key === 'movie') items.push(title)
          else if (episode) items.push(title + ` · Сезон ${episode[1]}, серия ${episode[2]}`)
        }
        if (items.length) days.set(day, items)
      }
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
        return <button type='button' key={day} data-intensity={calendarIntensity(count)} aria-label={`${day}: ${titles.join(', ') || 'Нет просмотров'}`} aria-pressed={activeDay === day} onClick={() => setActiveDay(current => current === day ? undefined : day)}>{day}</button>
      })}
    </div>
    <div className='profile-calendar-legend' aria-hidden='true'><span>Меньше</span>{[0,1,2,3,4].map(level=><i key={level} data-intensity={level}/>)}<span>Больше</span></div>
    <div className='profile-calendar-detail' role='status'>{activeDay !== undefined ? <><strong>{new Date(year, monthIndex, activeDay).toLocaleDateString('ru', { day: 'numeric', month: 'long' })}</strong>{counts.get(activeDay)?.length ? <ul>{counts.get(activeDay)!.map((title, index) => <li key={index}>{title}</li>)}</ul> : <p>Нет зафиксированного воспроизведения</p>}</> : <p>Выберите день, чтобы увидеть просмотры.</p>}</div>
    <p className='workspace-results-label'>Учитывается фактическое воспроизведение на сайте от 30 секунд. Ручные отметки не учитываются.</p>
    <p>{count} просмотров · {counts.size} активных дней</p>
  </section>
}

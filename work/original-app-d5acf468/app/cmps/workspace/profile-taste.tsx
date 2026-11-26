import { useMemo } from 'react'
import { useLibrary } from '@/store/library'
import { Film } from '@/vf/utils/films'
import { genreNames } from '@/utils/film-presentation'

const increment = (map: Map<string, number>, key: string) => map.set(key, (map.get(key) ?? 0) + 1)
const rank = (map: Map<string, number>) => [...map].sort(([a, x], [b, y]) => y - x || a.localeCompare(b, 'ru'))
const monthKey = (date: Date) => date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0')
const monthLabel = new Intl.DateTimeFormat('ru-RU', { month: 'short', year: 'numeric' })

export function ProfileTaste() {
  const films = useLibrary(state => state.films)
  const stats = useMemo(() => {
    const ratings = Array<number>(10).fill(0)
    const genres = new Map<string, number>(), directors = new Map<string, number>(), decades = new Map<string, number>()
    const months = new Map<string, number>()
    const days = new Map<string, number>()
    let watched = 0, recordedSeconds = 0
    const dayKey = (date: Date) => monthKey(date) + '-' + String(date.getDate()).padStart(2, '0')
    for (const entry of Object.values(films)) {
      if (entry.rating && entry.rating >= 0.5 && entry.rating <= 5) ratings[Math.round(entry.rating * 2) - 1]++
      for (const position of Object.values(entry.playback ?? {})) {
        if (Number.isFinite(position.time) && Number.isFinite(position.duration) && position.duration > 0)
          recordedSeconds += Math.max(0, position.completed ? position.duration : Math.min(position.time, position.duration))
      }
      if (!entry.watched) continue
      watched++
      if (entry.watchedAt && Number.isFinite(entry.watchedAt) && entry.watchedAt <= 8.64e15) {
        const date = new Date(entry.watchedAt)
        increment(months, monthKey(date)); increment(days, dayKey(date))
      }
      if (!entry.details) continue
      const film = new Film(entry.details)
      for (const genre of new Set(film.genres?.map(genre => genreNames[genre] || genre))) increment(genres, genre)
      for (const name of new Set(film.director?.split('|').map(name => name.trim()).filter(Boolean))) increment(directors, name)
      if (Number.isSafeInteger(film.year) && film.year >= 1880 && film.year <= new Date().getFullYear()) increment(decades, `${Math.floor(film.year / 10) * 10}-е`)
    }
    const now = new Date()
    const recent = Array.from({ length: 12 }, (_, i) => {
      const month = new Date(now.getFullYear(), now.getMonth() - 11 + i, 1)
      return { name: monthLabel.format(month), count: months.get(monthKey(month)) ?? 0 }
    })
    const calendar = Array.from({ length: new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate() }, (_, i) => {
      const date = new Date(now.getFullYear(), now.getMonth(), i + 1)
      return { day: i + 1, count: days.get(dayKey(date)) ?? 0 }
    })
    return { watched, recordedSeconds, calendar, calendarMonth: monthLabel.format(now), calendarOffset: (new Date(now.getFullYear(), now.getMonth(), 1).getDay() + 6) % 7, ratings, genres: rank(genres).slice(0, 3), director: rank(directors)[0], decade: rank(decades)[0], recent, hasDates: months.size > 0 }
  }, [films])
  const ratingPeak = Math.max(1, ...stats.ratings)
  const monthPeak = Math.max(1, ...stats.recent.map(month => month.count))
  return <section className='profile-taste' aria-labelledby='profile-taste-title'>
    <h2 id='profile-taste-title'>Статистика вкуса</h2>
    <p>Отмечено просмотренным: <strong>{stats.watched}</strong> · Учтённый прогресс: <strong>{Math.floor(stats.recordedSeconds / 3600)} ч {Math.floor(stats.recordedSeconds % 3600 / 60)} мин</strong></p>
    <p className='workspace-results-label'>Время рассчитано по сохранённым позициям и завершённым эпизодам, не включает повторные просмотры.</p>
    <div className='profile-taste-grid'>
      <section><h3>Мои оценки</h3>{stats.ratings.some(Boolean) ? <ol className='profile-taste-chart'>
        {stats.ratings.map((count, index) => <li key={index}>
          <span>{((index + 1) / 2).toLocaleString('ru')} ★</span>
          <span className='profile-taste-chart-track' aria-hidden='true'><span style={{ width: `${count / ratingPeak * 100}%` }} /></span>
          <strong>{count}</strong>
        </li>)}</ol> : <p>Оценки появятся здесь после первой отметки</p>}</section>
      <section><h3>Что смотрю чаще</h3>
        {stats.genres.length ? <ol>{stats.genres.map(([genre, count]) => <li key={genre}>{genre} · {count}</li>)}</ol> : <p>Пока нет данных о жанрах</p>}
        {stats.director && <p>Режиссёр · {stats.director[0]} ({stats.director[1]})</p>}
        {stats.decade && <p>Десятилетие · {stats.decade[0]} ({stats.decade[1]})</p>}
      </section>
      <section><h3>Просмотры по месяцам</h3>{stats.hasDates ? <ol className='profile-taste-chart'>
        {stats.recent.map(month => <li key={month.name}>
          <span>{month.name}</span><span className='profile-taste-chart-track' aria-hidden='true'>
            <span style={{ width: `${month.count / monthPeak * 100}%` }} />
          </span><strong>{month.count}</strong>
        </li>)}</ol> : <p>Календарь заполнится, когда появятся отметки с датой просмотра</p>}</section>
    </div>
    <section><h3>Календарь отметок · {stats.calendarMonth}</h3><div className='profile-watch-calendar'>{['Пн','Вт','Ср','Чт','Пт','Сб','Вс'].map(label => <small key={label}>{label}</small>)}{Array.from({ length: stats.calendarOffset }, (_, index) => <i key={index} aria-hidden='true' />)}{stats.calendar.map(day => <span key={day.day} data-active={day.count > 0 || undefined} aria-label={`${day.day}: ${day.count} отметок`} title={`${day.count} отметок`}>{day.day}{day.count > 0 && <small>{day.count}</small>}</span>)}</div></section>
  </section>
}

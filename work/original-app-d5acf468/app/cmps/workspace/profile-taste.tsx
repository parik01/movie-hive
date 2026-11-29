import { useMemo, useState } from 'react'
import { viewingInsights } from '@/store/viewing-insights'
import { ProfileCalendar } from './profile-calendar'
import { useLibrary } from '@/store/library'
import { Film } from '@/vf/utils/films'
import { genreNames } from '@/utils/film-presentation'

const increment = (map: Map<string, number>, key: string) => map.set(key, (map.get(key) ?? 0) + 1)
const rank = (map: Map<string, number>) => [...map].sort(([a, x], [b, y]) => y - x || a.localeCompare(b, 'ru'))
const monthKey = (date: Date) => date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0')
const monthLabel = new Intl.DateTimeFormat('ru-RU', { month: 'short', year: 'numeric' })

export function ProfileTaste() {
  const films = useLibrary(state => state.films)
  const [year, setYear] = useState(new Date().getFullYear())
  const insights = useMemo(() => viewingInsights(films, year), [films, year])
  const duration = (seconds: number) => Math.floor(seconds / 3600) + ' ч ' + Math.floor(seconds % 3600 / 60) + ' мин'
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
      for (const [day, keys] of Object.entries(entry.watchDays ?? {})) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) continue
        const count = Object.values(keys ?? {}).filter(value => value === true).length
        if (count) {
          const month = day.slice(0, 7)
          months.set(month, (months.get(month) ?? 0) + count)
          days.set(day, (days.get(day) ?? 0) + count)
        }
      }
      if (!entry.watched) continue
      watched++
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
  const [topLimit,setTopLimit] = useState(10)
  const topRated=useMemo(()=>Object.entries(films).filter(([,e])=>e.details&&Number(e.rating)>0).sort((a,b)=>Number(b[1].rating)-Number(a[1].rating)||Number(b[1].watchedAt||0)-Number(a[1].watchedAt||0)).slice(0,100),[films])
  const yearMonths=useMemo(()=>{const totals=Array(12).fill(0) as number[];for(const entry of Object.values(films))for(const [day,sessions] of Object.entries(entry.watchSessions??{})){if(!day.startsWith(year+'-'))continue;const month=Number(day.slice(5,7))-1;if(month<0||month>11)continue;for(const session of Object.values(sessions??{}))if(Number.isFinite(session.seconds)&&session.seconds>0)totals[month]+=session.seconds}return totals},[films,year])
  const yearPeak=Math.max(1,...yearMonths)
  const ratingPeak = Math.max(1, ...stats.ratings)
  const monthPeak = Math.max(1, ...stats.recent.map(month => month.count))
  return <section className='profile-taste' aria-labelledby='profile-taste-title'>
    <h2 id='profile-taste-title'>Статистика вкуса</h2>
    <p>Отмечено просмотренным: <strong>{stats.watched}</strong> · Учтённый прогресс: <strong>{Math.floor(stats.recordedSeconds / 3600)} ч {Math.floor(stats.recordedSeconds % 3600 / 60)} мин</strong></p>
    <p className='workspace-results-label'>Время рассчитано по сохранённым позициям и завершённым эпизодам, не включает повторные просмотры.</p>
    <div className='profile-taste-grid profile-insight-grid'>
      <section><h3>Фактическое время просмотра</h3><strong>{duration(insights.seconds)}</strong><p>С момента включения нового учёта, включая повторы.</p></section>
      <section><h3>Завершено франшиз</h3><strong>{insights.franchises}</strong></section>
      <section><h3>Любимый день недели</h3><strong>{insights.weekday || '—'}</strong></section>
      <section><h3>Повторные просмотры</h3><strong>{insights.repeats}</strong><p>Повторные дни просмотра фильмов</p></section>
    </div>
    <section className='profile-year-review'><div className='profile-franchise-filters'><h3>Мой киногод · {year}</h3><button type='button' onClick={() => setYear(value => value - 1)}>←</button><button type='button' disabled={year >= new Date().getFullYear()} onClick={() => setYear(value => value + 1)}>→</button></div>
      <p>{insights.yearTitleCount} тайтлов · {duration(insights.yearSeconds)} · {insights.yearDays} активных дней</p><div className='hive-year-chart' aria-label='Фактическое время по месяцам'>{yearMonths.map((seconds,i)=><div key={i} title={duration(seconds)} aria-label={['Январь','Февраль','Март','Апрель','Май','Июнь','Июль','Август','Сентябрь','Октябрь','Ноябрь','Декабрь'][i]+': '+duration(seconds)}><small>{Math.round(seconds/3600)} ч</small><i style={{height:Math.max(2,seconds/yearPeak*80)}}/><small>{['Янв','Фев','Мар','Апр','Май','Июн','Июл','Авг','Сен','Окт','Ноя','Дек'][i]}</small></div>)}</div>
      {insights.topActor && <p>Актёр года · {insights.topActor}</p>}{insights.topGenre && <p>Жанр года · {genreNames[insights.topGenre] || insights.topGenre}</p>}
      {!!insights.yearTitles.length && <ol>{insights.yearTitles.map(item => <li key={item.id}>{item.title}{item.rating ? ' · ★ ' + item.rating : ''}</li>)}</ol>}
      {!insights.yearTitleCount && <p>Итоги появятся после реальных просмотров.</p>}
    </section>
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
        </li>)}</ol> : <p>График заполнится после фактического воспроизведения на сайте</p>}</section>
    </div>
    <section className='profile-year-review'><div className='profile-franchise-filters'><h3>Мой топ по оценкам</h3>{[10,50,100].map(limit=><button type='button' key={limit} aria-pressed={topLimit===limit} onClick={()=>setTopLimit(limit)}>Топ-{limit}</button>)}</div>{topRated.length?<div className='hive-profile-top'>{topRated.slice(0,topLimit).map(([id,e],index)=><a key={id} href={'/film/'+id}><span>{index+1}. {String(e.details?.title||id)}</span><strong>★ {e.rating}</strong></a>)}</div>:<p>Поставьте оценки, чтобы собрать личный топ.</p>}</section>
    <ProfileCalendar />
  </section>
}

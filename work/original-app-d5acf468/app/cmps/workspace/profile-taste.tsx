import { useMemo, useState } from 'react'
import { usePersonName } from '@/utils/person-name'
import { viewingInsights } from '@/store/viewing-insights'
import { useLibrary } from '@/store/library'
import { Film } from '@/vf/utils/films'
import { genreNames } from '@/utils/film-presentation'

const increment = (map: Map<string, number>, key: string) => map.set(key, (map.get(key) ?? 0) + 1)
const rank = (map: Map<string, number>) => [...map].sort(([a, x], [b, y]) => y - x || a.localeCompare(b, 'ru'))

function TasteBars({ title, items, empty }: { title: string; items: [string, number][]; empty: string }) {
  const peak = Math.max(1, ...items.map(([, count]) => count))
  return <section><h3>{title}</h3>{items.length ? <ol className='profile-taste-chart'>{items.map(([name, count]) => <li key={name}>
    <span>{name}</span><strong>{count}</strong>
    <span className='profile-taste-chart-track' aria-hidden='true'><span style={{ width: `${count / peak * 100}%` }} /></span>
  </li>)}</ol> : <p>{empty}</p>}</section>
}

export function ProfileTaste() {
  const personName = usePersonName()
  const films = useLibrary(state => state.films)
  const [year, setYear] = useState(new Date().getFullYear())
  const insights = useMemo(() => viewingInsights(films, year), [films, year])
  const duration = (seconds: number) => Math.floor(seconds / 3600) + ' ч ' + Math.floor(seconds % 3600 / 60) + ' мин'
  const stats = useMemo(() => {
    const ratings = Array<number>(10).fill(0)
    const genres = new Map<string, number>(), directors = new Map<string, number>(), decades = new Map<string, number>()
    let watched = 0, recordedSeconds = 0
    for (const entry of Object.values(films)) {
      if (entry.rating && entry.rating >= 0.5 && entry.rating <= 5) ratings[Math.round(entry.rating * 2) - 1]++
      for (const position of Object.values(entry.playback ?? {})) {
        if (Number.isFinite(position.time) && Number.isFinite(position.duration) && position.duration > 0)
          recordedSeconds += Math.max(0, position.completed ? position.duration : Math.min(position.time, position.duration))
      }
      if (!entry.watched) continue
      watched++
      if (!entry.details) continue
      const film = new Film(entry.details)
      for (const genre of new Set(film.genres?.map(genre => genreNames[genre] || genre))) increment(genres, genre)
      for (const name of new Set(film.director?.split('|').map(name => name.trim()).filter(Boolean))) increment(directors, name)
      if (Number.isSafeInteger(film.year) && film.year >= 1880 && film.year <= new Date().getFullYear()) increment(decades, `${Math.floor(film.year / 10) * 10}-е`)
    }
    return { watched, recordedSeconds, ratings, genres: rank(genres).slice(0, 6), directors: rank(directors).slice(0, 5), decades: rank(decades).slice(0, 5) }
  }, [films])
  const [topLimit,setTopLimit] = useState(10)
  const topRated=useMemo(()=>Object.entries(films).filter(([,e])=>e.details&&Number(e.rating)>0).sort((a,b)=>Number(b[1].rating)-Number(a[1].rating)||Number(b[1].watchedAt||0)-Number(a[1].watchedAt||0)).slice(0,100),[films])
  const yearMonths=useMemo(()=>{const totals=Array(12).fill(0) as number[];for(const entry of Object.values(films))for(const [day,sessions] of Object.entries(entry.watchSessions??{})){if(!day.startsWith(year+'-'))continue;const month=Number(day.slice(5,7))-1;if(month<0||month>11)continue;for(const session of Object.values(sessions??{}))if(Number.isFinite(session.seconds)&&session.seconds>0)totals[month]+=session.seconds}return totals},[films,year])
  const yearPeak=Math.max(1,...yearMonths)
  const ratingPeak = Math.max(1, ...stats.ratings)
  return <section className='profile-taste' aria-labelledby='profile-taste-title'>
    <h2 id='profile-taste-title'>Статистика вкуса</h2>
    <dl className='profile-taste-facts'>
      <div><dt>Время за просмотром</dt><dd>{duration(insights.seconds)}<small>Считается с включения учёта, вместе с повторами</small></dd></div>
      <div><dt>Учтённый прогресс</dt><dd>{duration(stats.recordedSeconds)}<small>По сохранённым позициям, без повторов</small></dd></div>
      <div><dt>Завершено франшиз</dt><dd>{insights.franchises}<small>{insights.repeats ? `Повторных просмотров: ${insights.repeats}` : 'Серии, где просмотрены все части'}</small></dd></div>
      <div><dt>Любимый день</dt><dd>{insights.weekday || '—'}<small>По времени просмотра</small></dd></div>
    </dl>
    <div className='profile-taste-panels'>
      <section className='profile-taste-ratings'><h3>Мои оценки</h3>{stats.ratings.some(Boolean) ? <ol className='profile-rating-columns'>
        {stats.ratings.map((count, index) => <li key={index} aria-label={`${((index + 1) / 2).toLocaleString('ru')} из 5: ${count}`}>
          <small>{count || ''}</small><i style={{ height: `${Math.max(2, count / ratingPeak * 100)}%` }} data-empty={!count || undefined} /><span>{((index + 1) / 2).toLocaleString('ru')}</span></li>)}</ol>
        : <p>Оценки появятся здесь после первой отметки.</p>}</section>
      <TasteBars title='Жанры' items={stats.genres} empty='Пока нет данных о жанрах.' />
      <TasteBars title='Режиссёры' items={stats.directors.map(([name, count]) => [personName(name), count])} empty='Появятся после просмотренных фильмов.' />
      <TasteBars title='Десятилетия' items={stats.decades} empty='Появятся после просмотренных фильмов.' />
    </div>
    <section className='profile-year-review'><div className='profile-franchise-filters'><h3>Мой киногод · {year}</h3><button type='button' onClick={() => setYear(value => value - 1)}>←</button><button type='button' disabled={year >= new Date().getFullYear()} onClick={() => setYear(value => value + 1)}>→</button></div>
      <p>{insights.yearTitleCount} тайтлов · {duration(insights.yearSeconds)} · {insights.yearDays} активных дней</p><div className='hive-year-chart' aria-label='Фактическое время по месяцам'>{yearMonths.map((seconds,i)=><div key={i} title={duration(seconds)} aria-label={['Январь','Февраль','Март','Апрель','Май','Июнь','Июль','Август','Сентябрь','Октябрь','Ноябрь','Декабрь'][i]+': '+duration(seconds)}><small>{Math.round(seconds/3600)} ч</small><i style={{height:Math.max(2,seconds/yearPeak*80)}}/><small>{['Янв','Фев','Мар','Апр','Май','Июн','Июл','Авг','Сен','Окт','Ноя','Дек'][i]}</small></div>)}</div>
      {insights.topActor && <p>Актёр года · {insights.topActor}</p>}{insights.topGenre && <p>Жанр года · {genreNames[insights.topGenre] || insights.topGenre}</p>}
      {!!insights.yearTitles.length && <ol>{insights.yearTitles.map(item => <li key={item.id}>{item.title}{item.rating ? ' · ★ ' + item.rating.toLocaleString('ru') : ''}</li>)}</ol>}
      {!insights.yearTitleCount && <p>Итоги появятся после реальных просмотров.</p>}
    </section>
    <section className='profile-year-review'><div className='profile-franchise-filters'><h3>Мой топ по оценкам</h3>{[10,50,100].map(limit=><button type='button' key={limit} aria-pressed={topLimit===limit} onClick={()=>setTopLimit(limit)}>Топ-{limit}</button>)}</div>{topRated.length?<div className='hive-profile-top'>{topRated.slice(0,topLimit).map(([id,e],index)=><a key={id} href={'/film/'+id}><span>{index+1}. {String(e.details?.title||id)}</span><strong>★ {Number(e.rating).toLocaleString('ru')}</strong></a>)}</div>:<p>Поставьте оценки, чтобы собрать личный топ.</p>}</section>
  </section>
}

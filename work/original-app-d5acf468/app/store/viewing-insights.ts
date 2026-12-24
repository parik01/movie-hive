import type { FilmEntry } from './library'
import { Film } from '@/vf/utils/films'
const bump = (map: Map<string, number>, key: string, value = 1) => map.set(key, (map.get(key) ?? 0) + value)
const top = (map: Map<string, number>) => [...map].sort((a,b) => b[1] - a[1] || a[0].localeCompare(b[0], 'ru'))[0]
export function viewingInsights(films: Record<string, FilmEntry>, year = new Date().getFullYear()) {
  let seconds = 0, yearSeconds = 0, nightSessions = 0, repeats = 0, horror = 0, scienceFiction = 0, classics = 0, movies = 0
  const days = new Map<string, number>(), weekdays = new Map<string, number>(), actors = new Map<string, number>(), genres = new Map<string, number>()
  const yearTitles: { id: number; title: string; rating: number; seconds: number }[] = []
  const awards = new Set<string>()
  const yearDays = new Set<string>()
  const names = ['Воскресенье','Понедельник','Вторник','Среда','Четверг','Пятница','Суббота']
  for (const [id, entry] of Object.entries(films)) {
    const film = entry.details ? new Film(entry.details) : undefined
    Object.keys(entry.franchiseAwards ?? {}).forEach(key => awards.add(key))
    const movie = film?.mediaType === 'movie'
    if (movie && (entry.watched || entry.playback?.movie?.completed)) {
      movies++
      if (film.genres?.includes('Horror')) horror++
      if (film.genres?.includes('Science Fiction')) scienceFiction++
      if (film.year >= 1901 && film.year <= 2000) classics++
    }
    let titleSeconds = 0
    const movieDays = Object.entries(entry.watchDays ?? {}).filter(([, keys]) => keys?.movie === true).length
    repeats += Math.max(0, movieDays - 1)
    for (const [day, sessions] of Object.entries(entry.watchSessions ?? {})) {
      for (const session of Object.values(sessions ?? {})) {
        if (!Number.isFinite(session.seconds) || session.seconds <= 0) continue
        seconds += session.seconds
        if (session.nightSeconds >= 30) nightSessions++
        bump(days, day, session.seconds)
        if (day.startsWith(year + '-')) { yearSeconds += session.seconds; titleSeconds += session.seconds; yearDays.add(day) }
      }
    }
    if (titleSeconds >= 30 && film) {
      yearTitles.push({ id: Number(id), title: film.title, rating: entry.rating ?? 0, seconds: titleSeconds })
      for (const name of new Set(film.cast ?? [])) bump(actors, name)
      for (const genre of new Set(film.genres ?? [])) bump(genres, genre)
    }
  }
  for (const [day, duration] of days) {
    const [y,m,d] = day.split('-').map(Number)
    if (y && m && d) bump(weekdays, names[new Date(y,m-1,d).getDay()], duration)
  }
  return { seconds, yearSeconds, yearDays: yearDays.size, yearTitles: yearTitles.sort((a,b) => b.rating-a.rating || b.seconds-a.seconds).slice(0,5), yearTitleCount: yearTitles.length,
    topActor: top(actors)?.[0], topGenre: top(genres)?.[0], weekday: top(weekdays)?.[0], repeats, franchises: awards.size, nightSessions, horror, scienceFiction, classics, movies }
}
export function thematicAchievements(stats: ReturnType<typeof viewingInsights>) {
  return [
    { key: 'horror', title: 'Мастер ужасов', condition: '100 фильмов ужасов', count: stats.horror, target: 100 },
    { key: 'space', title: 'Покоритель космоса', condition: '50 фантастических фильмов', count: stats.scienceFiction, target: 50 },
    { key: 'midnight', title: 'Полуночник', condition: '30 ночных сеансов (00:00–05:00)', count: stats.nightSessions, target: 30 },
    { key: 'classic', title: 'Знаток классики', condition: '50 фильмов XX века', count: stats.classics, target: 50 },
    { key: 'marathon', title: 'Киномарафон', condition: '500 фильмов', count: stats.movies, target: 500 },
    { key: 'franchise', title: 'Коллекционер историй', condition: '10 завершённых франшиз', count: stats.franchises, target: 10 },
  ]
}

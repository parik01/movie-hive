import { Film } from '@/vf/utils/films'
import { genreNames } from '@/utils/film-presentation'
import type { Collection, FilmEntry, LibraryData } from './library'
import { localWatchDay } from './watch-history'

export const ticketRarities = ['Обычные', 'Редкие', 'Легендарные'] as const

type Metric = keyof ReturnType<typeof countAchievements>

function ticket(title: string, rarity: 0 | 1 | 2, code: string, category: string, condition: string, target: number, metric: Metric,
  sheet: string, column: number, columns: number) {
  return { title, rarity, code, category, condition, target, metric, sheet, column, columns }
}

export const achievementTickets = {
  'first-session': ticket('Первый сеанс', 0, 'К-01', 'Просмотры', 'Первая отметка «Просмотрено»', 1, 'watched', 'original', 0, 5),
  'to-the-credits': ticket('До титров', 1, 'Р-02', 'Просмотры', '10 отметок «Просмотрено»', 10, 'watched', 'foil', 0, 2),
  'time-machine': ticket('Машина времени', 2, 'Л-03', 'Эпохи', 'Фильмы из 5 разных десятилетий', 5, 'decades', 'foil', 1, 2),
  'first-verdict': ticket('Первый вердикт', 0, 'К-04', 'Оценки', 'Поставить 5 оценок', 5, 'rated', 'regular', 0, 4),
  'after-credits': ticket('После титров', 0, 'К-05', 'Мнения', 'Написать первое мнение', 1, 'reviews', 'regular', 1, 4),
  'on-the-shelf': ticket('На полку', 0, 'К-06', 'Коллекции', '5 тайтлов в одной коллекции', 5, 'collectionSize', 'regular', 2, 4),
  'favorite-five': ticket('Любимая пятёрка', 0, 'К-07', 'Любимое', '5 тайтлов в любимом', 5, 'favorites', 'regular', 3, 4),
  'full-house': ticket('Полный зал', 1, 'Р-08', 'Просмотры', '50 отметок «Просмотрено»', 50, 'watched', 'rare', 0, 5),
  'behind-the-scenes': ticket('За кадром', 1, 'Р-09', 'Режиссёры', '5 фильмов одного режиссёра', 5, 'director', 'rare', 1, 5),
  'frame-by-frame': ticket('Кадр за кадром', 1, 'Р-10', 'Мультфильмы', '10 просмотренных полнометражных мультфильмов', 10, 'cartoons', 'rare', 2, 5),
  'one-more-episode': ticket('Ещё серию', 1, 'Р-11', 'Сериалы', '5 просмотренных сериалов', 5, 'series', 'rare', 3, 5),
  'anime-marathon': ticket('Аниме-марафон', 1, 'Р-12', 'Аниме', '10 просмотренных аниме', 10, 'anime', 'rare', 4, 5),
  'golden-vault': ticket('Золотой фонд', 2, 'Л-13', 'Просмотры', '250 отметок «Просмотрено»', 250, 'watched', 'legendary', 0, 3),
  'personal-canon': ticket('Личный канон', 2, 'Л-14', 'Коллекции', '30 просмотренных тайтлов в одной коллекции', 30, 'watchedCollection', 'legendary', 1, 3),
  'critic-notes': ticket('Записки кинокритика', 2, 'Л-15', 'Мнения', '50 мнений о разных просмотренных тайтлах', 50, 'watchedReviews', 'legendary', 2, 3),
  'evening-list': ticket('Список на вечер', 0, 'К-16', 'Списки', '10 тайтлов в «Хочу посмотреть»', 10, 'watchlist', 'regular-a', 0, 4),
  'series-start': ticket('Сериал начался', 0, 'К-17', 'Сериалы', 'Первый просмотренный эпизод сериала', 1, 'episodes', 'regular-a', 1, 4),
  'cartoon-session': ticket('Мультсеанс', 0, 'К-18', 'Мультфильмы', 'Первый просмотренный полнометражный мультфильм', 1, 'cartoons', 'regular-a', 2, 4),
  'first-opening': ticket('Первый опенинг', 0, 'К-19', 'Аниме', 'Первое просмотренное аниме', 1, 'anime', 'regular-a', 3, 4),
  'past-premiere': ticket('Вне премьеры', 0, 'К-20', 'Эпохи', 'Первый просмотренный фильм до 1990 года', 1, 'before1990', 'regular-b', 0, 4),
  'top-score': ticket('По верхней шкале', 0, 'К-21', 'Оценки', 'Первая оценка 5 из 5', 1, 'topRated', 'regular-b', 1, 4),
  'double-feature': ticket('Двойной сеанс', 0, 'К-22', 'Просмотры', '2 разных фильма за один день', 2, 'sameDay', 'regular-b', 2, 4),
  'my-rating': ticket('Собственный рейтинг', 0, 'К-23', 'Оценки', 'Оценить 3 просмотренных тайтла', 3, 'watchedRated', 'regular-b', 3, 4),
  'episode-by-episode': ticket('Эпизод за эпизодом', 1, 'Р-24', 'Сериалы', '20 эпизодов одного сериала', 20, 'episodes', 'rare-a', 0, 4),
  'three-shelves': ticket('Три полки', 1, 'Р-25', 'Коллекции', '3 коллекции как минимум по 5 тайтлов', 3, 'shelves', 'rare-a', 1, 4),
  'close-up': ticket('Крупный план', 1, 'Р-26', 'Актёры', '5 фильмов с одним актёром', 5, 'actor', 'rare-a', 2, 4),
  'six-doors': ticket('Шесть дверей', 1, 'Р-27', 'Жанры', 'Фильмы 6 разных жанров', 6, 'genres', 'rare-a', 3, 4),
  'before-digital': ticket('До цифровой эпохи', 1, 'Р-28', 'Эпохи', '10 просмотренных фильмов до 1980 года', 10, 'before1980', 'rare-b', 0, 4),
  'three-formats': ticket('Три формата', 1, 'Р-29', 'Просмотры', 'По 5 игровых фильмов, сериалов и аниме', 5, 'formats', 'rare-b', 1, 4),
  'ten-notes': ticket('Десять заметок', 1, 'Р-30', 'Мнения', '10 мнений о просмотренных тайтлах', 10, 'watchedReviews', 'rare-b', 2, 4),
  'highest-mark': ticket('На высшей отметке', 1, 'Р-31', 'Оценки', '10 просмотренных тайтлов с оценкой 5 из 5', 10, 'watchedTop', 'rare-b', 3, 4),
  'one-signature': ticket('Один почерк', 2, 'Л-32', 'Режиссёры', '12 фильмов одного режиссёра', 12, 'director', 'legendary-a', 0, 5),
  'season-after-season': ticket('Сезон за сезоном', 2, 'Л-33', 'Сериалы', 'Завершить в плеере финалы 10 разных сериалов', 10, 'finales', 'legendary-a', 1, 5),
  'century-panorama': ticket('Панорама века', 2, 'Л-34', 'Эпохи', 'По 3 фильма из 8 разных десятилетий', 8, 'fullDecades', 'legendary-a', 2, 5),
  'long-road': ticket('Долгая дорога', 2, 'Л-35', 'Просмотры', 'Просмотры или отметки в 100 разных дат', 100, 'days', 'legendary-a', 3, 5),
  'genre-encyclopedia': ticket('Энциклопедия жанров', 2, 'Л-36', 'Жанры', 'По 10 разных фильмов в каждом из 10 жанров', 10, 'fullGenres', 'legendary-a', 4, 5),
  'together-first-try': ticket('С первой попытки', 0, 'К-37', 'Вместе', 'Совпасть с первого голосования в онлайн-игре', 1, 'togetherFirst', 'together', 0, 4),
  'together-veto': ticket('Сила вето', 1, 'Р-38', 'Вместе', 'Завершить онлайн-игру с применённым вето', 1, 'togetherVeto', 'together', 1, 4),
  'together-dice': ticket('Решил кубик', 1, 'Р-39', 'Вместе', 'Выбрать тайтл броском кубика в онлайн-игре', 1, 'togetherDice', 'together', 2, 4),
  'together-evenings': ticket('5 вечеров вместе', 2, 'Л-40', 'Вместе', 'Завершить онлайн-игры в пять разных календарных дней', 5, 'togetherDays', 'together', 3, 4),
}

export type AchievementTicketId = keyof typeof achievementTickets
export const ticketIds = Object.keys(achievementTickets) as AchievementTicketId[]

function increment(counts: Map<string, number>, key: string) {
  counts.set(key, (counts.get(key) ?? 0) + 1)
}

function largest(values: Iterable<number>) {
  let max = 0
  for (const value of values) max = Math.max(max, value)
  return max
}

function viewingDay(date: number) {
  return localWatchDay(new Date(date))
}

// A manual marker completes earlier regular seasons only when their episode counts
// are known, and merges explicit completions without counting any episode twice.
export function completedSeriesEpisodes(entry: FilmEntry, seasonCounts?: string) {
  const counts = new Map<number, number>()
  try {
    const rows: unknown = JSON.parse(seasonCounts ?? '[]')
    if (Array.isArray(rows)) for (const pair of rows) {
      if (!Array.isArray(pair)) continue
      const [season,count]=pair
      if (Number.isSafeInteger(season)&&season>0&&season<=9999&&Number.isSafeInteger(count)&&count>=0&&count<=10000)
        counts.set(season,Math.max(counts.get(season)??0,count))
    }
  } catch {}
  const marker=entry.progress
  const validMarker=marker&&Number.isSafeInteger(marker.season)&&marker.season>=0&&marker.season<=9999&&Number.isSafeInteger(marker.episode)&&marker.episode>0&&marker.episode<=10000?marker:undefined
  const implied=new Map<number,number>()
  for(const [season,count] of counts) if(entry.watched||validMarker&&season<validMarker.season)implied.set(season,count)
  if(validMarker&&validMarker.season>0)implied.set(validMarker.season,Math.max(implied.get(validMarker.season)??0,validMarker.episode))
  let total=[...implied.values()].reduce((sum,value)=>sum+value,0)
  for(const [key,position] of Object.entries(entry.playback??{})){
    if(!position.completed||!/^\d+:\d+$/.test(key))continue
    const [season,episode]=key.split(':').map(Number)
    if(season<=0||season>9999||episode<=0||episode>10000)continue
    if(episode>(implied.get(season)??0))total++
  }
  return total
}

function countAchievements(films: Record<string, FilmEntry>, collections: Collection[], results: LibraryData['togetherResults'] = {}) {
  const games = Object.values(results).filter(game=>game.id!=='vote') // Legacy local quick-vote result was not an online room.
  let watched = 0, rated = 0, reviews = 0, favorites = 0, watchlist = 0
  let episodes = 0, cartoons = 0, anime = 0, series = 0, liveAction = 0, finales = 0
  let before1990 = 0, before1980 = 0, topRated = 0, watchedTop = 0, watchedRated = 0, watchedReviews = 0
  const directors = new Map<string, number>()
  const actors = new Map<string, number>()
  const genres = new Map<string, number>()
  const decades = new Map<string, number>()
  const filmsPerDay = new Map<string, number>()
  const days = new Set<string>()

  for (const entry of Object.values(films)) {
    if (entry.rating) rated++
    if (entry.rating === 5) topRated++
    if (entry.review?.trim()) reviews++
    if (entry.favorite) favorites++
    if (entry.watchlist) watchlist++

    const film = entry.details ? new Film(entry.details) : undefined
    if (film?.kind === 'tv' && film.mediaType === 'tv') {
      episodes = Math.max(episodes, completedSeriesEpisodes(entry, film.seasonCounts))
      if (Object.entries(entry.playback ?? {}).some(([key, position]) => /^\d+:\d+$/.test(key) && position.completed && position.seriesEnded)) finales++
    }

    // The calendar is independent of manual flags. Count each actual day or
    // explicitly dated watched mark once; never infer past dates from metadata.
    for(const [date,keys] of Object.entries(entry.watchDays??{})){
      if(/^\d{4}-\d{2}-\d{2}$/.test(date)&&Object.entries(keys??{}).some(([key,value])=>value===true&&/^(movie|\d+:\d+)$/.test(key)))days.add(date)
    }

    if (!entry.watched) continue
    watched++
    if (entry.rating) watchedRated++
    if (entry.rating === 5) watchedTop++
    if (entry.review?.trim()) watchedReviews++
    const day = entry.watchedAt && Number.isFinite(entry.watchedAt) ? viewingDay(entry.watchedAt) : null
    if (day) days.add(day)
    if (film?.kind === 'anime') anime++
    if (film?.kind === 'tv' && film.mediaType === 'tv') series++
    if (film?.mediaType !== 'movie') continue

    if (film.kind === 'cartoon') cartoons++
    if (film.kind === 'movie') liveAction++
    const completedDay = entry.playback?.movie?.completed && Number.isFinite(entry.playback.movie.updatedAt) ? viewingDay(entry.playback.movie.updatedAt) : undefined
    for (const date of new Set([day, completedDay].filter((value):value is string=>!!value))) increment(filmsPerDay,date)
    if (Number.isInteger(film.year) && film.year >= 1880) {
      increment(decades, String(Math.floor(film.year / 10)))
      if (film.year < 1990) before1990++
      if (film.year < 1980) before1980++
    }
    for (const director of new Set(film.director?.split('|').map(name => name.trim().toLocaleLowerCase()).filter(Boolean))) increment(directors, director)
    for (const actor of new Set(film.cast?.map(name => name.trim().toLocaleLowerCase()).filter(Boolean))) increment(actors, actor)
    for (const genre of new Set(film.genres?.map(name => name.trim().toLocaleLowerCase()).filter(Boolean))) increment(genres, genre)
  }
  const collectionIds = collections.map(collection => [...new Set(collection.films)])
  return {
    togetherFirst: games.filter(game => game.firstTry).length, togetherVeto: games.filter(game => game.usedVeto).length,
    togetherDice: games.filter(game => game.dice).length, togetherDays: new Set(games.map(game => viewingDay(game.date))).size,
    watched, rated, reviews, favorites, watchlist, episodes, cartoons, anime, series, finales, before1990, before1980,
    topRated, watchedTop, watchedRated, watchedReviews, days: days.size, sameDay: largest(filmsPerDay.values()),
    director: largest(directors.values()), actor: largest(actors.values()), genres: genres.size, decades: decades.size,
    fullGenres: [...genres.values()].filter(count => count >= 10).length,
    fullDecades: [...decades.values()].filter(count => count >= 3).length,
    formats: Math.min(liveAction, series, anime),
    collectionSize: largest(collectionIds.map(ids => ids.length)),
    shelves: collectionIds.filter(ids => ids.length >= 5).length,
    watchedCollection: largest(collectionIds.map(ids => ids.filter(id => films[id]?.watched).length)),
  }
}

export function achievementProgress(films: Record<string, FilmEntry>, collections: Collection[], results?: LibraryData['togetherResults']) {
  const counts = countAchievements(films, collections, results)
  return Object.fromEntries(ticketIds.map(id => [id, counts[achievementTickets[id].metric]])) as Record<AchievementTicketId, number>
}

export function readyAchievementTickets({ films, collections, earnedTickets, togetherResults }: LibraryData) {
  const progress = achievementProgress(films, collections, togetherResults)
  return ticketIds.filter(id => !earnedTickets.includes(id) && progress[id] >= achievementTickets[id].target)
}

export function achievementLeaders(entries: Record<string, FilmEntry>) {
  const directors = new Map<string, { name: string; count: number }>()
  const actors = new Map<string, { name: string; count: number }>()
  const genres = new Map<string, string>()
  const count = (values: string[], index: typeof directors) => {
    const unique = new Map(values.map(value => value.trim()).filter(Boolean).map(value => [value.toLocaleLowerCase(), value]))
    for (const [key, name] of unique) {
      const old = index.get(key)
      index.set(key, { name: old?.name ?? name, count: (old?.count ?? 0) + 1 })
    }
  }
  for (const entry of Object.values(entries)) {
    if (!entry.watched || !entry.details) continue
    const film = new Film(entry.details)
    if (film.mediaType !== 'movie') continue
    count(film.director?.split('|') ?? [], directors)
    count(film.cast ?? [], actors)
    for (const genre of film.genres ?? []) genres.set(genre.trim().toLocaleLowerCase(), genreNames[genre] ?? genre)
  }
  const top = (index: typeof directors) => [...index.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'ru'))[0]
  return { director: top(directors)?.name, actor: top(actors)?.name, genres: [...genres.values()].slice(0, 6) }
}

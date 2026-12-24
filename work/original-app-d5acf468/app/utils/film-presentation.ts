import type { Film, FilmData } from '@/vf/utils/films'
import config from '../config'
import {sitePosterUrl} from './poster-delivery'

export const genreNames: Record<string, string> = {
  Action: 'Боевик', Adventure: 'Приключения', Animation: 'Анимация', Comedy: 'Комедия',
  Crime: 'Криминал', Documentary: 'Документальный', Drama: 'Драма', Family: 'Семейный',
  Fantasy: 'Фэнтези', History: 'История', Horror: 'Ужасы', Music: 'Музыка', Mystery: 'Детектив',
  Romance: 'Мелодрама', 'Science Fiction': 'Фантастика', 'TV Movie': 'Телефильм',
  Thriller: 'Триллер', War: 'Военный', Western: 'Вестерн',
  'Anime': 'Аниме', 'Science-Fiction': 'Фантастика', 'Supernatural': 'Сверхъестественное',
  Foreign: 'Зарубежное', Medical: 'Медицина', Legal: 'Юридическое', Espionage: 'Шпионское',
  'Action & Adventure': 'Боевик и приключения', 'Sci-Fi & Fantasy': 'Фантастика и фэнтези',
  'War & Politics': 'Война и политика', Kids: 'Детское', Soap: 'Мыльная опера', Reality: 'Реалити-шоу', Talk: 'Ток-шоу',
  Children: 'Детское', Sports: 'Спорт', Food: 'Кулинария', Travel: 'Путешествия', Adult: 'Для взрослых',
}
export const kindNames = { movie: 'Фильм', tv: 'Сериал', cartoon: 'Мультфильм', anime: 'Аниме' }
export function posterUrl(film: Pick<Film, 'poster' | 'posterUrl'>) {
  return sitePosterUrl(film.posterUrl || (film.poster && film.poster !== 'undefined' ? `${config.posterBaseUrl}${film.poster}` : ''))
}
export function actorInitials(name: string) {
  const words = name.trim().split(/\s+/)
  return [words[0]?.[0], words.length > 1 ? words[words.length - 1]?.[0] : ''].join('').toLocaleUpperCase()
}
export function snapshotFilm(film: Film): FilmData {
  return { id: film.tmdbId, title: film.title, original_title: film.originalTitle || film.title,
    release_year: film.year, kind: film.kind, tmdb_type: film.mediaType, tmdb_id: film.providerTmdbId ?? '', ...(film.seasonCounts&&{tmdb_seasons:film.seasonCounts}), ...(film.providerTvmazeId&&{tvmaze_id:film.providerTvmazeId}),
    vote_average: Number.isFinite(film.rating) ? film.rating / 10 : '',
    popularity: film.popularity || 0, poster_path: film.poster, poster_url: film.posterUrl || '',
    backdrop_path: film.backdrop, genres: film.genres?.join(', ') || '', overview: film.overview || '',
    cast: film.cast?.join('|') || '', director: film.director || '', people_photos: JSON.stringify(film.peoplePhotos), source_wikipedia: film.wikipediaSource || '',
    tagline: film.tagline || '', imdb_id: film.imdbId || '' }
}

import type { CatalogFilm } from './local-catalog'
// Confirmed missing catalog metadata. Keep IDs consistent with TMDB, never synthesize playable sources.
export const catalogAdditions: CatalogFilm[] = [{
  id: 76600, tmdb_id: 76600, tmdb_type: 'movie', kind: 'movie',
  title: 'Аватар: Путь воды', original_title: 'Avatar: The Way of Water',
  imdb_id: 'tt1630029', release_year: 2022, release_date: '2022-12-14',
  poster_path: '/t6HIqrRAclMCA60NsSmeqe9RmNV.jpg', backdrop_path: '/ovM06PdF3M8wvKb06i4sjW3xoww.jpg',
  genres: 'Science Fiction, Adventure, Action', runtime: 192,
  cast: 'Сэм Уортингтон|Зои Салдана|Сигурни Уивер', director: 'Джеймс Кэмерон',
  overview: 'Джейк Салли и Нейтири вместе с детьми защищают свою семью и ищут убежище среди морских народов Пандоры.',
}]

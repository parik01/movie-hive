import type { CatalogSummary } from './app/cmps/views/film/view/local-catalog'

export const choiceGames = {
  elimination: { title: 'Убираем лишнее', description: 'По очереди вычёркивайте фильмы, пока не останется один.' },
  evening: { title: 'Собери вечер', description: 'Соберите подборку на пересечении ваших пожеланий.' },
  veto: { title: 'Вето', description: 'Задайте запреты и решите, подходит ли предложенный фильм.' },
  blind: { title: 'Слепой выбор', description: 'Выберите историю по описанию и откройте её название.' },
  chain: { title: 'Цепочка уступок', description: 'По очереди задайте условия для фильма на вечер.' },
  envelopes: { title: 'Три конверта', description: 'Предложите фильмы и вместе откройте одну кинобобину.' },
  vote: { title: 'Кино на двоих', description: 'Голосуйте за предложенные тайтлы, пока не совпадут ваши голоса.' },
  tournament: { title: 'Кино-турнир', description: 'Голосуйте в парах: восемь тайтлов, четвертьфинал, полуфинал и финал.' },
  shelves: { title: 'Пересечение полок', description: 'Найдите общие тайтлы или поделитесь любимыми, которые напарник ещё не смотрел.' },
} as const
export type ChoiceMode = keyof typeof choiceGames
export const groupGames: readonly ChoiceMode[] = ['elimination', 'envelopes', 'vote', 'tournament']
export const sharedScreenGames: readonly ChoiceMode[] = ['envelopes', 'veto', 'evening', 'vote', 'elimination', 'blind', 'chain', 'tournament']
export const reactions = ['🔥', '👀', '😬'] as const
export interface RoomSettings {
  size: number
  kind: 'movie' | 'tv' | 'cartoon' | 'anime' | 'all'
  watched: 'any' | 'everyone' | 'off'
  duration: 'any' | 'short' | 'evening'
  blindFrames: boolean
  shelfMode: 'watchlist' | 'favorites'
  tournamentSource: 'genre' | 'shelves' | 'nominations'
  tournamentGenre: string
}
export const defaultRoomSettings: RoomSettings = {
  size: 2, kind: 'movie', watched: 'off', duration: 'any', blindFrames: false, shelfMode: 'watchlist',
  tournamentSource: 'genre', tournamentGenre: '',
}
export interface GameResult {
  id: string
  date: number
  firstTry?: boolean
  usedVeto?: boolean
  dice?: boolean
}
export const genres = [['Comedy', 'Комедия'], ['Drama', 'Драма'], ['Action', 'Боевик'], ['Horror', 'Ужасы'], ['Thriller', 'Триллер'], ['Science Fiction', 'Фантастика'], ['Adventure', 'Приключения'], ['Animation', 'Анимация'], ['Mystery', 'Детектив']] as const
export const moods = [
  ['light', 'Лёгкое'], ['tense', 'Напряжённое'], ['moving', 'Трогательное'], ['funny', 'Весёлое'],
  ['romantic', 'Романтичное'], ['mysterious', 'Загадочное'], ['scary', 'Жуткое'],
  ['energetic', 'Драйвовое'], ['dreamy', 'Сказочное'],
] as const
export const moodGenres: Record<string, string[]> = {
  light: ['Comedy', 'Family', 'Animation', 'Adventure'],
  tense: ['Thriller', 'Crime', 'Horror', 'Mystery', 'Action'],
  moving: ['Drama', 'Romance', 'Music'],
  funny: ['Comedy'],
  romantic: ['Romance'],
  mysterious: ['Mystery', 'Crime'],
  scary: ['Horror'],
  energetic: ['Action', 'Adventure'],
  dreamy: ['Fantasy', 'Animation'],
}
export const chainSteps = [
  ['Жанр', genres], ['Настроение', moods],
  ['Формат', [['live', 'Игровое кино'], ['animated', 'Анимация']]],
  ['Тип истории', [['fiction', 'Художественная'], ['documentary', 'Документальная']]],
  ['Оценка зрителей', [['7', 'От 7 из 10'], ['8', 'От 8 из 10']]],
  ['Какой жанр исключим?', genres],
] as const
export const vetoes = [
  ['Horror', 'Исключим ужасы?'], ['watched', 'Исключим просмотренное?'], ['Animation', 'Исключим анимацию?'],
  ['Comedy', 'Исключим комедии?'], ['Drama', 'Исключим драмы?'], ['Thriller', 'Исключим триллеры?'],
  ['Science Fiction', 'Исключим фантастику?'], ['Romance', 'Исключим мелодрамы?'], ['Documentary', 'Исключим документальное кино?'],
] as const

export interface Preferences {
  genres: string[]
  mood: string
  vetoes: string[]
  watched: number[]
}
export interface ChoiceOption { key: number; film?: CatalogSummary; description?: string; frame?: string; tags?: string[]; year?: number }
export interface ChoiceState {
  code: string
  practice: boolean
  local: boolean
  seat: number
  settings: RoomSettings
  mode: ChoiceMode
  players: number
  revision: number
  phase: 'setup' | 'turn' | 'vote' | 'showdown' | 'relax' | 'done'
  mine: boolean
  submitted: boolean
  step: number
  voteRound?: number
  voteFinal?: boolean
  filters: string[]
  matches?: string[]
  vetoQuestions?: (typeof vetoes)[number][0][]
  roll?: number
  options: ChoiceOption[]
  winner?: CatalogSummary
  previousWinner?: CatalogSummary
  result?: GameResult
  readyAgain: number
  requestedAgain: boolean
  reaction?: { value: (typeof reactions)[number]; seat: number; at: number }
  bracket?: { round: number; match: number; entrants: CatalogSummary[]; winners: CatalogSummary[] }
  canVeto: boolean
  notice?: string
}

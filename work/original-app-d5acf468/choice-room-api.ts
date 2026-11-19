import { randomBytes, randomInt } from 'node:crypto'
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { CatalogFilm } from './app/cmps/views/film/view/local-catalog'
import { chainSteps, choiceGames, genres, moods, vetoes, type ChoiceMode, type ChoiceState, type Preferences } from './choice-games'
import { blindPlots, gamePlots } from './choice-plots'

type Candidate = CatalogFilm
interface Room {
  code: string
  practice: boolean
  practiceVotes: number
  mode: ChoiceMode
  players: string[]
  phase: ChoiceState['phase']
  revision: number
  turn: number
  filters: string[]
  options: Candidate[]
  used: Set<number>
  inputs: Map<string, Preferences | number[]>
  votes: Map<string, number>
  vetoed: Set<string>
  vetoQuestions?: ChoiceState['vetoQuestions']
  roll?: number
  winner?: Candidate
  notice?: string
  touched: number
}

const practicePartner = 'practice-partner'

function publicFilm(film: Candidate) {
  const { id, title, kind, release_year, poster_path, poster_url, vote_average, tmdb_type, tmdb_id } = film
  return { id, title, kind, release_year, poster_path, poster_url, vote_average, tmdb_type, tmdb_id }
}

function sample<T>(items: T[], count: number) {
  const copy = [...items]
  for (let index = 0; index < Math.min(count, copy.length); index++) {
    const other = randomInt(index, copy.length)
    ;[copy[index], copy[other]] = [copy[other], copy[index]]
  }
  return copy.slice(0, count)
}

const moodGenres: Record<string, string[]> = {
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
const hasGenre = (film: Candidate, genre: string) => String(film.genres ?? '').split(/,\s*/).includes(genre)
const moodFits = (film: Candidate, mood: string) => !mood || moodGenres[mood]?.some(genre => hasGenre(film, genre))
const decline = (message: string): never => { throw new Error(message) }
const blindPlot = (film: Candidate) => blindPlots[Number(film.tmdb_id || film.id)]

function shortPlot(film: Candidate) {
  const plot = gamePlots[Number(film.tmdb_id || film.id)] ?? blindPlot(film)
    ?? String(film.game_plot || (!film.source_wikipedia && film.overview) || '')
  const line = plot.replace(/\s+/g, ' ').trim()
  const russian = line.match(/[а-яё]/gi)?.length ?? 0
  const latin = line.match(/[a-z]/gi)?.length ?? 0
  if (russian < 20 || russian < latin * 2) return
  if (line.length <= 210) return line || undefined
  const lastWord = line.lastIndexOf(' ', 209)
  return line.slice(0, lastWord > 100 ? lastWord : 209).trimEnd() + '…'
}

function sharedPreferences(inputs: (Preferences | number[])[]) {
  const [a, b] = inputs as Preferences[]
  if (!a || !b) return
  return [
    ...genres.flatMap(([key, label]) => a.genres.includes(key) && b.genres.includes(key) ? [label] : []),
    ...moods.flatMap(([key, label]) => key === a.mood && key === b.mood ? [label] : []),
  ]
}

async function readBody(request: IncomingMessage): Promise<Record<string, unknown>> {
  let body = ''
  request.setEncoding('utf8')
  for await (const part of request) {
    body += part
    if (body.length > 24_000) decline('Слишком большой запрос.')
  }
  const value: unknown = body ? JSON.parse(body) : {}
  if (!value || typeof value !== 'object' || Array.isArray(value)) return decline('Неверный запрос.')
  return value as Record<string, unknown>
}

export function createChoiceRoomApi(catalog: CatalogFilm[]) {
  const films = catalog.filter(film => film.tmdb_type === 'movie' || film.kind === 'movie')
  const byId = new Map(films.map(film => [film.id, film]))
  const plots = new Map(films.map(film => [film.id, shortPlot(film)]))
  const withPlotAndPoster = films.filter(film => plots.get(film.id) && (film.poster_path || film.poster_url))
  const withPlot = films.filter(film => plots.get(film.id))
  const rooms = new Map<string, Room>()
  const readPrefs = (data: Record<string, unknown>, room: Room): Preferences => {
    const valid = (items: readonly (readonly [string, string])[], value: unknown) => items.some(([key]) => key === value)
    const picks = (items: readonly (readonly [string, string])[], values: unknown, max: number) =>
      Array.isArray(values) ? [...new Set(values.filter(value => valid(items, value)))].slice(0, max) as string[] : []
    return {
      genres: picks(genres, data.genres, 3), mood: valid(moods, data.mood) ? String(data.mood) : '',
      vetoes: picks(vetoes, data.vetoes, 3).filter(key => room.vetoQuestions?.some(question => question === key)),
      watched: Array.isArray(data.watched) ? data.watched.filter(Number.isSafeInteger).slice(0, 2000) : [],
    }
  }

  function present(room: Room, candidates: Candidate[], count: number) {
    room.options = sample(candidates.filter(film => !room.used.has(film.id)), count)
    room.votes.clear()
    room.revision++
    if (!room.options.length) {
      room.phase = 'relax'
      room.notice = 'По этим условиям ничего не нашлось.'
      return
    }
    room.options.forEach(film => room.used.add(film.id))
    room.phase = 'vote'
  }

  function applyFilters(room: Room) {
    const prefs = [...room.inputs.values()] as Preferences[]
    const exclusions = new Set(prefs.flatMap(pref => pref.vetoes))
    const watched = new Set(prefs.flatMap(pref => pref.watched))
    const eligible = films.filter(film => {
      if (room.mode === 'chain') {
        const [genre, mood, format, story, rating, excluded] = room.filters
        const animated = hasGenre(film, 'Animation') || film.kind === 'cartoon' || film.kind === 'anime'
        return (!genre || hasGenre(film, genre)) && moodFits(film, mood)
          && (!format || animated === (format === 'animated'))
          && (!story || hasGenre(film, 'Documentary') === (story === 'documentary'))
          && (!rating || Number(film.vote_average) >= Number(rating))
          && (!excluded || !hasGenre(film, excluded))
      }
      if (room.mode === 'evening') return prefs.every(pref => (!pref.genres.length || pref.genres.some(genre => hasGenre(film, genre)))
        && moodFits(film, pref.mood))
      return [...exclusions].every(key => key === 'watched' ? !watched.has(film.id) : !hasGenre(film, key))
    })
    present(room, eligible, room.mode === 'veto' ? 1 : room.mode === 'chain' ? 8 : 4)
  }

  function reveal(room: Room, film: Candidate) {
    room.winner = film
    room.phase = 'done'
    room.options = []
    room.revision++
  }

  function startRoom(room: Room) {
    if (room.mode === 'elimination') {
      const pool = withPlotAndPoster.length >= 8 ? withPlotAndPoster : withPlot.length >= 8 ? withPlot : films
      room.options = sample(pool, 8)
      room.phase = 'turn'
    }
    if (room.mode === 'chain') room.phase = 'turn'
    if (room.mode === 'blind') present(room, films.filter(blindPlot), 4)
  }

  function act(room: Room, player: string, action: string, data: Record<string, unknown>) {
    if (room.players.length !== 2) return decline('Сначала дождитесь второго игрока.')
    if (data.revision !== room.revision) return decline('Комната обновилась. Повторите действие.')
    room.notice = undefined
    if (action === 'submit' && room.phase === 'setup') {
      if (room.inputs.has(player)) return decline('Вы уже сделали выбор.')
      if (room.mode === 'envelopes') {
        const ids = Array.isArray(data.ids) ? [...new Set(data.ids)].filter(id => typeof id === 'number' && byId.has(id)) as number[] : []
        if (ids.length !== 3) return decline('Выберите три разных фильма.')
        room.inputs.set(player, ids)
      } else room.inputs.set(player, readPrefs(data, room))
      if (room.inputs.size !== 2) return
      if (room.mode === 'envelopes') present(room, [...new Set([...room.inputs.values()].flat() as number[])].map(id => byId.get(id)!), 3)
      else applyFilters(room)
    } else if (action === 'turn' && room.phase === 'turn' && room.players[room.turn % 2] === player) {
      if (room.mode === 'elimination') {
        if (!Number.isInteger(data.key) || !room.options[Number(data.key)]) return decline('Выберите фильм.')
        room.options.splice(Number(data.key), 1)
        if (room.options.length === 1) { reveal(room, room.options[0]); return }
      } else {
        const step = chainSteps[room.filters.length]
        if (!step || (data.value !== '' && !step[1].some(([key]) => key === data.value))) return decline('Выберите условие.')
        room.filters.push(String(data.value))
        if (room.filters.length === chainSteps.length) { applyFilters(room); return }
      }
      room.turn++
      room.revision++
    } else if (action === 'veto' && room.mode === 'veto' && room.phase === 'vote' && !room.vetoed.has(player)) {
      room.vetoed.add(player)
      applyFilters(room)
    } else if (action === 'roll' && room.phase === 'showdown') {
      room.roll = randomInt(1, 7)
      reveal(room, room.options[room.roll <= 3 ? 0 : 1])
    } else if (action === 'pick' && room.phase === 'vote') {
      if (room.votes.has(player)) return decline('Вы уже проголосовали.')
      const key = Number(data.key)
      if (!Number.isInteger(data.key) || !room.options[key]) return decline('Выберите вариант.')
      room.votes.set(player, key)
      if (room.votes.size === 2) {
        const [a, b] = [...room.votes.values()]
        if (a === b) reveal(room, room.options[a])
        else if (room.mode === 'blind') {
          room.options = room.options.filter((_, index) => index === a || index === b)
          room.votes.clear()
          room.phase = 'showdown'
          room.revision++
        }
        else {
          room.notice = 'Вы выбрали разные варианты. Попробуйте договориться и проголосовать ещё раз.'
          room.votes.clear()
          room.revision++
        }
      }
    } else if (action === 'relax' && room.phase === 'relax') {
      room.used.clear()
      if (room.mode === 'chain' && room.filters.length) { room.filters.pop(); applyFilters(room) }
      else {
        room.inputs.clear()
        if (room.mode === 'veto') room.vetoQuestions = sample([...vetoes], 4).map(([key]) => key)
        room.phase = 'setup'
        room.revision++
      }
    } else return decline('Сейчас это действие недоступно.')
  }

  function view(room: Room, player: string): ChoiceState {
    return {
      code: room.code, practice: room.practice, mode: room.mode, players: room.players.length, phase: room.phase, revision: room.revision,
      mine: room.players[room.turn % 2] === player,
      submitted: room.phase === 'setup' ? room.inputs.has(player) : room.votes.has(player),
      step: room.filters.length, filters: room.filters,
      matches: room.mode === 'evening' ? sharedPreferences([...room.inputs.values()]) : undefined,
      vetoQuestions: room.vetoQuestions, roll: room.roll,
      options: room.options.map((film, key) => {
        if (room.mode === 'envelopes') return { key }
        if (room.mode === 'blind') return { key, description: blindPlot(film) }
        return { key, film: publicFilm(film), description: room.mode === 'elimination' ? plots.get(film.id) : undefined }
      }),
      winner: room.winner && publicFilm(room.winner), notice: room.notice,
      canVeto: room.mode === 'veto' && !room.vetoed.has(player),
    }
  }

  function advancePractice(room: Room, player: string) {
    if (room.phase === 'setup' && room.inputs.has(player) && !room.inputs.has(practicePartner)) {
      const human = room.inputs.get(player)!
      const preferences = Array.isArray(human)
        ? { ids: sample(films.filter(film => !human.includes(film.id)), 3).map(film => film.id) }
        : room.mode === 'evening' ? { ...human, watched: [] } : {}
      act(room, practicePartner, 'submit', { ...preferences, revision: room.revision })
    }
    if (room.phase === 'turn' && room.players[room.turn % 2] === practicePartner) {
      const choice = room.mode === 'elimination'
        ? { key: randomInt(room.options.length) }
        : { value: sample(['', ...chainSteps[room.filters.length][1].map(([key]) => key)], 1)[0] }
      act(room, practicePartner, 'turn', { ...choice, revision: room.revision })
    }
    const humanVote = room.votes.get(player)
    if (room.phase === 'vote' && humanVote !== undefined && !room.votes.has(practicePartner)) {
      const key = room.practiceVotes++ === 0 && room.mode !== 'veto'
        ? randomInt(room.options.length) : humanVote
      act(room, practicePartner, 'pick', { key, revision: room.revision })
    }
  }

  return async (request: IncomingMessage, response: ServerResponse, next: () => void) => {
    const url = new URL(request.url ?? '/', 'http://localhost')
    if (url.pathname !== '/api/choice-room') return next()
    const send = (status: number, value: unknown) => {
      response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
      response.end(JSON.stringify(value))
    }
    const player = request.headers['x-room-player']
    if (typeof player !== 'string' || !/^[a-f0-9-]{36}$/i.test(player)) return send(400, { error: 'Игрок не найден.' })
    const action = url.searchParams.get('action') ?? ''
    const code = url.searchParams.get('code') ?? ''
    let room = rooms.get(code)
    if (request.method === 'GET') return room?.players.includes(player)
      ? (room.touched = Date.now(), send(200, view(room, player)))
      : send(404, { error: 'Комната недоступна.' })
    if (request.method !== 'POST') return send(405, { error: 'Способ запроса недоступен.' })
    try {
      const body = await readBody(request)
      if (action === 'create' || action === 'practice') {
        for (const [id, entry] of rooms) if (Date.now() - entry.touched > 3_600_000) rooms.delete(id)
        const mode = String(body.mode) as ChoiceMode
        if (!Object.hasOwn(choiceGames, mode)) return send(400, { error: 'Игра не найдена.' })
        if (rooms.size >= 128) return send(409, { error: 'Все комнаты заняты. Попробуйте позже.' })
        let roomCode: string
        do { roomCode = randomBytes(4).toString('hex').toUpperCase() } while (rooms.has(roomCode))
        const practice = action === 'practice'
        room = { code: roomCode, mode, practice, practiceVotes: 0, players: practice ? [player, practicePartner] : [player],
          phase: 'setup', revision: 0, turn: 0, filters: [], options: [],
          used: new Set(), inputs: new Map(), votes: new Map(), vetoed: new Set(), touched: Date.now() }
        if (mode === 'veto') room.vetoQuestions = sample([...vetoes], 4).map(([key]) => key)
        if (practice) startRoom(room)
        rooms.set(roomCode, room)
      } else {
        if (!room) return send(404, { error: 'Комната не найдена.' })
        if (action === 'join') {
          if (room.practice) return send(409, { error: 'В пробную игру нельзя войти по коду.' })
          if (body.mode !== room.mode) return send(409, { error: 'Этот код относится к другой игре.' })
          if (!room.players.includes(player)) {
            if (room.players.length >= 2) return send(409, { error: 'В комнате уже два игрока.' })
            room.players.push(player)
            startRoom(room)
          }
        } else {
          if (!room.players.includes(player)) return send(404, { error: 'Комната недоступна.' })
          act(room, player, action, body)
          if (room.practice) advancePractice(room, player)
        }
      }
      room.touched = Date.now()
      return send(200, view(room, player))
    } catch (error) {
      return send(409, { error: error instanceof Error && !(error instanceof SyntaxError) ? error.message : 'Действие недоступно.' })
    }
  }
}

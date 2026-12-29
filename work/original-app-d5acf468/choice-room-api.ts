// Web Crypto works in Node 20+ and browsers. Local games share the same rules.
function randomInt(min:number,max?:number){const lower=max===undefined?0:min;const upper=max??min;const range=upper-lower;if(range<=0)throw new RangeError('Invalid random range');const limit=Math.floor(4294967296/range)*range;const values=new Uint32Array(1);do{crypto.getRandomValues(values)}while(values[0]>=limit);return lower+values[0]%range}
function randomRoomCode(){return Array.from(crypto.getRandomValues(new Uint8Array(4)),n=>n.toString(16).padStart(2,'0')).join('').toUpperCase()}
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { CatalogFilm } from './app/cmps/views/film/view/local-catalog'
import { chainSteps, choiceGames, moodGenres, defaultRoomSettings, genres, groupGames, moods, reactions, sharedScreenGames, vetoes,
  type ChoiceMode, type ChoiceState, type GameResult, type Preferences, type RoomSettings } from './choice-games'
import { blindPlots, gamePlots } from './choice-plots'
import { createVoteDraw } from './vote-recommendations'
import type { Taste } from './vote-room'
import type { RoomStorage } from './server/room-storage'

type Candidate = CatalogFilm
export interface Room {
  code: string
  practice: boolean
  local: boolean
  settings: RoomSettings
  playerData: Map<string, { watched: Set<number>; taste: Taste }>
  accounts: Map<string, string>
  replay: Set<string>
  previousWinner?: Candidate
  result?: GameResult
  round: number
  startedAt: number
  reaction?: ChoiceState['reaction']
  bracket?: { queue: Candidate[]; entrants: Candidate[]; winners: Candidate[]; history: Candidate[]; round: number; match: number }
  attempts: number
  practiceVotes: number
  firstVoteMatch?: boolean
  voteRound?: number
  voteMatches?: Candidate[]
  voteFinal?: boolean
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
const sameScreenPartner = 'same-screen-partner'
const expiresAfter = 3_600_000

function publicFilm(film: Candidate) {
  const { id, title, kind, release_year, poster_path, poster_url, vote_average, tmdb_type, tmdb_id, genres } = film
  return { id, title, kind, release_year, poster_path, poster_url, vote_average, tmdb_type, tmdb_id, genres }
}

function readIds(value: unknown, limit = 10_000): number[] {
  return Array.isArray(value) ? [...new Set(value.filter((id): id is number => typeof id === 'number' && Number.isSafeInteger(id)))].slice(0, limit) : []
}

function readSettings(value: unknown, mode: ChoiceMode, solo: boolean): RoomSettings {
  const data = value && typeof value === 'object' ? value as Partial<RoomSettings> : {}
  return {
    ...defaultRoomSettings,
    size: !solo && groupGames.includes(mode) && Number.isInteger(data.size) && data.size! >= 2 && data.size! <= 6 ? data.size! : 2,
    kind: data.kind === 'tv' || data.kind === 'anime' || data.kind === 'cartoon' || data.kind === 'all' ? data.kind : 'movie',
    watched: data.watched === 'any' ? 'any' : data.watched === 'everyone' ? solo ? 'any' : 'everyone' : 'off',
    duration: data.duration === 'short' || data.duration === 'evening' ? data.duration : 'any',
    blindFrames: mode === 'blind' && data.blindFrames === true,
    shelfMode: data.shelfMode === 'favorites' ? 'favorites' : 'watchlist',
    tournamentSource: data.tournamentSource === 'shelves' || data.tournamentSource === 'nominations' ? data.tournamentSource : 'genre',
    tournamentGenre: genres.some(([key]) => key === data.tournamentGenre) ? data.tournamentGenre! : '',
  }
}

function sample<T>(items: T[], count: number) {
  const copy = [...items]
  for (let index = 0; index < Math.min(count, copy.length); index++) {
    const other = randomInt(index, copy.length)
    ;[copy[index], copy[other]] = [copy[other], copy[index]]
  }
  return copy.slice(0, count)
}

const hasGenre = (film: Candidate, genre: string) => String(film.genres ?? '').split(/,\s*/).includes(genre)
const moodFits = (film: Candidate, mood: string) => !mood || moodGenres[mood]?.some(genre => hasGenre(film, genre))
const decline = (message: string): never => { throw new Error(message) }
const blindPlot = (film: Candidate) => blindPlots[Number(film.tmdb_id || film.id)]
const blindBackdrop = (film: Candidate) => {
  const path = String(film.backdrop_path ?? '')
  return /^\/[\w.-]+\.(jpg|webp|png)$/i.test(path) && path !== film.poster_path ? `https://image.tmdb.org/t/p/w780${path}` : undefined
}
const blindTags = (film: Candidate) => moods.filter(([mood]) => moodFits(film, mood)).slice(0, 3).map(([, label]) => label)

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
    if (body.length > 180_000) decline('Слишком большой запрос.')
  }
  const value: unknown = body ? JSON.parse(body) : {}
  if (!value || typeof value !== 'object' || Array.isArray(value)) return decline('Неверный запрос.')
  return value as Record<string, unknown>
}

/**
 * Requests normally arrive through Vercel, which names the real visitor in its own header.
 * Without that header many people can share one proxy address, so the allowance is much larger.
 */
function visitorOf(request: IncomingMessage) {
  const named = String(request.headers['x-vercel-forwarded-for'] ?? '').split(',')[0].trim()
  if (named) return { key: 'visitor:' + named.slice(0, 64), limit: 12 }
  const forwarded = String(request.headers['x-forwarded-for'] ?? '').split(',').map(value => value.trim()).filter(Boolean)
  return { key: 'address:' + (forwarded.at(-1) ?? request.socket?.remoteAddress ?? 'unknown').slice(0, 64), limit: 120 }
}

export function createChoiceRoomApi(catalog: CatalogFilm[], verifyAccount?: (request: IncomingMessage) => Promise<string | undefined>, resolveCandidates?: (ids:number[])=>Promise<CatalogFilm[]>, storage?: RoomStorage<Room>) {
  const films = catalog.filter(film => !/^(true|1)$/i.test(String(film.adult ?? '')) && !hasGenre(film, 'Adult'))
  const byId = new Map(films.map(film => [film.id, film]))
  const plots = new Map(films.map(film => [film.id, shortPlot(film)]))
  const withPlotAndPoster = films.filter(film => plots.get(film.id) && (film.poster_path || film.poster_url))
  const withPlot = films.filter(film => plots.get(film.id))
  const rooms = new Map<string, Room>((storage?.load() ?? []).filter(([, room]) => Date.now() - room.touched <= expiresAfter))
  const created = new Map<string, number[]>()
  const drawVote = createVoteDraw(films.map(publicFilm), Math.random, catalog)
  function eligible(room: Room, film: Candidate) {
    const { kind, watched, duration } = room.settings
    if (kind !== 'all' && film.kind !== kind) return false
    const minutes = Number(film.runtime)
    if (duration === 'short' && !(minutes > 0 && minutes <= 90)) return false
    if (duration === 'evening' && !(minutes >= 95 && minutes <= 135)) return false
    const preferences = [...room.playerData.values()]
    if (watched === 'any' && preferences.some(data => data.watched.has(film.id))) return false
    return watched !== 'everyone' || !preferences.length || !preferences.every(data => data.watched.has(film.id))
  }
  function savePlayerData(room: Room, player: string, data: Record<string, unknown>) {
    const taste: Taste = Array.isArray(data.taste) ? data.taste.slice(0, 256).flatMap(item =>
      Array.isArray(item) && Number.isSafeInteger(item[0]) && typeof item[1] === 'number' && item[1] >= 1 && item[1] <= 5
        ? [[item[0], item[1]] as [number, number]] : []) : []
    room.playerData.set(player, { watched: new Set(readIds(data.watched)), taste })
  }
  function currentActor(room: Room, player: string) {
    if (!room.local) return player
    if (room.phase === 'setup') return room.players.find(id => !room.inputs.has(id)) ?? player
    if (room.phase === 'vote') return room.players.find(id => !room.votes.has(id)) ?? player
    if (room.phase === 'turn') return room.players[room.turn % room.settings.size]
    return player
  }
  const readPrefs = (data: Record<string, unknown>, room: Room): Preferences => {
    const valid = (items: readonly (readonly [string, string])[], value: unknown) => items.some(([key]) => key === value)
    const picks = (items: readonly (readonly [string, string])[], values: unknown, max: number) =>
      Array.isArray(values) ? [...new Set(values.filter(value => valid(items, value)))].slice(0, max) as string[] : []
    return {
      genres: picks(genres, data.genres, 3), mood: valid(moods, data.mood) ? String(data.mood) : '',
      vetoes: picks(vetoes, data.vetoes, 3).filter(key => room.vetoQuestions?.some(question => question === key)),
      watched: readIds(data.watched),
    }
  }

  function present(room: Room, candidates: Candidate[], count: number) {
    room.options = sample(candidates.filter(film => eligible(room, film) && !room.used.has(film.id)), count)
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
    const firstTry = room.firstVoteMatch === true && room.mode !== 'tournament' && room.mode !== 'shelves'
    room.winner = film
    room.phase = 'done'
    room.options = []
    if (!room.practice && !room.local) room.result = {
      id: `${room.code}:${room.startedAt}:${room.round}`, date: Date.now(),
      firstTry, usedVeto: !!room.vetoed.size, dice: !!room.roll,
    }
    room.revision++
  }

  function startRoom(room: Room) {
    if (room.mode === 'elimination') {
      const featured = withPlotAndPoster.filter(film => eligible(room, film))
      const described = withPlot.filter(film => eligible(room, film))
      const pool = featured.length >= 8 ? featured : described.length >= 8 ? described : films.filter(film => eligible(room, film))
      room.options = sample(pool, 8)
      if (room.options.length === 1) reveal(room, room.options[0])
      else room.phase = room.options.length ? 'turn' : 'relax'
    }
    if (room.mode === 'chain') room.phase = 'turn'
    if (room.mode === 'blind') present(room, films.filter(film => blindPlot(film) ||
      room.settings.blindFrames && blindBackdrop(film) && blindTags(film).length), 4)
    if (room.mode === 'vote') pickVoteFilm(room)
    if (room.mode === 'tournament' && room.settings.tournamentSource === 'genre') {
      startTournament(room, films.filter(film => !room.settings.tournamentGenre || hasGenre(film, room.settings.tournamentGenre)))
    }
  }

  function finishVoteDeck(room: Room) {
    const matches = room.voteMatches ?? []
    if (!matches.length) return false
    if (matches.length===1) reveal(room,matches[0])
    else {room.options=[...matches];room.votes.clear();room.voteFinal=true;room.phase='vote';room.notice='Общие варианты найдены. Выберите победителя вместе.';room.revision++}
    return true
  }

  function pickVoteFilm(room: Room) {
    const excluded = new Set(room.used)
    for (const film of films) if (!eligible(room, film)) excluded.add(film.id)
    const chosen = drawVote([...room.playerData.values()].map(data => data.taste), excluded)
    if(!chosen && finishVoteDeck(room)) return
    room.voteRound=(room.voteRound??0)+1
    present(room, chosen ? [byId.get(chosen.id)!] : [], 1)
  }

  function startTournament(room: Room, candidates: Candidate[]) {
    const queue = sample(candidates.filter(film => eligible(room, film)), 8)
    if (queue.length < 8) {
      room.phase = 'relax'
      room.notice = 'Для турнира нужны восемь доступных тайтлов. Попробуйте другой источник.'
      return
    }
    room.bracket = { queue, entrants: [...queue], winners: [], history: [], round: 1, match: 1 }
    room.options = queue.splice(0, 2)
    room.phase = 'vote'
    room.revision++
  }

  function finishMatch(room: Room, winner: Candidate) {
    const bracket = room.bracket!
    bracket.winners.push(winner)
    bracket.history.push(winner)
    if (!bracket.queue.length) {
      if (bracket.winners.length === 1) { reveal(room, winner); return }
      bracket.queue = bracket.winners
      bracket.winners = []
      bracket.round++
      bracket.match = 0
    }
    bracket.match++
    room.options = bracket.queue.splice(0, 2)
    room.votes.clear()
    room.revision++
  }

  function restartRoom(room: Room) {
    room.previousWinner = room.winner
    room.winner = undefined
    room.result = undefined
    room.roll = undefined
    room.reaction = undefined
    room.bracket = undefined
    room.round++
    room.revision++
    room.turn = 0
    room.attempts = 0
    room.phase = 'setup'
    room.filters = []
    room.options = []
    room.inputs.clear()
    room.votes.clear()
    room.vetoed.clear()
    room.replay.clear()
    room.practiceVotes = 0
    room.voteRound=0
    room.firstVoteMatch=undefined
    room.voteMatches=[]
    room.voteFinal=false
    if (room.mode === 'veto') room.vetoQuestions = sample([...vetoes], 4).map(([key]) => key)
    startRoom(room)
  }

  function act(room: Room, player: string, action: string, data: Record<string, unknown>) {
    if (room.players.length !== room.settings.size) return decline('Сначала дождитесь остальных игроков.')
    if (action === 'reaction') {
      const value = reactions.find(item => item === data.value)
      if (!value) return decline('Неизвестная реакция.')
      room.reaction = { value, seat: room.players.indexOf(player) + 1, at: Date.now() }
      return
    }
    if (data.revision !== room.revision) return decline('Комната обновилась. Повторите действие.')
    room.notice = undefined
    if (action === 'restart' && room.phase === 'done') {
      room.replay.add(player)
      if (room.practice || room.local || room.replay.size === room.settings.size) restartRoom(room)
    } else if (action === 'submit' && room.phase === 'setup') {
      if (room.inputs.has(player)) return decline('Вы уже сделали выбор.')
      if (room.mode === 'envelopes' || room.mode === 'tournament' || room.mode === 'shelves') {
        if ((room.mode === 'shelves' || room.mode === 'tournament' && room.settings.tournamentSource === 'shelves') && data.consent !== true)
          return decline('Сначала подтвердите участие с личным списком.')
        const ids = readIds(data.ids).filter(id => byId.has(id))
        if (room.mode === 'envelopes' && ids.length !== 3) return decline('Выберите три разных тайтла.')
        if (room.mode === 'tournament' && room.settings.tournamentSource === 'nominations' && ids.length !== 4)
          return decline('Выберите четыре разных тайтла.')
        room.inputs.set(player, ids)
        if (room.mode === 'shelves') {
          const stored = room.playerData.get(player)
          room.playerData.set(player, { taste: stored?.taste ?? [], watched: new Set(readIds(data.watched)) })
        }
      } else room.inputs.set(player, readPrefs(data, room))
      if (room.inputs.size !== room.settings.size) return
      if (room.mode === 'envelopes' || room.mode === 'tournament' || room.mode === 'shelves') {
        const input = room.players.map(id => room.inputs.get(id) as number[])
        const shared = input[0].filter(id => input.every(values => values.includes(id)))
        const nominated = [...new Set(input.flat())]
        if (room.mode === 'envelopes') present(room, nominated.map(id => byId.get(id)!), 3)
        if (room.mode === 'tournament') startTournament(room, (room.settings.tournamentSource === 'shelves' ? shared : nominated).map(id => byId.get(id)!))
        if (room.mode === 'shelves') {
          const ids = room.settings.shelfMode === 'favorites'
            ? [...new Set(input.flatMap((values, index) => values.filter(id => !room.playerData.get(room.players[1 - index])?.watched.has(id))))]
            : shared
          room.inputs.clear()
          present(room, ids.map(id => byId.get(id)!), 12)
          room.playerData.clear()
          if (room.options.length === 1) reveal(room, room.options[0])
        }
      }
      else applyFilters(room)
    } else if (action === 'turn' && room.phase === 'turn' && room.players[room.turn % room.settings.size] === player) {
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
      room.attempts++
      applyFilters(room)
    } else if (action === 'roll' && room.phase === 'showdown') {
      room.roll = randomInt(1, 7)
      reveal(room, room.options[room.roll <= 3 ? 0 : 1])
    } else if (action === 'vote' && room.mode === 'vote' && room.phase === 'vote' && !room.voteFinal) {
      if (room.votes.has(player) || (data.value !== 'yes' && data.value !== 'skip')) return decline('Голос недоступен.')
      room.votes.set(player, data.value === 'yes' ? 1 : 0)
      if (room.votes.size === room.settings.size) {
        const unanimous=[...room.votes.values()].every(value=>value===1)
        if(room.firstVoteMatch===undefined)room.firstVoteMatch=unanimous
        if (unanimous) (room.voteMatches??=[]).push(room.options[0])
        else room.attempts++
        if ((room.voteRound??0)>=5 && finishVoteDeck(room)) return
        pickVoteFilm(room)
      }
    } else if (action === 'pick' && room.phase === 'vote' && (room.mode !== 'vote'||room.voteFinal)) {
      if (room.votes.has(player)) return decline('Вы уже проголосовали.')
      const key = Number(data.key)
      if (!Number.isInteger(data.key) || !room.options[key]) return decline('Выберите вариант.')
      room.votes.set(player, key)
      if (room.votes.size === room.settings.size) {
        const [a, b] = [...room.votes.values()]
        if(room.firstVoteMatch===undefined)room.firstVoteMatch=[...room.votes.values()].every(value=>value===a)
        const counts = room.options.map((_, index) => [...room.votes.values()].filter(vote => vote === index).length)
        const highest = Math.max(...counts)
        const leaders = room.options.filter((_, index) => counts[index] === highest)
        if (room.mode === 'tournament') finishMatch(room, leaders[randomInt(leaders.length)])
        else if (['evening','chain','envelopes','shelves'].includes(room.mode) && room.options.length>2) {
          const ranked=sample(room.options,room.options.length).sort((x,y)=>counts[room.options.indexOf(y)]-counts[room.options.indexOf(x)])
          room.options=ranked.slice(0,2);room.votes.clear();room.notice='Два финалиста определены. Последнее голосование!';room.revision++
        }
        else if (room.settings.size > 2) reveal(room, leaders[randomInt(leaders.length)])
        else if (a === b) reveal(room, room.options[a])
        else if (room.mode === 'blind') {
          room.attempts++
          room.options = room.options.filter((_, index) => index === a || index === b)
          room.votes.clear()
          room.phase = 'showdown'
          room.revision++
        }
        else {
          room.attempts++
          room.notice = 'Вы выбрали разные варианты. Попробуйте договориться и проголосовать ещё раз.'
          room.votes.clear()
          room.revision++
        }
      }
    } else if (action === 'relax' && room.phase === 'relax') {
      room.used.clear()
      room.revision++
      if (room.mode === 'vote' || room.mode === 'blind' || room.mode === 'elimination' || room.mode === 'tournament' && room.settings.tournamentSource === 'genre') {
        room.settings = { ...room.settings, duration: 'any', watched: 'off', kind: 'all', tournamentGenre: '' }
        startRoom(room)
        return
      }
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
    const actor = currentActor(room, player)
    return {
      code: room.code, practice: room.practice, local: room.local, seat: room.players.indexOf(actor) + 1, settings: room.settings,
      mode: room.mode, players: room.players.length, phase: room.phase, revision: room.revision,
      mine: room.players[room.turn % room.settings.size] === actor,
      submitted: room.phase === 'setup' ? room.inputs.has(actor) : room.votes.has(actor),
      step: room.filters.length, filters: room.filters, voteRound:room.voteRound, voteFinal:room.voteFinal,
      matches: room.mode === 'evening' ? sharedPreferences([...room.inputs.values()]) : undefined,
      vetoQuestions: room.vetoQuestions, roll: room.roll,
      options: room.options.map((film, key) => {
        if (room.mode === 'envelopes') return { key }
        if (room.mode === 'blind') {
          const frame = room.settings.blindFrames ? blindBackdrop(film) : undefined
          return { key, description: blindPlot(film), ...(frame && {
            frame, year: Number(film.release_year) || undefined, tags: blindTags(film),
          }) }
        }
        return { key, film: publicFilm(film), description: room.mode === 'elimination' ? plots.get(film.id) : undefined }
      }),
      winner: room.winner && publicFilm(room.winner), notice: room.notice,
      canVeto: room.mode === 'veto' && !room.vetoed.has(actor),
      previousWinner: room.previousWinner && publicFilm(room.previousWinner), result: room.result,
      requestedAgain: room.replay.has(actor), readyAgain: room.replay.size, reaction: room.reaction,
      bracket: room.bracket && { round: room.bracket.round, match: room.bracket.match,
        entrants: room.bracket.entrants.map(publicFilm), winners: room.bracket.history.map(publicFilm) },
    }
  }

  function advancePractice(room: Room, player: string) {
    if (room.phase === 'setup' && room.inputs.has(player) && !room.inputs.has(practicePartner)) {
      const human = room.inputs.get(player)!
      const preferences = Array.isArray(human)
        ? { ids: sample(films.filter(film => !human.includes(film.id) && eligible(room, film)), room.mode === 'tournament' ? 4 : 3).map(film => film.id) }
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
      if (room.mode === 'vote' && !room.voteFinal) {
        act(room, practicePartner, 'vote', { value: room.attempts > 0 || randomInt(4) !== 0 ? 'yes' : 'skip', revision: room.revision })
        return
      }
      const key = room.practiceVotes++ === 0 && room.mode !== 'veto' && !room.voteFinal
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
    if (room && Date.now() - room.touched > expiresAfter) { rooms.delete(code); room = undefined }
    if (request.method === 'GET' && url.searchParams.get('info') === '1')
      return room && !room.practice && !room.local
        ? send(200, { mode: room.mode, settings: room.settings })
        : send(404, { error: 'Приглашение недоступно.' })
    if (request.method === 'GET') return room?.players.includes(player)
      ? (room.touched = Date.now(), send(200, view(room, player)))
      : send(404, { error: 'Комната недоступна.' })
    if (request.method !== 'POST') return send(405, { error: 'Способ запроса недоступен.' })
    try {
      const body = await readBody(request)
      if (action === 'create' || action === 'practice') {
        for (const [id, entry] of rooms) if (Date.now() - entry.touched > expiresAfter) rooms.delete(id)
        const mode = String(body.mode) as ChoiceMode
        if (!Object.hasOwn(choiceGames, mode)) return send(400, { error: 'Игра не найдена.' })
        const practice = action === 'practice'
        const local = action === 'create' && body.local === true && sharedScreenGames.includes(mode)
        const settings = readSettings(body.settings, mode, practice || local)
        if (practice && (mode === 'shelves' || mode === 'tournament' && settings.tournamentSource === 'shelves'))
          return send(400, { error: 'Для сравнения личных списков нужны два аккаунта.' })
        const privateLists = mode === 'shelves' || mode === 'tournament' && settings.tournamentSource === 'shelves'
        const account = privateLists ? await verifyAccount?.(request) : undefined
        if (privateLists && !account) return send(401, { error: 'Войдите в аккаунт, чтобы сравнить личные списки.' })
        const visitor = visitorOf(request)
        const now = Date.now()
        const recent = (created.get(visitor.key) ?? []).filter(time => now - time < 600_000)
        if (recent.length >= visitor.limit) return send(429, { error: 'Слишком много новых комнат подряд. Подождите несколько минут.' })
        if (rooms.size >= 512) {
          // Rooms nobody has touched for a while make place for people who play now.
          for (const [id, entry] of [...rooms].sort(([, a], [, b]) => a.touched - b.touched).slice(0, 64)) if (now - entry.touched > 600_000) rooms.delete(id)
        }
        if (rooms.size >= 512) return send(409, { error: 'Все комнаты заняты. Попробуйте позже.' })
        let roomCode: string
        do { roomCode = randomRoomCode() } while (rooms.has(roomCode))
        room = { code: roomCode, mode, practice, local, settings, practiceVotes: 0, attempts: 0,
          players: practice ? [player, practicePartner] : local ? [player, sameScreenPartner] : [player],
          playerData: new Map(), accounts: new Map(), replay: new Set(), round: 1, startedAt: Date.now(),
          phase: 'setup', revision: 0, turn: 0, filters: [], options: [],
          used: new Set(), inputs: new Map(), votes: new Map(), vetoed: new Set(), touched: Date.now() }
        if (mode === 'veto') room.vetoQuestions = sample([...vetoes], 4).map(([key]) => key)
        if (account) room.accounts.set(player, account)
        savePlayerData(room, player, body)
        if (practice || local) startRoom(room)
        rooms.set(roomCode, room)
        if (created.size > 5000) created.clear()
        created.set(visitor.key, [...recent, now])
      } else {
        if (!room) return send(404, { error: 'Комната не найдена.' })
        if (action === 'join') {
          if (room.practice || room.local) return send(409, { error: 'В эту игру нельзя войти по приглашению.' })
          if (body.mode !== room.mode) return send(409, { error: 'Этот код относится к другой игре.' })
          if (!room.players.includes(player)) {
            const privateLists = room.mode === 'shelves' || room.mode === 'tournament' && room.settings.tournamentSource === 'shelves'
            const account = privateLists ? await verifyAccount?.(request) : undefined
            if (rooms.get(code) !== room) return send(404, { error: 'Комната недоступна.' })
            if (room.players.includes(player)) return send(200, view(room, player))
            if (privateLists && (!account || [...room.accounts.values()].includes(account)))
              return send(401, { error: 'Нужен второй отдельный аккаунт.' })
            if (room.players.length >= room.settings.size) return send(409, { error: 'В комнате уже все игроки.' })
            if (account) room.accounts.set(player, account)
            savePlayerData(room, player, body)
            room.players.push(player)
            if (room.players.length === room.settings.size) startRoom(room)
          }
        } else {
          if (!room.players.includes(player)) return send(404, { error: 'Комната недоступна.' })
          if (action === 'leave') {
            if (room.players.length === room.settings.size) rooms.delete(code)
            else {
              room.players = room.players.filter(id => id !== player)
              room.playerData.delete(player)
              room.accounts.delete(player)
              if (!room.players.length) rooms.delete(code)
            }
            storage?.save(rooms)
            return send(200, view(room, player))
          }
          const actor = currentActor(room, player)
          if (room.local && body.seat !== room.players.indexOf(actor) + 1) return send(409, { error: 'Сначала передайте устройство следующему игроку.' })
          if(resolveCandidates&&action==='submit'&&(room.mode==='envelopes'||room.mode==='tournament')){
            const missing=readIds(body.ids,8).filter(id=>!byId.has(id))
            if(missing.length)for(const item of await resolveCandidates(missing))if(missing.includes(item.id)&&!hasGenre(item,'Adult')&&!/^(true|1)$/i.test(String(item.adult??'')))byId.set(item.id,item)
          }
          act(room, actor, action, body)
          if (room.practice) advancePractice(room, player)
        }
      }
      room.touched = Date.now()
      storage?.save(rooms)
      return send(200, view(room, player))
    } catch (error) {
      return send(409, { error: error instanceof Error && !(error instanceof SyntaxError) ? error.message : 'Действие недоступно.' })
    }
  }
}

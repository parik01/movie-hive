import type { CatalogSummary } from './app/cmps/views/film/view/local-catalog'

export type Vote = 'yes' | 'skip'
export type Taste = [filmId: number, strength: number][]
export type VoteDraw = (tastes: readonly Taste[], seen: ReadonlySet<number>) => CatalogSummary | undefined
export type RoomAction =
  | { type: 'join'; taste?: Taste }
  | { type: 'leave' }
  | { type: 'vote'; round: number; vote: Vote }
  | { type: 'restart'; round: number }

export interface RoomState {
  revision: number
  round: number
  players: number
  joined: boolean
  film: CatalogSummary | null
  myVote: Vote | null
  votes: number
  matched: boolean
}

export function createVoteRoom(draw: VoteDraw) {
  const seats = new Map<string, { lastSeen: number; taste: Taste }>()
  const ballots = new Map<string, Vote>()
  const seen = new Set<number>()
  let revision = Date.now()
  let round = 1
  let film: CatalogSummary | null = null
  let matched = false

  function nextRound() {
    const tastes = [...seats.values()].map(seat => seat.taste)
    film = seats.size === 2 ? draw(tastes, seen) ?? null : null
    if (film) seen.add(film.id)
    matched = false
    ballots.clear()
    round++
    revision++
  }

  function expireSeats() {
    const cutoff = Date.now() - 120_000
    let expired = false
    for (const [player, seat] of seats) {
      if (seat.lastSeen >= cutoff) continue
      seats.delete(player)
      expired = true
    }
    if (expired) {
      seen.clear()
      nextRound()
    }
  }

  function state(player: string): RoomState {
    expireSeats()
    const seat = seats.get(player)
    const joined = !!seat
    if (seat) seat.lastSeen = Date.now()
    return {
      revision, round, joined, players: seats.size,
      film: joined ? film : null, myVote: ballots.get(player) ?? null,
      votes: joined ? ballots.size : 0, matched: joined && matched,
    }
  }

  function act(player: string, action: RoomAction) {
    const current = state(player)
    if (action.type === 'join') {
      if (current.joined) return current
      if (seats.size === 2) throw new Error('В комнате уже два игрока.')
      seats.set(player, { lastSeen: Date.now(), taste: action.taste ?? [] })
      if (seats.size === 2) nextRound()
    } else if (action.type === 'leave') {
      if (seats.delete(player)) {
        seen.clear()
        nextRound()
      }
    } else if ('round' in action) {
      if (!current.joined || seats.size !== 2) throw new Error('Для игры нужны два участника.')
      if (action.round !== round) throw new Error('Раунд уже сменился.')
      if (action.type === 'vote') {
        if (!film || matched || ballots.has(player)) throw new Error('Голос в этом раунде уже недоступен.')
        ballots.set(player, action.vote)
        if (ballots.size === 2) {
          if ([...ballots.values()].every(vote => vote === 'yes')) matched = true
          else nextRound()
        }
      } else {
        if (film && !matched) throw new Error('Сначала завершите текущую игру.')
        if (!film) seen.clear()
        nextRound()
      }
    }
    revision++
    return state(player)
  }

  return { state, act }
}

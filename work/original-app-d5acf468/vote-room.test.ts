import { describe, expect, it } from 'vitest'
import { createVoteRoom } from './vote-room'

function twoPlayers() {
  const room = createVoteRoom((_tastes, seen) => {
    const id = [1, 2].find(candidate => !seen.has(candidate))
    return id ? { id, title: `Фильм ${id}` } : undefined
  })
  expect(room.act('first', { type: 'join' }).film).toBeNull()
  expect(room.act('second', { type: 'join' }).film?.id).toBe(1)
  return room
}

describe('local voting room', () => {
  it('waits for both votes even after a rejection, then draws a fresh film', () => {
    const room = twoPlayers()
    const state = room.state('first')
    room.act('first', { type: 'vote', vote: 'skip', round: state.round })
    expect(room.state('second')).toMatchObject({ film: { id: 1 }, votes: 1, myVote: null, matched: false })
    expect(() => room.act('first', { type: 'vote', vote: 'yes', round: state.round })).toThrow()
    room.act('second', { type: 'vote', vote: 'yes', round: state.round })
    expect(room.state('second')).toMatchObject({ film: { id: 2 }, votes: 0, matched: false })
    expect(() => room.act('second', { type: 'vote', vote: 'yes', round: state.round })).toThrow()
  })

  it('selects the same film for both players only after two yes votes', () => {
    const room = twoPlayers()
    const state = room.state('first')
    room.act('second', { type: 'vote', vote: 'yes', round: state.round })
    expect(room.state('first')).toMatchObject({ matched: false, votes: 1, myVote: null })
    room.act('first', { type: 'vote', vote: 'yes', round: state.round })
    for (const player of ['first', 'second']) {
      expect(room.state(player)).toMatchObject({ film: { id: 1 }, votes: 2, matched: true })
    }
    expect(() => room.act('third', { type: 'join' })).toThrow()
  })

  it('clears a pending round when someone leaves and keeps the remaining player', () => {
    const room = twoPlayers()
    const state = room.state('first')
    room.act('second', { type: 'leave' })
    expect(room.state('first')).toMatchObject({ players: 1, joined: true, film: null })
    room.act('third', { type: 'join' })
    expect(() => room.act('first', { type: 'vote', vote: 'skip', round: state.round })).toThrow()
  })

  it('does not repeat films after a match until the draw is exhausted', () => {
    const room = twoPlayers()
    const { round } = room.state('first')
    room.act('first', { type: 'vote', vote: 'yes', round })
    room.act('second', { type: 'vote', vote: 'yes', round })
    const second = room.act('first', { type: 'restart', round })
    expect(second.film?.id).toBe(2)
    room.act('first', { type: 'vote', vote: 'skip', round: second.round })
    const empty = room.act('second', { type: 'vote', vote: 'skip', round: second.round })
    expect(empty.film).toBeNull()
    expect(room.act('first', { type: 'restart', round: empty.round }).film?.id).toBe(1)
  })
})

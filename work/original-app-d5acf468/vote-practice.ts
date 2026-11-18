import { createVoteRoom, type RoomAction, type VoteDraw } from './vote-room'

export function createVotePractice(player: string, draw: VoteDraw) {
  const room = createVoteRoom(draw)
  const partner = 'practice-partner'

  function read() {
    const state = room.state(player)
    if (!state.joined) return state
    const other = room.state(partner)
    if (state.film && state.myVote && !state.matched && !other.myVote) {
      room.act(partner, { type: 'vote', vote: 'yes', round: state.round })
    }
    return room.state(player)
  }

  function act(action: RoomAction) {
    if (action.type === 'join') {
      room.act(player, action)
      room.act(partner, { type: 'join' })
      return room.state(player)
    }
    return room.act(player, action)
  }

  return { read, act }
}

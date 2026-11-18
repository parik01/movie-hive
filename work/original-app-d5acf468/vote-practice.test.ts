import { expect, test } from 'vitest'
import { createVotePractice } from './vote-practice'

const films = [1, 2].map(id => ({ id, title: `Фильм ${id}` }))

test('practice automatically draws, skips and matches with one human vote', () => {
  const game = createVotePractice('tester', (_tastes, seen) => films.find(film => !seen.has(film.id)))
  const first = game.act({ type: 'join', taste: [[1, 5]] })
  expect(first).toMatchObject({ joined: true, film: { id: 1 } })
  expect(game.act({ type: 'vote', vote: 'skip', round: first.round })).toMatchObject({ votes: 1, matched: false })
  const second = game.read()
  expect(second).toMatchObject({ film: { id: 2 }, votes: 0 })
  game.act({ type: 'vote', vote: 'yes', round: second.round })
  expect(game.read()).toMatchObject({ film: { id: 2 }, matched: true, votes: 2 })
})

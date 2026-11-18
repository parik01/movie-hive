import { expect, test } from 'vitest'
import { createVoteDraw } from './vote-recommendations'

const films = [
  { id: 1, title: 'First favorite', genres: 'Drama, Comedy' },
  { id: 2, title: 'Second favorite', genres: 'Drama, Action' },
  { id: 3, title: 'Shared genre', genres: 'Drama' },
  { id: 4, title: 'First taste', genres: 'Comedy' },
  { id: 5, title: 'Second taste', genres: 'Action' },
  { id: 6, title: 'Discovery', genres: 'Documentary' },
]

test('shared taste wins more often while discovery and cold starts stay possible', () => {
  const seen = new Set([1, 2])
  const tally = new Map<number, number>()
  for (let index = 0; index < 100; index++) {
    const draw = createVoteDraw(films, () => (index + 0.5) / 100)
    const film = draw([[[1, 5]], [[2, 5]]], seen)!
    tally.set(film.id, (tally.get(film.id) ?? 0) + 1)
  }
  expect(tally.get(3)).toBeGreaterThan(tally.get(4)!)
  expect(Math.abs(tally.get(4)! - tally.get(5)!)).toBeLessThanOrEqual(1)
  expect(tally.get(6)).toBeGreaterThan(0)
  expect(createVoteDraw(films, () => 0.99)([], seen)?.id).toBe(6)
  expect(createVoteDraw(films, () => 0)([], new Set(films.map(film => film.id)))).toBeUndefined()
})

import { expect, it } from 'vitest'
import { loadPersonNames, russianPersonName } from './person-name'
import { personNames } from './person-names-data'

it('shows known people in Russian and leaves the rest as they are', async () => {
  await loadPersonNames()
  expect(russianPersonName('Christopher Nolan')).toBe('Кристофер Нолан')
  expect(russianPersonName('Ken Watanabe')).toBe('Кэн Ватанабэ')
  expect(russianPersonName('Nobody Unknown')).toBe('Nobody Unknown')
})
it('keeps every entry a pair of an original and a Russian spelling', () => {
  for (const line of personNames.split('\n')) expect(line).toMatch(/^[^=]*[A-Za-z][^=]*=[А-ЯЁ][^=A-Za-z]*$/)
})

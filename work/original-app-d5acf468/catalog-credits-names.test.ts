import { expect, it } from 'vitest'
import { mergeCatalogCredits } from './catalog-credits'
import type { CatalogFilm } from './app/cmps/views/film/view/local-catalog'

it('uses the Latin spelling when the original name is in another script', () => {
  const merged = mergeCatalogCredits({ id: 1, title: 'Начало', cast: '' } as CatalogFilm, { cast: [{ name: 'Ken Watanabe', original_name: '渡辺謙' }, { name: 'Tom Hardy', original_name: 'Tom Hardy' }] })
  expect(merged.cast).toBe('Ken Watanabe|Tom Hardy')
})

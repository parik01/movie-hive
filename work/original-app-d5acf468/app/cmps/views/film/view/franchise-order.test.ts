import { describe, expect, it } from 'vitest'
import { indexedFilmIds, knownFilmSeriesFor, orderedFilmParts } from './franchise-order'

describe('confirmed franchise ordering', () => {
  it('includes Brand New Day in the Holland continuity without other reboots', () => {
    expect(knownFilmSeriesFor(969681)?.ids).toEqual([315635, 429617, 634649, 969681])
    expect(knownFilmSeriesFor(557)?.ids).toEqual([557, 558, 559])
    expect(knownFilmSeriesFor(1930)?.ids).toEqual([1930, 102382])
  })
  it('orders confirmed IDs, excludes unrelated candidates, deduplicates', () => {
    const items = [969681, 557, 634649, 315635, 429617, 315635].map(id => ({ id, title: String(id) }))
    expect(orderedFilmParts(items, knownFilmSeriesFor(969681)?.ids).map(item => item.id)).toEqual([315635, 429617, 634649, 969681])
  })
  it('sorts other collections by year then release date, putting unknown years last', () => {
    expect(orderedFilmParts([{ id: 1, title: 'Unknown' }, { id: 2, title: 'Second', release_year: 2020, release_date: '2020-09-01' }, { id: 3, title: 'First', release_year: 2020, release_date: '2020-01-01' }]).map(item => item.id)).toEqual([3, 2, 1])
  })
})


it('covers classic horror collections and newer sequels through the shared index', async () => {
  expect(await indexedFilmIds(377)).toContain(10014)
  expect(await indexedFilmIds(4488)).toContain(9725)
  expect(await indexedFilmIds(574475)).toEqual([9532, 9358, 9286, 19912, 55779, 574475])
  expect(await indexedFilmIds(1038392)).toEqual([138843, 259693, 423108, 1038392])
  expect(await indexedFilmIds(1159559)).not.toContain(26688)
  expect(await indexedFilmIds(1291595)).not.toContain(1224993)
  expect(await indexedFilmIds(2082)).toEqual([2082, 24150])
})

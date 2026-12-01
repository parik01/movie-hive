import { describe, expect, it } from 'vitest'
import { franchiseAchievementKey, loadFranchiseRegistry, indexedFilmIds, knownFilmSeriesFor, orderedFilmParts } from './franchise-order'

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

it('generates an achievement for every indexed franchise, not only explicit popular series', async () => {
  const registry = await loadFranchiseRegistry()
  expect(registry.length).toBeGreaterThan(1300)
  expect(new Set(registry.map(group => group.key)).size).toBe(registry.length)
  expect(registry.every(group => group.ids.length >= 2 && group.key === franchiseAchievementKey(group.ids))).toBe(true)
  expect(registry.find(group => group.ids.includes(120))?.ids).toEqual(expect.arrayContaining([120, 121, 122]))
  expect(registry.find(group => group.ids.includes(377))?.ids).toContain(10014)
  expect(registry.find(group => group.ids.includes(4488))?.ids).toContain(9725)
  expect(registry.find(group => group.ids.includes(76600))?.ids).toEqual([19995, 76600, 83533])
})


it('links both Space Jam movies in release order from either card', async () => {
  for(const id of [2300,379686]){
    expect(knownFilmSeriesFor(id)?.key).toBe('space-jam')
    expect(await indexedFilmIds(id)).toEqual([2300,379686])
  }
})


it('links every member of repaired film collections and generates one achievement per continuity', async () => {
  const expected = [[150540,1022789],[9806,260513],[109445,330457],[277834,1241982],[82690,404368],[76492,159824,400155,585083],[335797,438695],[328111,412117],[49519,529203],[136799,446893,901362],[295693,459151],[11836,228165,400160,991494],[629542,1175942],[335983,580489,912649],[293660,383498,533535],[75656,291805,425274],[19908,338967],[245891,324552,458156,603692],[454626,675353,939243],[438631,693134],[324857,569094],[585,62211],[329,330,331,135397,351286,507086,1234821]]
  const registry = await loadFranchiseRegistry()
  for (const ids of expected) {
    for (const id of ids) expect(await indexedFilmIds(id)).toEqual(ids)
    expect(registry.filter(group => group.ids.some(id => ids.includes(id)))).toEqual([expect.objectContaining({ ids })])
  }
  expect(await indexedFilmIds(245891)).not.toContain(541671)
  expect(await indexedFilmIds(10191)).not.toContain(638507)
  expect(await indexedFilmIds(425)).not.toContain(774825)
  expect(await indexedFilmIds(277834)).not.toContain(1108427)
})


it('restores additional exact film continuities without mixing spin-offs or remakes', async () => {
  const expected=[[402431,967941],[116149,346648,516729],[97,20526,533533],[98,558449],[9737,8961,38700,573435],[449443,604685],[447332,520763],[546554,661374,812583],[524047,840464],[302946,870028],[475557,889737],[4011,917496],[460465,931285],[848326,934632],[484247,974573],[615457,1007734],[760104,949423,1023922],[592834,1048241],[536554,1071585],[756999,1197137],[507089,1228246],[1771,100402,271110,822119],[1366,1367,1371,1374,1375,1246],[312221,480530,677179],[156022,345887,926393],[9659,8810,9355,76341],[620,2978,425909,967847],[420818,762509],[137106,280217],[675445,893723,1185806],[615453,980477],[502356,1226863],[533,929204]]
  for(const ids of expected) for(const id of ids) expect(await indexedFilmIds(id)).toEqual(ids)
  expect(await indexedFilmIds(447332)).not.toContain(762441)
  expect(await indexedFilmIds(76341)).not.toContain(786892)
  expect(await indexedFilmIds(137106)).not.toContain(324849)
  expect(await indexedFilmIds(312221)).not.toContain(1366)
})

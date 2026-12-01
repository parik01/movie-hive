import { afterEach, describe, expect, it, vi } from 'vitest'
import { episodesFromSeasonCounts, fetchProviderEpisodes, mergeEpisodeLists, mergeSeasonCounts, readSeasonCounts } from './episode-provider'
import { loadCatalogEpisodes } from './local-catalog'

afterEach(() => vi.unstubAllGlobals())

describe('series metadata completeness', () => {
  it('preserves longer verified season counts when a later import is incomplete', () => {
    expect(mergeSeasonCounts('[[1,12],[2,12],[3,12]]','[[1,10],[2,12]]')).toBe('[[1,12],[2,12],[3,12]]')
  })
  it('adds new seasons without inventing missing seasons or accepting invalid counts', () => {
    expect(mergeSeasonCounts('[[1,6]]','[[3,8],[0,5],[4,-1],[5,10001]]')).toBe('[[0,5],[1,6],[3,8]]')
    expect(readSeasonCounts('invalid')).toEqual([])
    expect(episodesFromSeasonCounts('[[2,2]]')).toEqual([{season:2,episode:1},{season:2,episode:2}])
  })
  it('deduplicates episode numbers and preserves metadata when a source lacks it', () => {
    expect(mergeEpisodeLists([{season:1,episode:1,name:'Pilot'}],[{season:2,episode:1},{season:1,episode:1,name:undefined,image:'poster'},{season:0,episode:1}])).toEqual([
      {season:0,episode:1},{season:1,episode:1,name:'Pilot',image:'poster'},{season:2,episode:1}
    ])
  })
  it('uses the verified TVmaze ID instead of interpreting an unrelated catalog ID', async () => {
    const mock=vi.fn(async (url:string) => new Response(JSON.stringify(url.endsWith('/seasons')
      ? [{number:1,premiereDate:'2006-01-01'}]
      : [{season:1,number:1,name:'Pilot'},{season:2,number:1,name:'Return'},{season:2,number:1},{season:0,number:1}])))
    vi.stubGlobal('fetch',mock)
    const result=await fetchProviderEpisodes(1000999999,'tt1234567',new AbortController().signal,161)
    expect(mock.mock.calls.every(([url])=>url.includes('/shows/161/'))).toBe(true)
    expect(result.map(({season,episode})=>[season,episode])).toEqual([[0,1],[1,1],[2,1]])
  })
  it('recovers additional seasons from a partial legacy API for any series', async () => {
    vi.stubGlobal('fetch',vi.fn(async (url:string) => {
      if(url.startsWith('/api/catalog/')) return new Response(JSON.stringify([{season:1,episode:1,name:'Pilot'}]),{headers:{'X-Movie-Hive-Catalog':'legacy-vps'}})
      return new Response(JSON.stringify(url.endsWith('/seasons') ? [] : [{season:1,number:1},{season:2,number:1,name:'Second'},{season:3,number:1,name:'Third'}]))
    }))
    const result=await loadCatalogEpisodes(1000999999,'tt1234567',new AbortController().signal,{tvmazeId:161})
    expect(result.map(({season,episode,name})=>[season,episode,name])).toEqual([[1,1,'Pilot'],[2,1,'Second'],[3,1,'Third']])
  })
  it('keeps all confirmed snapshot episodes when both network sources fail', async () => {
    vi.stubGlobal('fetch',vi.fn(async () => new Response('',{status:503})))
    const result=await loadCatalogEpisodes(1000999999,'tt1234567',new AbortController().signal,{seasonCounts:'[[1,3],[2,2]]',tvmazeId:161})
    expect(result).toHaveLength(5)
    expect(result.at(-1)).toEqual({season:2,episode:2})
  })
  it('does not turn a one-season anime episode total into extra seasons', async () => {
    const mock=vi.fn(async () => new Response(JSON.stringify([])))
    vi.stubGlobal('fetch',mock)
    const result=await loadCatalogEpisodes(-2000001,undefined,new AbortController().signal,{seasonCounts:'[[1,12],[2,12]]'})
    expect(result).toHaveLength(24)
    expect(mock).toHaveBeenCalledTimes(1)
  })
})


it('requests provider specials but does not invent numbers for unnumbered specials', async () => {
  const mock=vi.fn(async (url:string)=>new Response(JSON.stringify(url.endsWith('/seasons')?[]:[{season:0,number:1,name:'Special'},{season:1,number:null,name:'Unnumbered special'},{season:1,number:1,name:'Pilot'}])))
  vi.stubGlobal('fetch',mock)
  const result=await fetchProviderEpisodes(-1000713,undefined,new AbortController().signal,713)
  expect(mock.mock.calls.some(([url])=>url.endsWith('/episodes?specials=1'))).toBe(true)
  expect(result.map(({season,episode})=>[season,episode])).toEqual([[0,1],[1,1]])
})

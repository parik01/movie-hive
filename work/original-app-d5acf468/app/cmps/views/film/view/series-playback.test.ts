import { afterEach, describe, expect, it, vi } from 'vitest'
import { createNextPreparation, createSourceHealth, playbackQuery, validSegment } from './series-playback'
import { resolveStoryGroup, storyGroupFor } from './connected-stories'

afterEach(() => vi.unstubAllGlobals())
describe('episode preparation', () => {
  it('matches the exact film, season, episode and provider', async () => {
    const key = playbackQuery(42, 'a', { season: 2, episode: 3 })
    expect(key).toBe('/api/playback?id=42&provider=a&season=2&episode=3')
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ sources: [{ label: '720p', url: '/fixture.mp4' }] })))
    vi.stubGlobal('fetch', fetchMock)
    const next = createNextPreparation()
    next.prepare(key); next.prepare(key)
    const data = await next.take(key, new AbortController().signal)
    expect(data?.sources?.length).toBe(1)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(await next.take(key, new AbortController().signal)).toBeUndefined()
  })
  it('never reuses a preparation for another episode', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ sources: [{ label: '720p', url: '/fixture.mp4' }] }))))
    const next = createNextPreparation()
    next.prepare('/episode-one')
    expect(await next.take('/episode-two', new AbortController().signal)).toBeUndefined()
  })
  it('falls back to the server default until a source has succeeded', () => {
    const health = createSourceHealth()
    expect(health.preferred(['a','b'])).toBe('auto')
    health.record('b',true,1000)
    expect(health.preferred(['a','b'])).toBe('b')
    health.record('b',false); health.record('b',false)
    expect(health.preferred(['a','b'])).toBe('auto')
  })
  it('rejects missing, invalid and out of range chapter metadata', () => {
    expect(validSegment(undefined, 100, 20)).toBe(false)
    expect(validSegment({start:10,end:20},100,15)).toBe(true)
    expect(validSegment({start:10,end:200},100,15)).toBe(false)
    expect(validSegment({start:20,end:10},100,15)).toBe(false)
  })
})
describe('connected stories', () => {
  it('finds a cross-media group by exact IMDb id, never by similar name', async () => {
    expect(storyGroupFor({id:-10,imdb_id:'tt0903747'})?.key).toBe('breaking-bad')
    expect(storyGroupFor({id:-10,imdb_id:'tt9999999'})).toBeUndefined()
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify([
      [{id:-20,title:'Better Call Saul',imdb_id:'tt3032476',release_year:2015,tmdb_type:'tv'}],
      [{id:559969,title:'El Camino',imdb_id:'tt9243946',release_year:2019,tmdb_type:'movie'}],
    ]))))
    const result = await resolveStoryGroup({id:-10,title:'Breaking Bad',imdb_id:'tt0903747'},async()=>[],new AbortController().signal)
    expect(result?.items.map(item=>item.id)).toEqual([-20,559969])
    expect(result?.items[1].relation).toBe('Фильм-продолжение')
  })
})

import { playbackQualityTier, playbackQualityLabel } from './series-playback'
it('labels cropped widescreen streams without inventing resolution',()=>{
  expect(playbackQualityLabel(1920,800)).toBe('1080p (1920×800)')
  expect(playbackQualityLabel(1280,544)).toBe('720p (1280×544)')
  expect(playbackQualityLabel(1920,1080)).toBe('1080p')
  expect(playbackQualityLabel(0,800)).toBe('800p')
  expect(playbackQualityTier(1440,800)).toBe(800)
  expect(playbackQualityLabel(0,0,1500000)).toBe('1500 кбит/с')
})

import { createMovieReplyCache } from './series-playback'
it('reuses a verified lookup only for the same key and before expiry', () => {
  let now = 0
  const cache = createMovieReplyCache(() => now, 30_000)
  const key = JSON.stringify(['owner', playbackQuery(42, 'a')])
  const reply = { sources: [{ label: '720p', url: '/fixture.mp4' }], verifiedMovie: { id: 42, year: 2026 } }
  cache.set(key, { sources: reply.sources })
  expect(cache.get(key)).toBeUndefined()
  cache.set(key, reply)
  expect(cache.get(key)).toEqual(reply)
  expect(cache.get(JSON.stringify(['other', playbackQuery(42, 'a')]))).toBeUndefined()
  expect(cache.get(JSON.stringify(['owner', playbackQuery(43, 'a')]))).toBeUndefined()
  expect(cache.get(JSON.stringify(['owner', playbackQuery(42, 'b')]))).toBeUndefined()
  now = 30_000
  expect(cache.get(key)).toBeUndefined()
  cache.set(key, reply); cache.delete(key)
  expect(cache.get(key)).toBeUndefined()
})

import { seekThumbnailAt } from './series-playback'
it('shows only an explicit same-origin image for a known seek interval',()=>{
 const base='https://movie.example/film/42'
 const frames=[{start:0,end:10,url:'/thumbs/42.webp'},{start:10,end:20,url:'https://remote.example/wrong.jpg'}]
 expect(seekThumbnailAt(frames,5,base)).toBe('https://movie.example/thumbs/42.webp')
 expect(seekThumbnailAt(frames,15,base)).toBeUndefined()
 expect(seekThumbnailAt(frames,30,base)).toBeUndefined()
 expect(seekThumbnailAt(undefined,5,base)).toBeUndefined()
})

import { automaticStartupLevel, automaticStartupTarget } from './series-playback'
it('starts auto video in HD when practical without pinning adaptive quality',()=>{
 const levels=[240,360,720,1080,2160]
 expect(automaticStartupLevel(levels,automaticStartupTarget(false))).toBe(3)
 expect(automaticStartupLevel(levels,automaticStartupTarget(true))).toBe(2)
 expect(automaticStartupLevel(levels,automaticStartupTarget(false,{saveData:true}))).toBe(-1)
 expect(automaticStartupLevel(levels,automaticStartupTarget(false,{effectiveType:'3g'}))).toBe(-1)
 expect(automaticStartupTarget(false,{downlink:2.5})).toBe(480)
 expect(automaticStartupTarget(false,{downlink:4})).toBe(720)
 expect(automaticStartupLevel([2160],1080)).toBe(-1)
 expect(automaticStartupLevel([240,360],1080)).toBe(1)
})

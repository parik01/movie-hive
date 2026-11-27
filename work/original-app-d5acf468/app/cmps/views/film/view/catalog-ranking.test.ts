import { describe, expect, it } from 'vitest'
import { compareByPopularity, compareByRating, ratingOrderScore } from './catalog-ranking'
import { historicalSeriesAdditions } from './catalog-additions'
import { cinemaUniverseFor } from './cinema-universes'
import { storyGroupFor } from './connected-stories'

describe('historical catalog recovery', () => {
  it('does not rank a handful of perfect votes above a well-established series', () => {
    const cult = { id:1,title:'Established',vote_average:8.9,vote_count:10000,popularity:40 }
    const tiny = { id:2,title:'New',vote_average:10,vote_count:3,popularity:60 }
    expect([tiny,cult].sort(compareByRating)[0].id).toBe(1)
    expect([tiny,cult].sort(compareByPopularity)[0].id).toBe(1)
    expect(ratingOrderScore({id:3,title:'Unrated'})).toBe(0)
  })
  it('keeps unique, canonical IDs and both language titles', () => {
    expect(historicalSeriesAdditions.length).toBeGreaterThanOrEqual(15)
    expect(new Set(historicalSeriesAdditions.map(f=>f.id)).size).toBe(historicalSeriesAdditions.length)
    for(const f of historicalSeriesAdditions){
      expect(f.id).toBe(1000000000+Number(f.tmdb_id))
      expect(f.title).toMatch(/[А-Яа-яЁё]/)
      expect(f.original_title).toBeTruthy()
      expect(f.imdb_id).toMatch(/^tt\d+$/)
    }
  })
  it('recognizes real catalog IDs in both Westeros and MCU', () => {
    expect(cinemaUniverseFor(1000094997,undefined,'tv')?.key).toBe('westeros')
    expect(cinemaUniverseFor(-1000082,undefined,'tv')?.key).toBe('westeros')
    expect(cinemaUniverseFor(1000224372,undefined,'tv')?.key).toBe('westeros')
    expect(cinemaUniverseFor(1000085271,undefined,'tv')?.key).toBe('mcu')
    expect(storyGroupFor({id:1000085271})?.key).toBe('wandavision-trilogy')
  })
})

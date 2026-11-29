import { describe, expect, it } from 'vitest'
import { compareByPopularity, compareByRating, ratingOrderScore, rankDiscoveryGroup, compareCurrentPopularity } from './catalog-ranking'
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

it('prioritizes current releases without forcing classic films into the default catalog',()=>{
  const entries=[
    {id:1,title:'Classic movie',vote_count:18000,vote_average:8.6,release_date:'1999-01-01',popularity:40},
    {id:2,title:'Classic show',vote_count:12000,vote_average:8.8,release_date:'2008-01-01',popularity:35},
    {id:3,title:'New show',vote_count:250,vote_average:9,release_date:'2026-09-01',popularity:100},
    {id:4,title:'Classic movie 2',vote_count:9000,vote_average:8.1,release_date:'2000-01-01',popularity:20},
  ]
  expect(rankDiscoveryGroup(entries,new Date('2026-11-27')).map(f=>f.id)[0]).toBe(3)
})

it('prioritizes current audience interest over lifetime votes in popular sort',()=>{
  const now=new Date('2026-11-27')
  const classic={id:1,title:'Classic',release_year:1999,vote_count:30000,popularity:40}
  const current={id:2,title:'Current hit',release_year:2026,release_date:'2026-10-01',vote_count:500,popularity:80}
  const unknown={id:3,title:'Unknown',release_year:2026,release_date:'2026-11-26',vote_count:0,popularity:0}
  expect([classic,unknown,current].sort((a,b)=>compareCurrentPopularity(a,b,now)).map(f=>f.id)).toEqual([2,1,3])
  expect([current,classic].sort(compareByPopularity)[0].id).toBe(1)
})

it('keeps major near-term releases ahead of obscure titles and old classics',()=>{
  const now=new Date('2026-11-29T12:00:00Z')
  const classic={id:11,title:'Classic',release_year:1994,release_date:'1994-09-01',vote_count:30000,popularity:50}
  const hit={id:12,title:'Recent hit',release_year:2026,release_date:'2026-10-01',vote_count:800,popularity:75}
  const unknown={id:13,title:'Unknown',release_year:2026,release_date:'2026-11-28',vote_count:12,popularity:5}
  const future={id:14,title:'Upcoming',release_year:2026,release_date:'2026-12-18',vote_count:5000,popularity:500}
  const ranked=rankDiscoveryGroup([unknown,future,classic,hit],now)
  expect(ranked.slice(0,2).map(f=>f.id).sort()).toEqual([12,14])
  expect(ranked.slice(2).map(f=>f.id)).toEqual([13,11])
})

it('does not insert an old blockbuster ahead of an established recent franchise release',()=>{
  const now=new Date('2026-11-29T12:00:00Z')
  const old={id:157336,title:'Интерстеллар',release_year:2014,vote_count:32571,popularity:1000}
  const latest={id:1300968,title:'Голодные игры: Рассвет жатвы',release_year:2026,release_date:'2026-11-18',vote_count:255,popularity:30}
  const obscure={id:99,title:'Unknown',release_year:2026,release_date:'2026-11-28',vote_count:12,popularity:1}
  expect(rankDiscoveryGroup([old,obscure,latest],now).map(f=>f.id)).toEqual([1300968,99,157336])
  expect([old,latest].sort((a,b)=>compareCurrentPopularity(a,b,now))[0].id).toBe(1300968)
})

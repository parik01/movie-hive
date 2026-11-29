import { describe, expect, it } from 'vitest'
import { buildTaste, rankTasteCandidates } from './taste-recommendations'
import type { FilmEntry } from '@/store/library'
import type { CatalogSummary } from '../views/film/view/local-catalog'

describe('personal recommendations', () => {
  const films: Record<string, FilmEntry> = {
    '1': { favorite: true, details: { kind: 'movie', genres: 'Drama, Crime, Drama' } },
    '2': { rating: 4, details: { kind: 'movie', genres: 'Drama, Mystery' } },
    '3': { rating: 1, details: { kind: 'tv', genres: 'Horror' } },
    '4': { watchlist: true },
  }
  const item = (id: number, genres: string, vote_average = 7): CatalogSummary => ({ id, title: String(id), genres, vote_average })
  it('weights favorites and positive ratings without duplicate genres', () => {
    expect(buildTaste(films)).toMatchObject({ kind: 'movie', genres: [['Drama', 8], ['Crime', 5], ['Mystery', 3]], disliked: [['Horror',2]] })
  })
  it('excludes known titles, adult content and unmatched genres, deduplicates and ranks', () => {
    const items = [item(1, 'Drama'), item(4, 'Drama'), item(5, 'Horror'), item(6, 'Drama, Crime'),
      item(7, 'Drama, Adult'), item(8, 'Drama', 9), item(8, 'Drama', 9), item(9, 'Crime')]
    expect(rankTasteCandidates(items, films, buildTaste(films)).map(i => i.id)).toEqual([6, 8, 9])
  })
  it('does not invent preferences for an empty library', () => {
    expect(buildTaste({}).genres).toEqual([])
    expect(rankTasteCandidates([item(1, 'Drama')], {}, buildTaste({}))).toEqual([])
  })
})

it('learns directors, actors and negative ratings',()=>{const library:Record<string,FilmEntry>={'1':{favorite:true,details:{kind:'movie',genres:'Drama',cast:'Actor A',director:'Director A'}},'2':{rating:1,details:{kind:'movie',genres:'Horror'}}};const taste=buildTaste(library);expect(rankTasteCandidates([{id:3,title:'Match',director:'Director A',genres:'Drama'},{id:4,title:'Other',genres:'Drama, Horror'}],library,taste).map(x=>x.id)).toEqual([3,4])})

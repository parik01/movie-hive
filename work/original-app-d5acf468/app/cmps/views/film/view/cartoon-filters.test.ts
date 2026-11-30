import { describe,it,expect } from 'vitest'
import {cartoonTags} from './cartoon-filters'
describe('animation categories',()=>{
  it('matches studio by exact title and year, not franchise substring',()=>{
    expect(cartoonTags({id:1,title:'Toy Story',kind:'cartoon',release_year:1995})).toContain('studio:pixar')
    expect(cartoonTags({id:2,title:'Toy Story 999',kind:'cartoon',release_year:1995})).not.toContain('studio:pixar')
  })
  it('keeps genres and channels separate and omits new releases from childhood',()=>{
    const tags=cartoonTags({id:1,title:'Аватар',imdb_id:'tt0417299',kind:'cartoon',release_year:2005,genres:'Adventure, Fantasy'})
    expect(tags).toContain('channel:nick')
    expect(tags).toContain('genre:cg-adventure')
    expect(tags).toContain('classic:childhood')
    expect(cartoonTags({id:1,title:'Toy Story 5',kind:'cartoon',release_year:2026})).not.toContain('classic:childhood')
    expect(cartoonTags({id:1,title:'Avatar',kind:'movie',release_year:2009}).size).toBe(0)
  })
})

it('recognizes verified provider records and animation-specific themes',()=>{
  const tags=cartoonTags({id:1,tvmaze_id:38199,title:'Фиксики',kind:'cartoon',release_year:2010})
  expect(tags).toContain('genre:cg-tech')
  expect(tags).toContain('genre:cg-learning')
  expect(tags).toContain('classic:childhood')
})

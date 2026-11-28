import {describe,it,expect} from 'vitest'
import {renderHook} from '@testing-library/react'
import {wikipediaSummaryEndpoint,posterCandidates,usePosterRecovery} from './poster-recovery'
describe('poster recovery',()=>{
  it('accepts only actual secure Wikipedia article URLs',()=>{
    expect(wikipediaSummaryEndpoint('https://ru.wikipedia.org/wiki/Film')).toBe('https://ru.wikipedia.org/api/rest_v1/page/summary/Film')
    for(const url of ['https://wikipedia.org.evil.test/wiki/Film','http://ru.wikipedia.org/wiki/Film','https://ru.wikipedia.org/other','https://ru.wikipedia.org/wiki/'])expect(wikipediaSummaryEndpoint(url)).toBeUndefined()
  })
  it('does not use movie replacement IDs for TV shows',async()=>{
    const film={tmdbId:27,providerTmdbId:27,mediaType:'tv' as const,wikipediaSource:''}
    expect(await posterCandidates(film,'',new Set(),false,new AbortController().signal)).toBeUndefined()
  })
})

it('handles an unselected or unloaded film without crashing',()=>{
  const {result}=renderHook(()=>usePosterRecovery(undefined,'',true))
  expect(result.current.poster).toBe('')
  expect(result.current.broken).toBe(false)
})

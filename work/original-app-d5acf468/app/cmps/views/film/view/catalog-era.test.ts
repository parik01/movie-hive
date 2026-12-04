import { afterEach, expect, it, vi } from 'vitest'
import { loadCatalogPage } from './local-catalog'
import { legacyArchivedMovieIds, ERA_POLICY, publicMovieVisible, publicRussianAudioVisible, publicAnimationVisible } from './catalog-era'
afterEach(() => vi.unstubAllGlobals())
it('uses complete filtered pages from legacy VPS and restores GET when server policy is available', async () => {
  const filters = { query: '', kind: 'movie', genre: '', actor: '', director: '', pageNumber: 1 }
  const archived = { id: 5698, title: 'Old film', kind: 'movie', release_year: 1903 }
  const kept = { id: 775, title: 'Classic', kind: 'movie', release_year: 1902 }
  let updated = false
  const mock = vi.fn(async (_url: string, options?: RequestInit) => {
    const excluded: number[] = options?.body ? JSON.parse(String(options.body)) : []
    const items = [archived, kept].filter(item => !excluded.includes(item.id) && (!updated || item.id !== archived.id))
    return new Response(JSON.stringify({ items, total: items.length, allTotal: updated ? 1 : 50, page: 1, genres: [], ...(updated && { eraPolicy: ERA_POLICY }) }))
  })
  vi.stubGlobal('fetch', mock)
  expect((await loadCatalogPage(filters)).items).toEqual([kept])
  expect(mock).toHaveBeenCalledTimes(2)
  expect(JSON.parse(String(mock.mock.calls[1][1]?.body))).toEqual(legacyArchivedMovieIds)
  updated = true
  await loadCatalogPage(filters)
  await loadCatalogPage(filters)
  expect(mock.mock.calls.at(-1)?.[1]?.method).toBeUndefined()
})

it('filters the movie category without reducing series coverage',()=>{
  const base={id:42,kind:'movie',title:'Фильм',release_year:2020,vote_count:150}
  expect(publicMovieVisible(base)).toBe(true)
  expect(publicMovieVisible({...base,vote_count:149})).toBe(false)
  expect(publicMovieVisible({...base,release_year:1969,vote_count:20000})).toBe(false)
  expect(publicMovieVisible({...base,id:539,release_year:1960,vote_count:20000})).toBe(true)
  expect(publicMovieVisible({...base,release_year:1975,vote_count:1999})).toBe(false)
  expect(publicMovieVisible({...base,release_year:1975,vote_count:2000})).toBe(true)
  expect(publicMovieVisible({...base,genres:'Documentary',vote_count:299})).toBe(false)
  expect(publicMovieVisible({...base,genres:'Documentary',vote_count:300})).toBe(true)
  expect(publicMovieVisible({...base,title:'English only',vote_count:499})).toBe(false)
  expect(publicMovieVisible({...base,title:'English only',vote_count:500})).toBe(true)
  expect(publicMovieVisible({...base,vote_count:undefined})).toBe(false)
  expect(publicMovieVisible({...base,kind:'tv',vote_count:1,release_year:1960})).toBe(true)
})

it('hides films with known missing Russian audio, preserves Russian originals and unknown records',()=>{
  const film={id:42,kind:'movie',tmdb_type:'movie',title:'Фильм',release_year:2020,vote_count:500,original_language:'en'}
  expect(publicMovieVisible({...film,russian_audio_status:'unavailable'})).toBe(false)
  expect(publicMovieVisible({...film,russian_audio_status:'unavailable',editorial_classic:1})).toBe(false)
  expect(publicMovieVisible({...film,russian_audio_status:'unavailable',original_language:'ru'})).toBe(true)
  expect(publicMovieVisible({...film,russian_audio_status:'available'})).toBe(true)
  expect(publicMovieVisible(film)).toBe(true)
  expect(publicMovieVisible({...film,kind:'cartoon',playback_quarantined:1})).toBe(false)
  expect(publicRussianAudioVisible({...film,kind:'anime',tmdb_type:'movie',russian_audio_status:'unavailable'})).toBe(false)
  expect(publicRussianAudioVisible({...film,kind:'tv',tmdb_type:'tv',russian_audio_status:'unavailable'})).toBe(true)
})

it('archives experimental shorts and hybrid misclassifications without losing known animation',()=>{
  const base={id:42,kind:'cartoon',tmdb_type:'movie',title:'Мультфильм',release_year:2011,genres:'Animation, Comedy',runtime:90,vote_count:250}
  for (const id of [72478,13535,19035]) expect(publicMovieVisible({...base,id})).toBe(false)
  expect(publicMovieVisible({...base,kind:'movie',imdb_id:'tt1808454'})).toBe(false)
  expect(publicAnimationVisible({...base,runtime:6,overview:'An experimental short film and music video'})).toBe(false)
  expect(publicAnimationVisible({...base,runtime:12,vote_count:20})).toBe(false)
  expect(publicAnimationVisible({...base,vote_count:undefined})).toBe(false)
  expect(publicAnimationVisible(base)).toBe(true)
  expect(publicAnimationVisible({...base,runtime:6,vote_count:800,genres:'Animation, Family'})).toBe(true)
  expect(publicAnimationVisible({...base,id:399106,runtime:6,vote_count:undefined})).toBe(true)
  expect(publicAnimationVisible({...base,id:14518,runtime:32,vote_count:undefined})).toBe(true)
  expect(publicAnimationVisible({...base,release_year:1969,title:'Винни-Пух',runtime:10,vote_count:undefined})).toBe(true)
  expect(publicAnimationVisible({...base,tmdb_type:'tv',runtime:11,vote_count:undefined})).toBe(true)
})

it('keeps actual animated specials even with few votes or a short runtime, but not experimental clips',()=>{
  const base={id:42,kind:'cartoon',tmdb_type:'movie',title:'Мультфильм',release_year:2025,genres:'Animation, Comedy',runtime:22,vote_count:10}
  expect(publicAnimationVisible({...base,id:1788735})).toBe(true)
  expect(publicAnimationVisible({...base,keywords:'television special'})).toBe(true)
  expect(publicAnimationVisible({...base,title:'Рождественский спецвыпуск'})).toBe(true)
  expect(publicAnimationVisible({...base,keywords:'tv special, music video'})).toBe(false)
  expect(publicAnimationVisible({...base,keywords:'tv special',overview:'An experimental short film'})).toBe(false)
  expect(publicAnimationVisible({...base,id:13535,keywords:'tv special'})).toBe(false)
})

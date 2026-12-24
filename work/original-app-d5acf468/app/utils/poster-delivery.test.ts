import {expect,it} from 'vitest'
import {sitePosterUrl,directPosterUrl} from './poster-delivery'
import {posterUrl} from './film-presentation'
import {catalogPosterAttributes} from '@/cmps/workspace/catalog-prefetch'
it('routes public TMDB poster and backdrop paths through the same site, preserving image identity',()=>{
  expect(posterUrl({poster:'/abc.jpg'})).toBe('/poster-image/w300_and_h450_bestv2/abc.jpg')
  expect(posterUrl({poster:'/abc.jpg',posterUrl:'https://image.tmdb.org/t/p/w500/cde.jpg'})).toBe('/poster-image/w500/cde.jpg')
  expect(sitePosterUrl('https://media.tmdb.org/t/p/original/abc.png')).toBe('/poster-image/w780/abc.png')
  expect(sitePosterUrl('https://image.tmdb.org/t/p/w1280/abc.jpg')).toBe('/poster-image/w1280/abc.jpg')
  expect(directPosterUrl('/poster-image/w342/abc.jpg')).toBe('https://image.tmdb.org/t/p/w342/abc.jpg')
})
it('does not turn arbitrary hosts, paths or query strings into proxy requests',()=>{
  for(const url of ['https://example.com/t/p/w500/abc.jpg','https://image.tmdb.org.example.com/t/p/w500/abc.jpg','https://image.tmdb.org/t/p/w500/abc.jpg?x=1','https://image.tmdb.org/t/p/w500/../abc.jpg'])expect(sitePosterUrl(url)).toBe(url)
  expect(directPosterUrl('/poster-image/w500/../abc.jpg')).toBeUndefined()
})
it('keeps the existing responsive small images for the new proxy path',()=>{
  const attrs=catalogPosterAttributes('/poster-image/w300_and_h450_bestv2/abc.jpg',true)
  expect(attrs.srcSet).toBe('/poster-image/w185/abc.jpg 185w, /poster-image/w342/abc.jpg 342w')
})

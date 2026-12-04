import {expect,it} from 'vitest'
import {remapLibraryAliases} from './library-identities'
import {emptyLibrary} from './library'
it('restores old favorite marks, ratings, history and collection covers on the canonical card',()=>{
  const data={...emptyLibrary(),films:{129:{favorite:true,watched:true,rating:5,details:{id:129,imdb_id:'tt0245429',tmdb_type:'movie'},watchDays:{'2026-12-01':{movie:true as const}}}},collections:[{id:'one',name:'Favorites',films:[129],coverId:129}]}
  const aliases={129:{id:-2000199,type:'movie',targetImdb:'tt0245429',providerId:129}}
  const fixed=remapLibraryAliases(data,aliases)
  expect(fixed.films[129]).toBeUndefined();expect(fixed.films[-2000199]).toMatchObject({favorite:true,watched:true,rating:5,details:{id:-2000199}})
  expect(fixed.collections[0].films).toEqual([-2000199]);expect(fixed.collections[0].coverId).toBe(-2000199)
  expect(remapLibraryAliases(fixed,aliases)).toBe(fixed)
})
it('does not overwrite explicit canonical unfavorites or merge conflicting identities',()=>{
  const data={...emptyLibrary(),films:{129:{favorite:true,details:{id:129,imdb_id:'tt0245429'}},[-2000199]:{favorite:false}}}
  const aliases={129:{id:-2000199,type:'movie',targetImdb:'tt0245429'}}
  expect(remapLibraryAliases(data,aliases).films[-2000199].favorite).toBe(false)
  expect(remapLibraryAliases(data,{129:{id:-2000199,type:'movie',targetImdb:'tt9999999'}})).toBe(data)
})

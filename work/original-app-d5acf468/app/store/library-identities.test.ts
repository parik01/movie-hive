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
it('remaps a reviewed false-series alias only when saved IMDb and source type agree',()=>{
 const data={...emptyLibrary(),films:{[-1055261]:{rating:4,watched:true,details:{id:-1055261,imdb_id:'tt7846844',tmdb_type:'tv',kind:'tv'},watchDays:{'2026-12-01':{movie:true as const}}}},collections:[{id:'one',name:'Favorites',films:[-1055261],coverId:-1055261}]}
 const aliases={[-1055261]:{id:497582,type:'movie',kind:'movie',sourceType:'tv',sourceImdb:'tt7846844',targetImdb:'tt7846844',providerId:497582}}
 const updated=remapLibraryAliases(data,aliases)
 expect(updated.films[497582]).toMatchObject({rating:4,watched:true,details:{id:497582,tmdb_type:'movie',kind:'movie'}})
 expect(updated.collections[0].films).toEqual([497582]);expect(updated.films[-1055261]).toBeUndefined()
 expect(remapLibraryAliases({...data,films:{[-1055261]:{rating:4,details:{id:-1055261,tmdb_type:'tv'}}}},aliases).films[-1055261]).toBeDefined()
})
it('leaves both saved records intact if a reviewed cross-type pair has conflicting personal marks',()=>{
 const data={...emptyLibrary(),films:{[-1055261]:{rating:4,details:{id:-1055261,imdb_id:'tt7846844',tmdb_type:'tv'}},497582:{rating:2,details:{id:497582,imdb_id:'tt7846844',tmdb_type:'movie'}}}}
 const aliases={[-1055261]:{id:497582,type:'movie',kind:'movie',sourceType:'tv',sourceImdb:'tt7846844',targetImdb:'tt7846844'}}
 expect(remapLibraryAliases(data,aliases)).toBe(data)
})

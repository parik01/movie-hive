import {expect,it} from 'vitest'
import {cinemaUniverseFor, matchesCinemaUniverse,cinemaWorldRelation} from './cinema-universes'
import {knownSeasonCounts,episodesFromSeasonCounts} from './episode-provider'
it('connects the released Middle-earth adaptations without treating them as one sequential film series',()=>{
 const group=cinemaUniverseFor(-1033352,'tt7631058','tv',undefined,33352)!
 expect(group.key).toBe('middle-earth')
 for(const id of [120,121,122,123,49051,57158,122917,839033]){
   expect(cinemaUniverseFor(id,undefined,'movie')?.key).toBe(group.key)
   expect(matchesCinemaUniverse(group,id,undefined,'movie')).toBe(true)
 }
 expect(cinemaUniverseFor(456789,'tt7631058','tv')?.key).toBe(group.key)
 expect(cinemaWorldRelation('tt7631058')).toContain('отдельная экранизация')
 expect(episodesFromSeasonCounts(knownSeasonCounts(-1033352,'tt7631058'))).toHaveLength(24)
})

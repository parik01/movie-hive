import {expect,it} from 'vitest'
import {publicFirstPageKey} from '../../api/catalog-preview'
const key=(q:string,method='GET',route='')=>publicFirstPageKey(new URLSearchParams(q),method,route)
it('serves only exact default public first pages from the build-time index',()=>{
 expect(key('kind=movie&page=1&sort=default&q=&genre=&actor=&director=&decade=&minRating=')).toBe('movie:default')
 for(const q of ['kind=movie&page=2','kind=movie&selection=personal','kind=movie&q=Мумия','kind=cartoon&cartoonChannel=jetix','kind=tv&minRating=8','kind=movie&kind=tv','kind=movie&genres=Drama','kind=movie&adult=1'])expect(key(q)).toBeUndefined()
 expect(key('kind=movie','POST')).toBeUndefined();expect(key('kind=movie','GET','item')).toBeUndefined()
})

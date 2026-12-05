import {expect,it} from 'vitest'
import {calendarIntensity} from './profile-calendar'
it('uses monotonic fixed activity levels independent of other days',()=>{
 expect([0,1,2,3,4,6,7,20].map(calendarIntensity)).toEqual([0,1,2,2,3,3,4,4])
})

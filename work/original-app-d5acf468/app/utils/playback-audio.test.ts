import { expect, it } from 'vitest'
import { isRussianDub, isTheaterAudio, isRejectedRelease } from './playback-audio'
it('rejects cinema audio even when labelled Russian dubbing',()=>{
 for(const label of ['Дубляж (звук из кинотеатра)','Русский дубляж HDTS','Дубляж звук с экрана','Дубляж — записано в кинотеатре','Cinema audio','HDTC']){
  expect(isTheaterAudio(label)).toBe(true)
  expect(isRejectedRelease(label)).toBe(true)
  expect(isRussianDub(label,'ru')).toBe(false)
 }
 expect(isRussianDub('Дубляж','ru')).toBe(true)
 expect(isTheaterAudio('Дубляж WEB-DL')).toBe(false)
})

import { expect, it } from 'vitest'
import { isRussianDub, isTheaterAudio, isRejectedRelease, isForeignAudio, isRussianAudio, selectAudioTrack } from './playback-audio'
it('rejects cinema audio even when labelled Russian dubbing',()=>{
 for(const label of ['Дубляж (звук из кинотеатра)','Русский дубляж HDTS','Дубляж звук с экрана','Дубляж — записано в кинотеатре','Cinema audio','HDTC']){
  expect(isTheaterAudio(label)).toBe(true)
  expect(isRejectedRelease(label)).toBe(true)
  expect(isRussianDub(label,'ru')).toBe(false)
 }
 expect(isRussianDub('Дубляж','ru')).toBe(true)
 expect(isTheaterAudio('Дубляж WEB-DL')).toBe(false)
})

it('recognizes Azerbaijani labels and language codes', () => {
  for (const label of ['Azərbaycan dili', 'Azeri', 'Азербайджанский', 'az-AZ']) {
    expect(isForeignAudio(label)).toBe(true)
    expect(isRejectedRelease(label)).toBe(true)
  }
  expect(isForeignAudio('Дубляж', 'azj')).toBe(true)
  expect(isRussianAudio('Русский', 'az')).toBe(false)
})
it('prefers Russian audio over a remembered foreign track in dub mode', () => {
  const az = { index: 0, label: 'Azərbaycan dili', language: 'az', dubbed: false, theaterAudio: false }
  const ru = { index: 1, label: 'Русский дубляж', language: 'ru', dubbed: true, theaterAudio: false }
  expect(selectAudioTrack([az, ru], 0, 'dub', az)).toEqual(ru)
  expect(selectAudioTrack([az, ru], 0, 'last', az)).toEqual(az)
  expect(selectAudioTrack([az], 0, 'dub')).toEqual(az)
})

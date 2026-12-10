// @vitest-environment node
import { expect,it } from 'vitest'
import { matchesEpisode,eligibleVideo } from '../../api/youtube-episode'
const title='Totally Spies! Сезон 1 Эпизод 1 - Люблю музыканта | ПОЛНАЯ СЕРИЯ В HD!'
const channel='UCpRCUAfOMcVkZndsT60TWzA'
const video={id:'abcdefghijk',snippet:{channelId:channel,title},status:{embeddable:true,privacyStatus:'public'},contentDetails:{duration:'PT21M21S'}}
it('matches an exact numbered full episode, not another episode or compilation',()=>{
  expect(matchesEpisode(title,1,1)).toBe(true)
  expect(matchesEpisode(title,1,2)).toBe(false)
  expect(matchesEpisode(title.replace('Эпизод 1','Эпизод 1-3'),1,1)).toBe(false)
  expect(matchesEpisode(title.replace('Эпизод 1','Эпизод 11'),1,1)).toBe(false)
  expect(matchesEpisode(title.replace('ПОЛНАЯ СЕРИЯ','Трейлер'),1,1)).toBe(false)
})
it('only returns public embeddable full-length videos from the configured channel',()=>{
  expect(eligibleVideo(video,channel,1,1)).toBe(true)
  expect(eligibleVideo({...video,status:{embeddable:false,privacyStatus:'public'}},channel,1,1)).toBe(false)
  expect(eligibleVideo({...video,contentDetails:{duration:'PT2M'}},channel,1,1)).toBe(false)
  expect(eligibleVideo(video,'other-channel',1,1)).toBe(false)
})

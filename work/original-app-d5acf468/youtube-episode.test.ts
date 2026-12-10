// @vitest-environment node
import { expect,it } from 'vitest'
import { matchesEpisode,eligibleVideo,candidateVideo,episodeNumbers } from '../../api/youtube-episode'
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

it('recognizes Russian and compact episode numbering',()=>{
  expect(episodeNumbers('Лагерь Лазло 1 сезон 2 серия')).toEqual([1,2])
  expect(episodeNumbers('Camp Lazlo S01E02')).toEqual([1,2])
  expect(episodeNumbers('Camp Lazlo S01E02-05')).toBeUndefined()
})
it('matches other cartoons without requiring a preconfigured channel',()=>{
  const sample={...video,snippet:{channelId:'different',title:'Лагерь Лазло 1 сезон 2 серия',channelTitle:'Cartoons',defaultAudioLanguage:'ru'},contentDetails:{duration:'PT11M'}}
  expect(candidateVideo(sample,['Лагерь Лазло','Camp Lazlo'],1,2,'',11)?.videoId).toBe(video.id)
  expect(candidateVideo(sample,['Лагерь Лазло'],1,3,'',11)).toBeUndefined()
  expect(candidateVideo(sample,['Другой мультфильм'],1,2,'',11)).toBeUndefined()
  expect(candidateVideo(sample,['Лагерь Лазло'],1,2,'',22)).toBeUndefined()
  expect(candidateVideo({...sample,snippet:{...sample.snippet,defaultAudioLanguage:'en'}},['Лагерь Лазло'],1,2,'',11)).toBeUndefined()
  expect(candidateVideo({...sample,snippet:{...sample.snippet,title:'Лагерь Лазло 1 сезон 2 серия сборник'}},['Лагерь Лазло'],1,2,'',11)).toBeUndefined()
})

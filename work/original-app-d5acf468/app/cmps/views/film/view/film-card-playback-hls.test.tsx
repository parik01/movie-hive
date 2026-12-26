import {cleanup,fireEvent,render,screen} from '@testing-library/react'
import {afterEach,expect,it,vi} from 'vitest'
import {Film} from '@/vf/utils/films'
import {FilmCardPlayback} from './film-card-playback'

const mocks=vi.hoisted(()=>({instances:[] as any[]}))
vi.mock('./player-chrome',()=>({PlayerChrome:({children}:any)=><div>{children}</div>}))
vi.mock('hls.js',()=>{
 class HlsFixture{
  static isSupported(){return true}
  static Events={AUDIO_TRACKS_UPDATED:'tracks',AUDIO_TRACK_SWITCHED:'switch',MANIFEST_PARSED:'manifest',ERROR:'error'}
  static ErrorTypes={NETWORK_ERROR:'network',MEDIA_ERROR:'media'}
  levels=[{width:426,height:240,bitrate:250000},{width:1280,height:720,bitrate:1600000},{width:1920,height:1080,bitrate:3200000}]
  audioTracks=[{name:'English',lang:'en'},{name:'Дубляж',lang:'und'}]
  audioTrack=0;startLevel=-1;loadLevel=-1
  events=new Map<string,()=>void>();startLoad=vi.fn();destroy=vi.fn();stopLoad=vi.fn()
  constructor(public config:unknown){mocks.instances.push(this)}
  on(name:string,listener:()=>void){this.events.set(name,listener)}
  loadSource(){queueMicrotask(()=>this.events.get('manifest')?.())}
  attachMedia(){}
 }
 return {default:HlsFixture}
})
afterEach(()=>{cleanup();vi.unstubAllGlobals();vi.restoreAllMocks();mocks.instances.length=0;localStorage.clear()})
it('configures initial video quality and Russian audio before starting synthetic HLS loading',async()=>{
 localStorage.setItem('settings',JSON.stringify({version:1,theme:'dark',playedIntro:true,userConfig:{},playbackQuality:'auto',audioPreference:'dub'}))
 vi.spyOn(HTMLMediaElement.prototype,'pause').mockImplementation(()=>{})
 vi.spyOn(HTMLMediaElement.prototype,'load').mockImplementation(()=>{})
 const fetchMock=vi.fn().mockResolvedValue(new Response(JSON.stringify({provider:'test',sources:[{label:'Авто',url:'/fixture.m3u8',format:'hls'}]})))
 vi.stubGlobal('fetch',fetchMock)
 const film=new Film({id:42,title:'Synthetic HLS fixture',tmdb_type:'movie',release_year:2000})
 render(<FilmCardPlayback film={film}/>)
 fireEvent.click(screen.getByRole('button',{name:'Смотреть'}))
 await vi.waitFor(()=>expect(mocks.instances[0]?.startLoad).toHaveBeenCalledWith(-1))
 const hls=mocks.instances[0]
 expect(hls.config.autoStartLoad).toBe(false)
 expect(hls.startLevel).toBe(2)
 expect(hls.loadLevel).toBe(-1)
 expect(hls.audioTrack).toBe(1)
 expect(fetchMock).toHaveBeenCalledTimes(1)
})

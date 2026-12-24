import {expect,it,vi} from 'vitest'
import {chooseRemoteDevice,remoteConnected,type RemoteVideo} from './remote-playback'
it('calls the real browser device picker directly and confirms only an active connection',async()=>{
 const remote={state:'disconnected',prompt:vi.fn(async()=>{remote.state='connected'})};const video={remote,disableRemotePlayback:false} as unknown as RemoteVideo
 expect(remoteConnected(video)).toBe(false);expect(await chooseRemoteDevice(video)).toBe('Трансляция подключена.');expect(remote.prompt).toHaveBeenCalledTimes(1);expect(remoteConnected(video)).toBe(true)
})
it('uses the Safari picker without claiming playback started',async()=>{
 const picker=vi.fn();const video={webkitShowPlaybackTargetPicker:picker} as unknown as RemoteVideo
 expect(await chooseRemoteDevice(video)).toMatch(/AirPlay/);expect(picker).toHaveBeenCalledTimes(1);expect(remoteConnected(video)).toBe(false)
})
it('offers real alternatives for browsers without the API or devices',async()=>{
 expect(await chooseRemoteDevice({} as RemoteVideo)).toMatch(/Win\+K/)
 const video={remote:{prompt:vi.fn().mockRejectedValue(new DOMException('Unavailable','NotFoundError'))}} as unknown as RemoteVideo
 expect(await chooseRemoteDevice(video)).toMatch(/Не удалось.*Трансляция/)
})

// Use the browser's real device picker, never pretend a display is connected.
export type RemoteVideo = HTMLVideoElement & {
  webkitShowPlaybackTargetPicker?:()=>void
  webkitCurrentPlaybackTargetIsWireless?:boolean
}
export const castFallback='Прямая трансляция недоступна. В Chrome: меню ⋮ → Трансляция, сохранение и отправка → Трансляция → выберите устройство в той же сети. В Windows для совместимого беспроводного дисплея нажмите Win+K.'
export const remoteConnected=(video:RemoteVideo|null)=>!!video&&(video.remote?.state==='connected'||video.webkitCurrentPlaybackTargetIsWireless===true)
export async function chooseRemoteDevice(video:RemoteVideo|null):Promise<string>{
  if(!video)return 'Сначала откройте видео.'
  try {
    // Safari's native picker and the standard Remote Playback API both require
    // a direct user gesture. Invoke immediately, not after loading a SDK.
    if(typeof video.webkitShowPlaybackTargetPicker==='function'){
      video.webkitShowPlaybackTargetPicker()
      return remoteConnected(video)?'Трансляция подключена.':'Выберите устройство в окне AirPlay.'
    }
    if(typeof video.remote?.prompt==='function'&&!video.disableRemotePlayback){
      await video.remote.prompt()
      return remoteConnected(video)?'Трансляция подключена.':'Ожидаем подключения устройства.'
    }
    return castFallback
  }catch(error){
    const name=error instanceof Error||error instanceof DOMException?error.name:''
    if(name==='NotAllowedError'||name==='AbortError')return 'Выбор устройства отменён. Если телевизор не появился, проверьте общую сеть. '+castFallback
    return 'Не удалось открыть список доступных устройств. '+castFallback
  }
}

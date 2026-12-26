import type { EpisodeProgress } from '@/store/library'
import type { VerifiedMovie } from './movie-identity'

export type SeekThumbnail={start:number;end:number;url:string}
export type PlaybackSource = { label: string; url: string; format?: 'hls' | 'file'; thumbnails?:SeekThumbnail[]; intro?: { start: number; end: number }; credits?: { start: number; end: number } }
export type PlaybackReply = { sources?: PlaybackSource[]; error?: string; provider?: string; code?: string; verifiedMovie?: VerifiedMovie; verifiedReleaseYear?: number }
export function playbackErrorMessage(status: number, reply: PlaybackReply | undefined, target?: EpisodeProgress) {
  const detail = target ? 'Сезон ' + target.season + ', серия ' + target.episode + '. ' : ''
  if (typeof reply?.error === 'string' && reply.error.trim()) return detail + reply.error
  if (status === 404) return detail + 'Видео для выбранной карточки или серии не найдено.'
  if (status === 410) return 'Выбранный источник отключён.'
  if (status === 429) return 'Слишком много запросов. Повторите чуть позже.'
  if (status >= 500) return 'Сервер видео временно недоступен. Повторите запрос.'
  return detail + 'Видео не удалось получить. Повторите запрос.'
}
export function playbackQuery(id: number, provider: string, target?: EpisodeProgress) {
  const query = new URLSearchParams({ id: String(id) })
  if (provider !== 'auto') query.set('provider', provider)
  if (target) { query.set('season', String(target.season)); query.set('episode', String(target.episode)) }
  return '/api/playback?' + query
}
// Short-lived, memory-only lookup replies. Never reuse a different account,
// film, provider or episode, and never cache an unverified movie response.
export function createMovieReplyCache(now = Date.now, ttl = 30_000) {
  const records = new Map<string, { reply: PlaybackReply; expires: number }>()
  return {
    get(key: string) {
      const entry = records.get(key)
      if (!entry || entry.expires <= now()) { records.delete(key); return }
      return entry.reply
    },
    set(key: string, reply: PlaybackReply) {
      if (!reply.verifiedMovie || !reply.sources?.length) return
      records.delete(key)
      records.set(key, { reply, expires: now() + ttl })
      while (records.size > 12) records.delete(records.keys().next().value!)
    },
    delete(key: string) { records.delete(key) },
  }
}
export const recentMovieReplies = createMovieReplyCache()
type Health = { success: number; failure: number; startup: number }
export function createSourceHealth(storageKey?: string) {
  const values = new Map<string, Health>()
  const healthStorage = 'movie-hive-source-health-v1'
  if (storageKey) try {
    const all = JSON.parse(localStorage.getItem(healthStorage) ?? '{}') as Record<string, [string, Health][]>
    const saved = all[storageKey] ?? []
    for (const [id, value] of saved.slice(0, 12)) if (typeof id === 'string' && value && [value.success,value.failure,value.startup].every(n=>Number.isFinite(n) && n>=0)) values.set(id,value)
  } catch {}
  return {
    record(id: string, success: boolean, startup = 0) {
      if (!id || id === 'auto') return
      const old = values.get(id) ?? { success: 0, failure: 0, startup: 0 }
      values.set(id, { success: old.success + Number(success), failure: old.failure + Number(!success),
        startup: success ? (old.success ? old.startup * .7 + startup * .3 : startup) : old.startup })
      if (storageKey) try {
        const all = JSON.parse(localStorage.getItem(healthStorage) ?? '{}') as Record<string, [string, Health][]>
        delete all[storageKey]
        all[storageKey] = [...values].slice(0,12)
        localStorage.setItem(healthStorage, JSON.stringify(Object.fromEntries(Object.entries(all).slice(-100))))
      } catch {}
    },
    order(ids: string[]) {
      const score = (id: string) => { const h = values.get(id); return h ? (h.success ? 10 : 0) + h.success - h.failure * 8 - h.startup / 10000 : 0 }
      return [...ids].sort((a,b) => score(b) - score(a))
    },
    preferred(ids: string[]) {
      const best = this.order(ids)[0], h = values.get(best)
      return h && h.success > h.failure ? best : 'auto'
    },
  }
}
export function validSegment(segment: PlaybackSource['intro'], duration: number, time: number) {
  return !!segment && Number.isFinite(duration) && Number.isFinite(segment.start) && Number.isFinite(segment.end)
    && segment.start >= 0 && segment.end > segment.start && segment.end <= duration && time >= segment.start && time < segment.end
}
export function createNextPreparation() {
  let pending: { key: string; controller: AbortController; promise: Promise<PlaybackReply | undefined>; expires: number } | undefined
  const clear = () => { pending?.controller.abort(); pending = undefined }
  return {
    clear,
    prepare(key: string) {
      if (pending?.key === key && pending.expires > Date.now()) return
      clear()
      const controller = new AbortController()
      const promise = fetch(key, { signal: AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]), cache: 'no-store' })
        .then(async response => response.ok ? await response.json() as PlaybackReply : undefined)
        .then(data => data?.sources?.length ? data : undefined).catch(() => undefined)
      pending = { key, controller, promise, expires: Date.now() + 45000 }
    },
    async take(key: string, signal: AbortSignal) {
      if (!pending || pending.key !== key || pending.expires <= Date.now()) { clear(); return }
      const candidate = pending
      pending = undefined
      const abort = () => candidate.controller.abort()
      signal.addEventListener('abort', abort, { once: true })
      if (signal.aborted) abort()
      try { return await candidate.promise } finally { signal.removeEventListener('abort', abort) }
    },
  }
}

// A widescreen encode can have the usual HD/FHD/UHD width but fewer rows
// because black bars are omitted. Keep the actual dimensions visible.
export function playbackQualityTier(width: number, height: number) {
  if (!Number.isFinite(height) || height <= 0) return 0
  if (width > 0 && width / height >= 16 / 9 - .02) {
    if (width === 3840 && height <= 2160) return 2160
    if (width === 2560 && height <= 1440) return 1440
    if (width === 1920 && height <= 1080) return 1080
    if (width === 1280 && height <= 720) return 720
  }
  return height
}
// Aim for a useful first frame, then let adaptive streaming react to bandwidth.
// A data-saving or slow connection keeps the HLS library's conservative start.
export type PlaybackConnection = {saveData?:boolean;effectiveType?:string;downlink?:number}
export function automaticStartupTarget(compact:boolean,connection?:PlaybackConnection){
  const slow=!!connection?.saveData||/^(?:slow-2g|2g|3g)$/.test(connection?.effectiveType??'')||(typeof connection?.downlink==='number'&&connection.downlink>0&&connection.downlink<1.5)
  if(slow)return 0
  const bandwidth=connection?.downlink
  if(typeof bandwidth==='number'&&bandwidth>0&&bandwidth<3)return 480
  return compact||(typeof bandwidth==='number'&&bandwidth>0&&bandwidth<5)?720:1080
}
export function automaticStartupLevel(heights:readonly number[],target:number){
  if(target<=0)return -1
  let best=-1
  for(const [index,height] of heights.entries())if(Number.isFinite(height)&&height>0&&height<=target&&(best<0||height>heights[best]))best=index
  return best
}
export function playbackQualityLabel(width: number, height: number, bitrate = 0) {
  const tier = playbackQualityTier(width, height)
  if (!tier) return bitrate > 0 ? Math.round(bitrate / 1000) + ' кбит/с' : 'Неизвестное разрешение'
  const resolution = width > 0 ? width + '×' + height : ''
  return tier === height ? tier + 'p' : tier + 'p (' + resolution + ')'
}

// Only display an explicitly supplied, same-origin preview image. No frame
// extraction, video request or synthetic thumbnail is performed.
export function seekThumbnailAt(thumbnails:SeekThumbnail[]|undefined,time:number,base:string){
  if(!Array.isArray(thumbnails)||!Number.isFinite(time))return
  const frame=thumbnails.find(t=>t&&Number.isFinite(t.start)&&Number.isFinite(t.end)&&t.start>=0&&t.end>t.start&&time>=t.start&&time<t.end&&typeof t.url==='string')
  if(!frame)return
  try{const u=new URL(frame.url,base),origin=new URL(base).origin;if(u.origin===origin&&!u.username&&!u.password&&/^https?:$/.test(u.protocol)&&/\.(?:jpg|jpeg|png|webp|avif)$/i.test(u.pathname))return u.href}catch{}
}

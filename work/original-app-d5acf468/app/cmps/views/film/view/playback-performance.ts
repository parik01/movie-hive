export type StreamFormat = 'hls' | 'file' | 'unknown'

// Only skip the probe for unambiguous path extensions. Signed/opaque URLs
// still need their existing content-type check.
export function streamFormat(url: string, base: string): StreamFormat {
  try {
    const path = new URL(url, base).pathname.toLowerCase()
    if (path.endsWith('.m3u8')) return 'hls'
    if (/\.(mp4|webm|m4v)$/.test(path)) return 'file'
  } catch { /* leave unknown URLs to the normal request error path */ }
  return 'unknown'
}

export function playbackBufferConfig(compact: boolean) {
  return compact
    ? { maxBufferLength: 20, maxMaxBufferLength: 45, backBufferLength: 15, maxBufferSize: 30 * 1024 * 1024 }
    : { maxBufferLength: 30, maxMaxBufferLength: 90, backBufferLength: 30, maxBufferSize: 60 * 1024 * 1024 }
}

export function createRecoveryBudget() {
  let network = 0
  let media = 0
  return (kind: 'network' | 'media') => kind === 'network' ? network++ < 2 : media++ < 1
}

export type PlaybackDiagnostic = {
  startupMs: number | null
  stalls: number
  stallMs: number
  errors: number
  recoveries: number
}
const diagnostics: PlaybackDiagnostic[] = []
// Session-local only: no stream URLs, titles, identifiers or network telemetry.
export function recentPlaybackDiagnostics() { return diagnostics.map(item => ({ ...item })) }
export function createPlaybackDiagnostics(started = performance.now()) {
  const result: PlaybackDiagnostic = { startupMs: null, stalls: 0, stallMs: 0, errors: 0, recoveries: 0 }
  let stalledAt: number | undefined
  let finished = false
  function endStall(now: number) {
    if (stalledAt === undefined) return
    result.stallMs += Math.max(0, now - stalledAt)
    stalledAt = undefined
  }
  return {
    playing(now = performance.now()) {
      if (finished) return
      if (result.startupMs === null) result.startupMs = Math.max(0, now - started)
      endStall(now)
    },
    waiting(now = performance.now()) {
      if (finished || result.startupMs === null || stalledAt !== undefined) return
      result.stalls++
      stalledAt = now
    },
    paused(now = performance.now()) { endStall(now) },
    error() { if (!finished) result.errors++ },
    recovery() { if (!finished) result.recoveries++ },
    finish(now = performance.now()) {
      if (finished) return
      finished = true
      endStall(now)
      diagnostics.push({ ...result })
      if (diagnostics.length > 20) diagnostics.shift()
    },
  }
}

/** Detect sustained lack of playback progress even if the browser never emits
 * another waiting event. Ignore pauses, seeking, offline and background tabs. */
export function createStallMonitor(timeoutMs=8000) {
  let time:number|undefined, since=0
  return {
    reset(){time=undefined;since=0},
    sample(position:number,now:number,active:boolean){
      if(!active||!Number.isFinite(position)){time=undefined;return false}
      if(time===undefined||Math.abs(position-time)>=.25){time=position;since=now;return false}
      if(now-since<timeoutMs)return false
      since=now;return true
    }
  }
}
export function lowerQualityIndex(labels:readonly string[],current:number,actualHeight:number,attempted:ReadonlySet<number>){
  const height=(label:string)=>Number(label.match(/^(\d{3,4})p(?:\s|$)/i)?.[1]||0)
  const currentHeight=height(labels[current]||'')||actualHeight
  if(!currentHeight)return -1
  return labels.map((label,index)=>({index,height:height(label)})).filter(item=>item.index!==current&&!attempted.has(item.index)&&item.height>0&&item.height<currentHeight)
    .sort((a,b)=>b.height-a.height)[0]?.index??-1
}

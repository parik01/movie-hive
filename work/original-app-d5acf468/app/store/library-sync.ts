import { remapLibraryAliases, type LibraryAliases } from './library-identities'
import { mergeWatchDays, mergeWatchSessions } from './watch-history'
import { create } from 'zustand'
import { accountClient } from './account'
import { createLibraryTransport, libraryRetryDelay } from './library-sync-transport'
import { buildLibraryPatch } from './library-patch'
import {
  completeHistoricalMovies, emptyLibrary, LIBRARY_KEY, parseLibrary, readLibrary, snapshotLibrary, useLibrary,
  type Collection, type FilmEntry, type LibraryData,
} from './library'

type SyncStatus = 'loading' | 'ready' | 'error'
export const useLibrarySync = create<{ status: SyncStatus }>(() => ({ status: 'loading' }))

function serialize(value: unknown) {
  return JSON.stringify(value, (_, item: unknown) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return item
    return Object.fromEntries(Object.entries(item).sort(([a], [b]) => a.localeCompare(b)))
  })
}

const equal = (a: unknown, b: unknown) => a === b || serialize(a) === serialize(b)

function mergeFields<T extends object>(remote: T, local: T, baseline: T): T {
  const result = { ...remote }
  for (const key of new Set([...Object.keys(baseline), ...Object.keys(local)] as (keyof T)[])) {
    if (equal(local[key], baseline[key])) continue
    // Missing fields from stale/incomplete local snapshots are not explicit removals.
    // A user can still clear marks using false, or clear text with an empty string.
    if (local[key] === undefined && ['favorite','watchlist','watched'].includes(String(key))) continue
    result[key] = local[key]
  }
  return result
}

function mergeFilm(remote: FilmEntry, local: FilmEntry, baseline?: FilmEntry): FilmEntry {
  const playback = { ...remote.playback }
  for (const [key, position] of Object.entries(local.playback ?? {})) {
    if (equal(position, baseline?.playback?.[key])) continue
    const saved = playback[key]
    if (!saved || position.updatedAt >= saved.updatedAt) {
      playback[key] = { ...position, completed: position.completed || Boolean(saved?.completed) }
    } else if (position.completed && !saved.completed) {
      playback[key] = { ...saved, completed: true }
    }
  }
  const result = baseline ? mergeFields(remote, local, baseline) : { ...local, ...remote }
  if (Object.keys(playback).length) result.playback = playback
  // Keep the latest explicit bookmark across devices; missing old snapshots cannot erase it.
  if(local.resumeEpisode||remote.resumeEpisode) result.resumeEpisode = (local.resumeEpisode?.updatedAt??0) >= (remote.resumeEpisode?.updatedAt??0) ? local.resumeEpisode : remote.resumeEpisode
  if (remote.watchSessions || local.watchSessions) result.watchSessions = mergeWatchSessions(remote.watchSessions, local.watchSessions)
  if (remote.watchDays || local.watchDays) result.watchDays = mergeWatchDays(remote.watchDays, local.watchDays)
  if (remote.franchiseAwards || local.franchiseAwards) result.franchiseAwards = { ...local.franchiseAwards, ...remote.franchiseAwards }
  return result
}

function mergeCollections(remote: Collection[], local: Collection[], deleted: Set<string>, baseline?: Collection[]) {
  const result = new Map(remote.filter(value => !deleted.has(value.id)).map(value => [value.id, value]))
  const previous = new Map(baseline?.map(value => [value.id, value]))
  for (const item of local) {
    if (deleted.has(item.id)) continue
    const before = previous.get(item.id)
    if (equal(before, item)) continue
    const existing = result.get(item.id)
    if (!existing) {
      result.set(item.id, item)
      continue
    }
    const films = new Set(existing.films)
    for (const id of before?.films ?? []) if (!item.films.includes(id)) films.delete(id)
    for (const id of item.films) if (!before?.films.includes(id)) films.add(id)
    const fields = before ? mergeFields(existing, item, before) : { ...item, ...existing }
    result.set(item.id, { ...fields, films: [...films], coverId: fields.coverId !== undefined && films.has(fields.coverId) ? fields.coverId : undefined })
  }
  return [...result.values()]
}

function mergeLibrary(remote: LibraryData, local: LibraryData, baseline?: LibraryData): LibraryData {
  const deleted = new Set([...(remote.deletedCollections ?? []), ...(local.deletedCollections ?? [])])
  const films = { ...remote.films }
  for (const [id, entry] of Object.entries(local.films)) {
    const before = baseline?.films[id]
    if (!equal(entry, before)) films[id] = mergeFilm(remote.films[id] ?? {}, entry, baseline ? before ?? {} : undefined)
  }
  const earnedTickets = [...new Set([...remote.earnedTickets, ...local.earnedTickets])]
  const ticketDates: LibraryData['ticketDates'] = {}
  for (const ticket of earnedTickets) {
    const date = Math.min(remote.ticketDates?.[ticket] ?? Infinity, local.ticketDates?.[ticket] ?? Infinity)
    if (Number.isFinite(date)) ticketDates[ticket] = date
  }
  const featuredTicket = baseline && local.featuredTicket !== baseline.featuredTicket
    ? local.featuredTicket : remote.featuredTicket ?? (!baseline ? local.featuredTicket : null)
  return completeHistoricalMovies({
    version: 1, films, collections: mergeCollections(remote.collections, local.collections, deleted, baseline?.collections),
    deletedCollections: [...deleted],
    earnedTickets, featuredTicket, ticketDates, togetherResults: { ...remote.togetherResults, ...local.togetherResults },
    firstTicketOpened: earnedTickets.includes('first-session') || undefined,
  })
}

export function importGuestLibrary(ownerId: string) {
  const library = useLibrary.getState()
  if (library.ownerId !== ownerId) return false
  const guest = readLibrary(localStorage, LIBRARY_KEY)
  return library.replaceSyncedLibrary(ownerId, mergeLibrary(snapshotLibrary(library), guest))
}

export function hasGuestLibrary() {
  try {
    const data = readLibrary(localStorage, LIBRARY_KEY)
    return Boolean(Object.keys(data.films).length || data.collections.length || data.earnedTickets.length || Object.keys(data.togetherResults ?? {}).length)
  } catch { return false }
}

export function startLibrarySync(ownerId: string) {
  const client = accountClient
  if (!client) return
  const controller = new AbortController()
  const storageKey = `${LIBRARY_KEY}:synced:${ownerId}`
  const isActive = () => !controller.signal.aborted && useLibrary.getState().ownerId === ownerId
  let baseline: LibraryData | undefined
  try {
    const raw = localStorage.getItem(storageKey)
    if (raw) baseline = parseLibrary(JSON.parse(raw))
  } catch { /* An unreadable baseline is treated as a first import. */ }
  let timer: ReturnType<typeof setTimeout> | undefined
  let running = false
  let pending = false
  let applying = false
  let refreshRequested = true
  let failures = 0
  let lastRefresh = -Infinity
  let patchAvailable = true
  let aliases: LibraryAliases = {}
  let aliasRefresh = 0
  const transport = createLibraryTransport<LibraryData>({
    active: isActive,
    empty: emptyLibrary,
    async read() {
      const result = await client.from('account_libraries').select('revision,content').eq('account_id', ownerId)
        .abortSignal(controller.signal).maybeSingle<{ revision: number; content: unknown }>()
      if (result.error) throw result.error
      lastRefresh = performance.now()
      return result.data ? { revision: result.data.revision, content: parseLibrary(result.data.content) } : null
    },
    async write(previous, content) {
      if (previous && patchAvailable) {
        const patch = buildLibraryPatch(previous.content, content)
        const result = await client.rpc('patch_movie_hive_library', { expected_revision: previous.revision, ...patch }).abortSignal(controller.signal)
        if (result.error?.code === 'PGRST202' || result.error?.code === '42883') patchAvailable = false
        else {
          if (result.error) throw result.error
          return typeof result.data === 'number' && Number.isSafeInteger(result.data) ? { revision: result.data } : null
        }
      }
      const table = client.from('account_libraries')
      const write = previous
        ? table.update({ content, revision: previous.revision + 1 })
          .eq('account_id', ownerId).eq('revision', previous.revision)
        : table.insert({ account_id: ownerId, content })
      const saved = await write.select('revision').abortSignal(controller.signal).maybeSingle<{ revision: number }>()
      if (saved.error?.code === '23505' || (!saved.error && !saved.data)) return null
      if (saved.error) throw saved.error
      return saved.data
    },
  })
  useLibrarySync.setState({ status: 'loading' })

  function schedule(delay = libraryRetryDelay(failures) ?? 250) {
    if (!isActive()) return
    pending = true
    if (running || navigator.onLine === false) return
    clearTimeout(timer)
    timer = setTimeout(() => { void flush() }, delay)
  }

  async function flush() {
    if (running || !isActive() || navigator.onLine === false) return
    clearTimeout(timer)
    running = true
    pending = false
    const forceRefresh = refreshRequested
    refreshRequested = false
    let retryDelay: number | undefined
    try {
      for (let attempt = 0; attempt < 3 && isActive(); attempt++) {
        const local = snapshotLibrary(useLibrary.getState())
        const row = await transport.read(forceRefresh && attempt === 0)
        if (!isActive()) return
        const remote = transport.content(row)
        if(Date.now()>=aliasRefresh){
          aliasRefresh=Date.now()+60_000
          try {
            const response=await fetch('/api/catalog/library-aliases',{signal:AbortSignal.any([controller.signal,AbortSignal.timeout(4000)])})
            if(response.ok){
              const payload=await response.json()
              if(payload.version===1&&payload.aliases&&typeof payload.aliases==='object'){aliases=payload.aliases;aliasRefresh=Date.now()+300_000}
            }
          } catch { /* Alias lookup must never prevent normal library synchronization. */ }
        }
        if(!isActive())return
        const combined=mergeLibrary(remote, local, baseline)
        const merged=remapLibraryAliases(combined,aliases)
        if(merged!==combined){
          // Keep the original records locally before persisting the repair.
          const backupKey=storageKey+':before-id-repair'
          if(!localStorage.getItem(backupKey))localStorage.setItem(backupKey,JSON.stringify(combined))
        }
        if (!equal(merged, remote) && !await transport.write(row, merged)) continue
        if (!isActive()) return

        const current = snapshotLibrary(useLibrary.getState())
        const rebased = equal(current, local) ? merged : remapLibraryAliases(mergeLibrary(merged, current, local),aliases)
        applying = true
        try {
          if (!equal(current, rebased) && !useLibrary.getState().replaceSyncedLibrary(ownerId, rebased)) {
            throw new Error('Local library update failed')
          }
          // Persist only changed baselines; unchanged focus refreshes need no disk write.
          if (!equal(baseline, merged)) {
            localStorage.setItem(storageKey, JSON.stringify(merged))
            baseline = merged
          }
        } finally { applying = false }
        if (!equal(rebased, merged)) pending = true
        failures = 0
        useLibrarySync.setState({ status: 'ready' })
        return
      }
      if (isActive()) throw new Error('Concurrent library update')
    } catch {
      if (isActive()) {
        transport.invalidate()
        refreshRequested = true
        retryDelay = libraryRetryDelay(++failures)
        useLibrarySync.setState({ status: 'error' })
      }
    } finally {
      running = false
      if (retryDelay !== undefined) schedule(retryDelay)
      else if (pending && failures === 0) schedule()
    }
  }

  const unsubscribe = useLibrary.subscribe((current, previous) => {
    if (!applying && current.ownerId === ownerId && (current.films !== previous.films ||
      current.collections !== previous.collections || current.earnedTickets !== previous.earnedTickets ||
      current.featuredTicket !== previous.featuredTicket || current.ticketDates !== previous.ticketDates ||
      current.togetherResults !== previous.togetherResults || current.deletedCollections !== previous.deletedCollections)) {
      if (failures > 5) failures = 0
      schedule()
    }
  })
  const refresh = () => {
    if (performance.now() - lastRefresh < 5000 && failures === 0) return
    refreshRequested = true
    failures = 0
    schedule(0)
  }
  const reconnect = () => {
    refreshRequested = true
    failures = 0
    schedule(0)
  }
  const onVisibility = () => { if (!document.hidden) refresh() }
  const onStorage = (event: StorageEvent) => {
    if(event.key===storageKey){refreshRequested=true;failures=0;schedule(0)}
  }
  window.addEventListener('storage',onStorage)
  window.addEventListener('focus', refresh)
  window.addEventListener('online', reconnect)
  document.addEventListener('visibilitychange', onVisibility)
  schedule(0)
  return () => {
    controller.abort()
    clearTimeout(timer)
    unsubscribe()
    window.removeEventListener('storage',onStorage)
    window.removeEventListener('focus', refresh)
    window.removeEventListener('online', reconnect)
    document.removeEventListener('visibilitychange', onVisibility)
  }
}

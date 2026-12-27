import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'

export interface RoomStorage<Room> {
  load(): [string, Room][]
  save(rooms: Map<string, Room>): void
}

const encode = (_key: string, value: unknown) =>
  value instanceof Map ? { $map: [...value] } : value instanceof Set ? { $set: [...value] } : value
const decode = (_key: string, value: unknown) => {
  if (value && typeof value === 'object') {
    if ('$map' in value) return new Map((value as { $map: [unknown, unknown][] }).$map)
    if ('$set' in value) return new Set((value as { $set: unknown[] }).$set)
  }
  return value
}

/** Keeps game rooms across a restart. The file holds account ids, so only the service may read it. */
export function createFileRoomStorage<Room>(file: string, delay = 400): RoomStorage<Room> & { flush(): void } {
  let pending: Map<string, Room> | undefined
  let timer: ReturnType<typeof setTimeout> | undefined
  function flush() {
    clearTimeout(timer)
    timer = undefined
    if (!pending) return
    const rooms = pending
    pending = undefined
    try {
      mkdirSync(dirname(file), { recursive: true })
      // A crash while writing must not damage the previous copy.
      writeFileSync(`${file}.tmp`, JSON.stringify([...rooms], encode), { mode: 0o600 })
      renameSync(`${file}.tmp`, file)
    } catch (error) {
      console.error('Rooms were not saved:', (error as NodeJS.ErrnoException).code ?? 'unknown')
    }
  }
  return {
    load() {
      try {
        const rooms = JSON.parse(readFileSync(file, 'utf8'), decode)
        return Array.isArray(rooms) ? rooms : []
      } catch { return [] }
    },
    save(rooms) {
      pending = rooms
      timer ??= setTimeout(flush, delay)
      timer.unref?.()
    },
    flush,
  }
}

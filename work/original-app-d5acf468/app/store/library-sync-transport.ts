export type VersionedLibrary<T> = { revision: number; content: T }
type WriteResult = { revision: number } | null

// A cached revision is an optimization, never authority: every update
// still compares the revision on the database. A failed CAS forces a read.
export function createLibraryTransport<T>(io: {
  read: () => Promise<VersionedLibrary<T> | null>
  write: (previous: VersionedLibrary<T> | null, content: T) => Promise<WriteResult>
  empty: () => T
  active: () => boolean
}) {
  let known: VersionedLibrary<T> | null | undefined
  return {
    invalidate() { known = undefined },
    async read(refresh: boolean): Promise<VersionedLibrary<T> | null> {
      if (refresh || known === undefined) {
        const row = await io.read()
        if (!io.active()) throw new Error('Inactive library sync')
        known = row
      }
      return known
    },
    content(row: VersionedLibrary<T> | null) { return row?.content ?? io.empty() },
    async write(previous: VersionedLibrary<T> | null, content: T): Promise<boolean> {
      const saved = await io.write(previous, content)
      if (!io.active()) throw new Error('Inactive library sync')
      known = saved ? { revision: saved.revision, content } : undefined
      return Boolean(saved)
    },
  }
}

export function libraryRetryDelay(failures: number): number | undefined {
  return failures >= 1 && failures <= 5 ? 1000 * 2 ** (failures - 1) : undefined
}

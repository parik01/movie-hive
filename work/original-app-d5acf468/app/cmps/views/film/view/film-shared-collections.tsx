import { useEffect, useState } from 'react'
import { accountClient } from '@/store/account'

type CollectionMembership = {
  id: string
  title: string
  owner_id: string
  shared_collection_members: { accepted: boolean }[]
  selected_film: { film_id: number }[]
}

export function FilmSharedCollections({ filmId, userId }: { filmId: number; userId: string }) {
  const [rows, setRows] = useState<CollectionMembership[]>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!accountClient) return
    const request = new AbortController()
    async function load() {
      const { data, error } = await accountClient!.from('shared_collections')
        .select('id,title,owner_id,shared_collection_members(accepted),selected_film:shared_collection_films(film_id)')
        .eq('shared_collection_members.account_id', userId)
        .eq('selected_film.film_id', filmId)
        .order('title').abortSignal(request.signal)
      if (request.signal.aborted) return
      if (error) throw error
      const collections = (data ?? []) as CollectionMembership[]
      setRows(collections.filter(row => row.owner_id === userId || row.shared_collection_members.some(member => member.accepted)))
    }
    void load().catch(() => { if (!request.signal.aborted) setError('Не удалось загрузить общие коллекции.') })
    return () => request.abort()
  }, [filmId, userId])

  async function toggle(row: CollectionMembership, included: boolean) {
    if (!accountClient || busy) return
    setBusy(true)
    setError('')
    try {
      const table = accountClient.from('shared_collection_films')
      const change = included
        ? table.delete().eq('collection_id', row.id).eq('film_id', filmId).select('film_id').single()
        : table.upsert({ collection_id: row.id, film_id: filmId }, {
          onConflict: 'collection_id,film_id', ignoreDuplicates: true,
        })
      const { error } = await change
      if (error) throw error
      setRows(current => current?.map(item => item.id === row.id
        ? { ...item, selected_film: included ? [] : [{ film_id: filmId }] }
        : item))
      window.dispatchEvent(new Event('movie-hive-shared-collection-changed'))
    } catch {
      setError(included ? 'Не удалось убрать фильм из общей коллекции.' : 'Не удалось добавить фильм в общую коллекцию.')
    } finally {
      setBusy(false)
    }
  }

  if (!accountClient || rows?.length === 0) return null
  return <section className='film-card-shared-collections' aria-label='Общие коллекции'>
    <h3>Общие коллекции</h3>
    {error && <p role='alert'>{error}</p>}
    {!rows && !error && <p className='film-card-muted' role='status'>Загружаем общие коллекции…</p>}
    {rows && <div className='film-card-collection-list' aria-busy={busy}>{rows.map(row => {
      const included = row.selected_film.length > 0
      return <label key={row.id}>
        <input type='checkbox' checked={included} disabled={busy} onChange={() => void toggle(row, included)} />
        <span>{row.title}</span>
      </label>
    })}</div>}
  </section>
}

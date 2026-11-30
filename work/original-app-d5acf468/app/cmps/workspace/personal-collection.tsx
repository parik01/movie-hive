import { useEffect, useId, useState } from 'react'
import { Settings } from 'lucide-react'
import { collectionColors, useLibrary, type Collection } from '@/store/library'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/cmps/ui/select'
import { loadCatalogPage, lookupCatalog, type CatalogSummary } from '../views/film/view/local-catalog'
import { CollectionAccessSettings, saveCollectionAccess, privateAccess } from './collection-access'

const colors = { amber: 'Янтарный', plum: 'Сливовый', teal: 'Бирюзовый', ink: 'Графитовый' }

export function PersonalCollection({ collection, owner, showSearch, onDeleted }: { collection: Collection; owner: string; showSearch: boolean; onDeleted: () => void }) {
  const [name, setName] = useState(collection.name)
  const [description, setDescription] = useState(collection.description ?? '')
  const [color, setColor] = useState(collection.color)
  const [coverId, setCoverId] = useState(collection.coverId)
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<CatalogSummary[]>([])
  const [covers, setCovers] = useState<CatalogSummary[]>([])
  const [searchStatus, setSearchStatus] = useState('')
  const [status, setStatus] = useState('')
  const [confirmDelete, setConfirmDelete] = useState(false)
  const ids = collection.films.join(',')
  const confirmId = useId()
  const library = useLibrary()

  useEffect(() => {
    const request = new AbortController()
    const unknown = ids ? ids.split(',') : []
    const chunks = Array.from({ length: Math.ceil(unknown.length / 48) }, (_, index) => unknown.slice(index * 48, index * 48 + 48))
    void Promise.all(chunks.map(chunk => lookupCatalog(chunk.join(','), request.signal)))
      .then(pages => { if (!request.signal.aborted) setCovers(pages.flat()) })
      .catch(() => {})
    return () => request.abort()
  }, [ids])

  useEffect(() => {
    const term = query.trim()
    if (!showSearch || term.length < 2) return
    const request = new AbortController()
    const timer = window.setTimeout(() => {
      setSearchStatus('Ищем…')
      void loadCatalogPage({ query: term, kind: 'all', genre: '', actor: '', director: '', pageNumber: 1 }, request.signal)
        .then(page => {
          if (request.signal.aborted) return
          setResults(page.items.slice(0, 8))
          setSearchStatus(page.items.length ? '' : 'Ничего не найдено')
        })
        .catch(() => { if (!request.signal.aborted) setSearchStatus('Поиск недоступен') })
    }, 220)
    return () => { clearTimeout(timer); request.abort() }
  }, [query, showSearch])

  const availableCovers = collection.films.flatMap(id => {
    const found = covers.find(film => film.id === id) ?? library.films[id]?.details
    return found && (found.poster_path || found.poster_url) ? [{ id, title: String(found.title) }] : []
  })
  return <div className='profile-collection-tools'>
    {collection.description && <p>{collection.description}</p>}
    <details className='profile-collection-actions'>
      <summary aria-label='Настройки коллекции' title='Настройки коллекции'><Settings size={18} aria-hidden='true'/></summary>
      <form onSubmit={event => {
        event.preventDefault()
        setStatus(library.editCollection(collection.id, { name, description, color, coverId }) ? 'Оформление сохранено' : 'Проверьте название и попробуйте снова')
      }}>
        <label>Название <input value={name} maxLength={60} onChange={event => setName(event.target.value)} /></label>
        <label>Описание <textarea value={description} maxLength={280} onChange={event => setDescription(event.target.value)} /></label>
        <Select value={color ?? 'auto'} onValueChange={value => setColor(collectionColors.find(color => color === value))}>
          <SelectTrigger aria-label='Цвет корешка'><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value='auto'>Цвет по умолчанию</SelectItem>
            {collectionColors.map(color => <SelectItem value={color} key={color}>{colors[color]}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={coverId !== undefined && availableCovers.some(item => item.id === coverId) ? String(coverId) : 'auto'}
          onValueChange={value => setCoverId(value === 'auto' ? undefined : Number(value))}>
          <SelectTrigger aria-label='Обложка коллекции'><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value='auto'>Обложка по умолчанию</SelectItem>
            {availableCovers.map(item => <SelectItem value={String(item.id)} key={item.id}>{item.title}</SelectItem>)}
          </SelectContent>
        </Select>
        <button type='submit' className='workspace-primary' disabled={!name.trim()}>Сохранить оформление</button>
      </form>
    <CollectionAccessSettings owner={owner} id={collection.id} />
    <button type='button' aria-expanded={confirmDelete} aria-controls={confirmId} onClick={() => setConfirmDelete(value => !value)}>Удалить коллекцию</button>
    {confirmDelete && <div id={confirmId}>
      <p>Коллекция будет удалена. Отметки и оценки тайтлов останутся в библиотеке.</p>
      <button type='button' onClick={async () => {
        try{await saveCollectionAccess(owner,collection.id,privateAccess);if (library.deleteCollection(collection.id)) onDeleted();else setStatus('Не удалось удалить коллекцию')}
        catch{setStatus('Не удалось отозвать доступ. Коллекция не удалена.')}
      }}>Подтвердить удаление</button>
      <button type='button' onClick={() => setConfirmDelete(false)}>Отмена</button>
    </div>}
    </details>
    {showSearch && <><label>Добавить из Каталога <input type='search' autoFocus value={query} maxLength={120} placeholder='Название тайтла' onChange={event => {
      setQuery(event.target.value)
      setResults([])
      setSearchStatus('')
    }} /></label>
    {searchStatus && <p role='status'>{searchStatus}</p>}
    {query.trim().length >= 2 && !!results.length && <ul className='profile-collection-search'>
      {results.map(item => <li key={item.id}><span>{item.title}{item.release_year ? ` · ${item.release_year}` : ''}</span>
        <button type='button' disabled={collection.films.includes(item.id)}
          onClick={() => setStatus(library.setCollectionFilm(collection.id, item.id, true, item) ? `Добавлено: ${item.title}` : 'Не удалось добавить тайтл')}>
          {collection.films.includes(item.id) ? 'В коллекции' : 'Добавить'}
        </button>
      </li>)}
    </ul>}</>}
    {status && <p role='status'>{status}</p>}
  </div>
}

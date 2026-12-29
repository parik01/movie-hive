import { lazy, Suspense, useMemo, useState } from 'react'
import { ArrowLeft, Plus } from 'lucide-react'
import { collectionColors, useLibrary, type Collection } from '@/store/library'
import { posterUrl } from '@/utils/film-presentation'
import { Film } from '@/vf/utils/films'
import { CATALOG_PAGE_SIZE, type CatalogSummary } from '../views/film/view/local-catalog'
import { CollectionAccessFields, privateAccess, saveCollectionAccess, type CollectionAccess } from './collection-access'
import { CatalogPagination, pluralWorks, PosterTile } from './poster-tile'

const SharedCollections = lazy(() => import('./shared-collections').then(module => ({ default: module.SharedCollections })))
const PersonalCollection = lazy(() => import('./personal-collection').then(module => ({ default: module.PersonalCollection })))

export function ProfileCollections({ userId, saved, initialId, initialSharedId, onScrollTop }: {
  userId: string; saved: CatalogSummary[]; initialId: string; initialSharedId: string; onScrollTop: () => void
}) {
  const library = useLibrary()
  const [collectionId, setCollectionId] = useState(initialId)
  const [sharedCollectionId, setSharedCollectionId] = useState(initialSharedId)
  const [collectionName, setCollectionName] = useState('')
  const [collectionAccess, setCollectionAccess] = useState<CollectionAccess>(privateAccess)
  const [creatingCollectionBusy, setCreatingCollectionBusy] = useState(false)
  const [collectionAccessError, setCollectionAccessError] = useState('')
  const [creatingTape, setCreatingTape] = useState(false)
  const [tapeColor, setTapeColor] = useState<Collection['color']>()
  const [addingToTape, setAddingToTape] = useState<string>()
  const [page, setPage] = useState(1)
  const selectedCollection = library.collections.find(collection => collection.id === collectionId)
  const films = useMemo(() => {
    const members = new Set(selectedCollection?.films)
    return saved.filter(item => members.has(item.id))
  }, [saved, selectedCollection])
  const currentPage = Math.min(page, Math.max(1, Math.ceil(films.length / CATALOG_PAGE_SIZE)))
  const shown = films.slice((currentPage - 1) * CATALOG_PAGE_SIZE, currentPage * CATALOG_PAGE_SIZE)

  return <section className='workspace-collection-library' aria-labelledby='collection-library-title'>
            <h2 id='collection-library-title'>Коллекции</h2>
            <div className='profile-collection-shelves'>
            <section className='profile-collection-shelf' aria-label='Мои коллекции'>
              <h3>Мои коллекции</h3>
              <ul className='workspace-vhs-shelf'>
              {library.collections.map((collection, index) => {
                const coverIds = collection.coverId === undefined ? collection.films : [collection.coverId, ...collection.films]
                const cover = coverIds.map(id => library.films[id]?.details ?? saved.find(item => item.id === id)).find(details => details && posterUrl(new Film(details)))
                const artwork = cover && posterUrl(new Film(cover))
                const count = `${collection.films.length} ${pluralWorks(collection.films.length)}`
                return <li key={collection.id}>
                  <button type='button' className='workspace-vhs' data-color={collection.color} aria-label={`Открыть коллекцию «${collection.name}», ${count}`}
                    aria-pressed={selectedCollection?.id === collection.id}
                    onClick={() => { setSharedCollectionId('');setCollectionId(collection.id); setPage(1); setAddingToTape(undefined) }}>
                    {!!artwork && <img src={artwork} alt='' loading='lazy' />}
                    <span className='workspace-vhs-format' aria-hidden='true'>VHS</span>
                    <strong>{collection.name}</strong>
                    <span className='workspace-vhs-index' aria-hidden='true'>{String(index + 1).padStart(2, '0')}</span>
                  </button>
                </li>
              })}
                <li><button className='workspace-vhs workspace-vhs-new' type='button' aria-label='Новая коллекция' aria-expanded={creatingTape}
                  onClick={() => setCreatingTape(value => !value)}><Plus aria-hidden='true' />Новая</button></li>
              </ul>
              {creatingTape && <form className='workspace-collection-create' onSubmit={async event => {
                event.preventDefault()
                if(creatingCollectionBusy)return
                if(library.collections.some(c=>c.name.toLocaleLowerCase()===collectionName.trim().toLocaleLowerCase())){setCollectionAccessError('Коллекция с таким названием уже есть');return}
                const id = library.createCollection(collectionName)
                if (!id) return
                if (tapeColor) library.editCollection(id, { name: collectionName.trim(), color: tapeColor })
                setCreatingCollectionBusy(true);setCollectionAccessError('')
                try{if(collectionAccess.mode!=='private')await saveCollectionAccess(userId,id,collectionAccess)}catch{setCollectionAccessError('Коллекция создана приватной: не удалось сохранить доступ. Измените его в настройках.')}
                finally{setCreatingCollectionBusy(false);setCollectionName('');setTapeColor(undefined);setCollectionAccess(privateAccess);setCreatingTape(false);setCollectionId(id)}
              }}>
                <input aria-label='Название коллекции' placeholder='Название коллекции' maxLength={60} value={collectionName} onChange={event => setCollectionName(event.target.value)} />
                <select aria-label='Цвет корешка' value={tapeColor ?? ''} onChange={event => setTapeColor(collectionColors.find(color => color === event.target.value))}>
                  <option value=''>Цвет по умолчанию</option>
                  {collectionColors.map(color => <option key={color} value={color}>{{ amber: 'Янтарный', plum: 'Сливовый', teal: 'Бирюзовый', ink: 'Графитовый' }[color]}</option>)}
                </select>
                <CollectionAccessFields owner={userId} value={collectionAccess} onChange={setCollectionAccess} disabled={creatingCollectionBusy}/>
                <button type='submit' disabled={!collectionName.trim()||creatingCollectionBusy||(collectionAccess.mode==='selected'&&!collectionAccess.allowed_accounts.length)}>Создать</button>
              </form>}
              {collectionAccessError&&<p role='status'>{collectionAccessError}</p>}
            </section>
            <Suspense fallback={null}><SharedCollections key={userId} userId={userId}
              showDetail={!selectedCollection} initialId={sharedCollectionId} onOpen={id => {setSharedCollectionId(id);setCollectionId('')}} /></Suspense>
            {selectedCollection && <section className='profile-collection-cover' aria-label={selectedCollection.name}>
              <div className='profile-collection-cover-heading'><h3>{selectedCollection.name}</h3>
                <button type='button' className='workspace-back' onClick={() => setCollectionId('')}><ArrowLeft size={15} />К коллекциям</button>
              </div>
              <Suspense fallback={null}><PersonalCollection key={selectedCollection.id} owner={userId}
                showSearch={addingToTape === selectedCollection.id} collection={selectedCollection}
                onDeleted={() => setCollectionId('')} /></Suspense>
              <div className='workspace-film-grid profile-collection-grid'>
                <button className='profile-collection-add' type='button' aria-expanded={addingToTape === selectedCollection.id}
                  onClick={() => setAddingToTape(value => value === selectedCollection.id ? undefined : selectedCollection.id)}>
                  <Plus aria-hidden='true' />Добавить фильм</button>
                {shown.map(item => <PosterTile key={item.id} data={item}
                  onRemove={() => library.setCollectionFilm(selectedCollection.id, item.id, false)} />)}
              </div>
              <CatalogPagination page={currentPage} total={films.length} onChange={number => { setPage(number); onScrollTop() }} />
            </section>}
            </div>
          </section>
}

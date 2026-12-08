import {useMemo} from 'react'
import {Heart,CheckCheck} from 'lucide-react'
import {useLibrary,type FilmEntry} from '@/store/library'
import {showToast} from '@/store/toast'
import {Film} from '@/vf/utils/films'
import {snapshotFilm} from '@/utils/film-presentation'
import type {CatalogSummary} from '../views/film/view/local-catalog'

// An explicit manual unwatched flag overrides historic playback completion.
export function franchiseWatched(entry?:FilmEntry){
  return entry?.watched??!!entry?.playback?.movie?.completed
}
export function ShelfFilmMarks({item}:{item:CatalogSummary}){
  const entry=useLibrary(s=>s.films[item.id])
  const film=useMemo(()=>new Film(item),[item])
  const watched=franchiseWatched(entry)
  function toggle(key:'favorite'|'watched'){
    const library=useLibrary.getState()
    const current=library.films[item.id]
    const next=key==='watched'?!franchiseWatched(current):!current?.favorite
    library.updateFilm(item.id,{[key]:next,details:current?.details??snapshotFilm(film)})
    if(!useLibrary.getState().error)showToast(key==='favorite'?(next?'Добавлено в «Любимое»':'Убрано из «Любимого»'):(next?'Отмечено как просмотренное':'Отметка просмотра снята'),next?'accent':'default')
  }
  return <div className='workspace-tile-actions hive-shelf-actions' role='group' aria-label={'Отметки: '+item.title}>
      <button type='button' aria-label='Любимое' title='Любимое' aria-pressed={!!entry?.favorite} onClick={()=>toggle('favorite')}><Heart size={16} aria-hidden='true' fill={entry?.favorite?'currentColor':'none'}/></button>
      <button type='button' aria-label='Просмотрено' title='Просмотрено' aria-pressed={watched} onClick={()=>toggle('watched')}><CheckCheck size={16} aria-hidden='true' strokeWidth={watched?2.8:1.6}/></button>
    </div>
}

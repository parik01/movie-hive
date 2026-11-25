import { useEffect, useRef, useState } from 'react'
import { emptyLibrary, parseLibrary, snapshotLibrary, useLibrary, type FilmEntry, type LibraryData } from '@/store/library'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/cmps/ui/select'
import type { CatalogSummary } from '../views/film/view/local-catalog'

type Source = 'letterboxd' | 'kinopoisk' | 'hive'
type ImportQuery = { title: string; year?: number; id?: number; imdb?: string; provider?: 'tmdb' | 'kinopoisk'; providerId?: number }
type Row = { query: ImportQuery; entry: FilmEntry; matches: CatalogSummary[]; selected?: number }
const dateFormatter = new Intl.DateTimeFormat('sv-SE', { year: 'numeric', month: '2-digit', day: '2-digit' })

function saveDownload(content: string, mime: string, name: string) {
  const url = URL.createObjectURL(new Blob([content], { type: mime }))
  const button = document.createElement('a')
  button.href = url
  button.download = name
  button.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function csvField(value: string | number) {
  const text = String(value)
  const safe = typeof value === 'string' && /^[\s]*[=+@-]/.test(text) ? "'" + text : text
  return '"' + safe.replaceAll('"', '""') + '"'
}

function exportCsv(library: LibraryData) {
  const header = ['Movie Hive ID', 'Name', 'Year', 'IMDb ID', 'Watched', 'Watched Date', 'Rating', 'Review', 'Watchlist', 'Favorite']
  const records = Object.entries(library.films).map(([id, entry]) => [
    Number(id), String(entry.details?.title ?? ''), Number(entry.details?.release_year) || '',
    String(entry.details?.imdb_id ?? ''), entry.watched ? 1 : 0,
    entry.watchedAt && Number.isFinite(entry.watchedAt) && entry.watchedAt <= 8.64e15 ? dateFormatter.format(entry.watchedAt) : '',
    entry.rating || '', entry.review ?? '', entry.watchlist ? 1 : 0, entry.favorite ? 1 : 0,
  ])
  return '\ufeff' + [header, ...records].map(record => record.map(csvField).join(',')).join('\r\n')
}

function readCsv(content: string) {
  const clean = content.replace(/^\ufeff/, '')
  const header = clean.split(/\r?\n/, 1)[0]
  const separators = [',', ';', '\t']
  const delimiter = separators.sort((a, b) => header.split(b).length - header.split(a).length)[0]
  const records: string[][] = []
  let row: string[] = [], field = '', quoted = false
  for (let i = 0; i < clean.length; i++) {
    const character = clean[i]
    if (character === '"') {
      if (quoted && clean[i + 1] === '"') { field += '"'; i++ }
      else if (quoted || !field) quoted = !quoted
      else field += '"'
    } else if (!quoted && (character === delimiter || character === '\n' || character === '\r')) {
      row.push(field)
      field = ''
      if (character !== delimiter) {
        if (character === '\r' && clean[i + 1] === '\n') i++
        if (row.some(value => value.trim())) records.push(row)
        row = []
      }
    } else field += character
  }
  if (quoted) throw new Error('В CSV не закрыто поле в кавычках')
  if (field || row.length) records.push([...row, field])
  if (records.length < 2 || records[0].length < 2) throw new Error('CSV не содержит строк библиотеки')
  if (records.length > 10_001) throw new Error('Разделите CSV на файлы до 10 000 строк')
  return records
}

function parseDate(input: string) {
  const iso = /^(\d{4})-(\d{2})-(\d{2})(?:$|[ T])/.exec(input)
  const local = /^(\d{2})\.(\d{2})\.(\d{4})(?:$|\s)/.exec(input)
  if (!iso && !local) return
  const [year, month, day] = (iso ? iso.slice(1) : [local![3], local![2], local![1]]).map(Number)
  const date = new Date(year, month - 1, day, 12)
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day && date.getTime() > 0 ? date.getTime() : undefined
}

const integer = (text: string) => /^-?\d{1,15}$/.test(text) && Number.isSafeInteger(Number(text)) && Number(text) !== 0 ? Number(text) : undefined
const truthy = (text: string) => /^(1|true|yes|да)$/i.test(text)
const headerKey = (text: string) => text.trim().toLocaleLowerCase('ru').replace(/[_-]+/g, ' ').replace(/\s+/g, ' ')
const cleanCell = (text: string) => text.replace(/^'(?=[\s]*[=+@-])/, '').trim()

function csvRows(contents: string, source: Source, watchlist: boolean): Row[] {
  const [header, ...records] = readCsv(contents)
  const fields = header.map(headerKey)
  return records.flatMap(record => {
    const get = (...aliases: string[]) => {
      const index = fields.findIndex(name => aliases.includes(name))
      return index < 0 ? '' : cleanCell(record[index] ?? '')
    }
    const id = source === 'hive' ? integer(get('movie hive id')) : undefined
    const title = get('name', 'title', 'original title', 'название', 'название фильма', 'фильм', 'оригинальное название').slice(0, 220)
    const year = integer(get('year', 'release year', 'год', 'год выпуска'))
    const link = get('kinopoisk url', 'url', 'ссылка', 'ссылка на фильм')
    const kinopoiskId = integer(get('kinopoisk id', 'id кинопоиска', 'id фильма')) ?? integer(/kinopoisk\.ru\/(?:film|series)\/(\d+)/i.exec(link)?.[1] ?? '')
    const tmdbId = integer(get('tmdb id', 'tmdb'))
    const imdb = /tt\d{5,12}/i.exec(get('imdb id', 'imdb', 'imdb url'))?.[0].toLowerCase()
    const providerId = tmdbId ?? kinopoiskId
    const provider = tmdbId ? 'tmdb' : 'kinopoisk'
    if (!id && !title && !imdb && !providerId) return []
    const stars = get('rating', 'rating5', 'оценка', 'ваша оценка', 'моя оценка')
    const tenScale = get('rating10') || (source === 'kinopoisk' ? stars : '')
    const rating = Number((tenScale || stars).replace(',', '.')) / (tenScale ? 2 : 1)
    const watchedAt = parseDate(get('watched date', 'дата просмотра'))
    const review = get('review', 'рецензия', 'отзыв', 'мнение').slice(0, 5000)
    const watched = source === 'hive' ? truthy(get('watched')) : !watchlist
    const entry: FilmEntry = { ...(watched && { watched: true }), ...(watched && watchedAt && { watchedAt }),
      ...(rating > 0 && rating <= 5 && { rating: Math.round(rating * 2) / 2 }), ...(review && { review }),
      ...((watchlist || truthy(get('watchlist', 'хочу посмотреть'))) && { watchlist: true }),
      ...(truthy(get('favorite', 'любимое')) && { favorite: true }) }
    return [{ query: { id, title, year, imdb, provider, providerId }, entry, matches: [] }]
  })
}

function readBackup(content: string) {
  const backup = parseLibrary(JSON.parse(content))
  const validId = (value: number) => Number.isSafeInteger(value) && value !== 0
  const validDate = (value: unknown) => typeof value === 'number' && Number.isFinite(value) && value > 0 && value <= 8.64e15
  const validMarker = (value: unknown) => {
    if (!value || typeof value !== 'object') return false
    const marker = value as { season?: unknown; episode?: unknown }
    return typeof marker.season === 'number' && Number.isSafeInteger(marker.season) && marker.season >= 0 &&
      typeof marker.episode === 'number' && Number.isSafeInteger(marker.episode) && marker.episode > 0
  }
  for (const [id, item] of Object.entries(backup.films)) {
    if (item?.details && typeof item.details === 'object' && !Array.isArray(item.details)) {
      item.details = Object.fromEntries(Object.entries(item.details).filter(([, value]) => value !== null))
      if (item.details.source_wikipedia && !/^https:\/\/[^/]+\.wikipedia\.org\//i.test(String(item.details.source_wikipedia))) delete item.details.source_wikipedia
    }
    if (!validId(Number(id)) || String(Number(id)) !== id || !item || typeof item !== 'object' || Array.isArray(item) ||
      item.review !== undefined && (typeof item.review !== 'string' || item.review.length > 5000) ||
      item.rating !== undefined && (typeof item.rating !== 'number' || !Number.isFinite(item.rating) || item.rating < 0 || item.rating > 5) ||
      item.watchedAt !== undefined && !validDate(item.watchedAt) || item.progressUpdatedAt !== undefined && !validDate(item.progressUpdatedAt) ||
      item.progress !== undefined && item.progress !== null && !validMarker(item.progress) ||
      [item.watched, item.favorite, item.watchlist, item.resumeHidden].some(value => value !== undefined && typeof value !== 'boolean') ||
      item.details !== undefined && (!item.details || typeof item.details !== 'object' || Array.isArray(item.details) || Number(item.details.id) !== Number(id) ||
        typeof item.details.title !== 'string' || Object.values(item.details).some(value => typeof value !== 'string' && (typeof value !== 'number' || !Number.isFinite(value)))))
      throw new Error('Некорректная запись в резервной копии')
    if (item.playback !== undefined && (!item.playback || typeof item.playback !== 'object' || Array.isArray(item.playback) ||
      Object.entries(item.playback).some(([key, position]) => !/^(movie|\d+:\d+)$/.test(key) || !position ||
        typeof position.time !== 'number' || !Number.isFinite(position.time) || position.time < 0 ||
        typeof position.duration !== 'number' || !Number.isFinite(position.duration) || position.duration < 0 ||
        typeof position.completed !== 'boolean' || !validDate(position.updatedAt) ||
        position.nextEpisode !== undefined && !validMarker(position.nextEpisode))))
      throw new Error('Некорректный прогресс в резервной копии')
  }
  for (const item of backup.collections) {
    if (!item || typeof item.id !== 'string' || !/^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i.test(item.id) ||
      typeof item.name !== 'string' || item.name.length > 60 || !Array.isArray(item.films) || !item.films.every(validId) ||
      item.description !== undefined && (typeof item.description !== 'string' || item.description.length > 280) ||
      item.coverId !== undefined && (!validId(item.coverId) || !item.films.includes(item.coverId))) throw new Error('Некорректная коллекция в резервной копии')
  }
  return backup
}

async function matchRows(rows: Row[], signal: AbortSignal) {
  const matched: Row[] = []
  for (let start = 0; start < rows.length; start += 96) {
    const batch = rows.slice(start, start + 96)
    const response = await fetch('/api/catalog/import-match', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(batch.map(item => item.query)), signal,
    })
    if (!response.ok) throw new Error('Сопоставление с Каталогом недоступно')
    const result = await response.json() as CatalogSummary[][]
    if (!Array.isArray(result) || result.length !== batch.length || result.some(items => !Array.isArray(items))) throw new Error('Каталог вернул неверный ответ')
    matched.push(...batch.map((row, index) => ({
      ...row, matches: result[index], selected: result[index].length === 1 ? result[index][0].id : undefined,
    })))
  }
  return matched
}

export function LibraryTransfer() {
  const owner = useLibrary(state => state.ownerId)
  const libraryFilms = useLibrary(state => state.films)
  const [source, setSource] = useState<Source>('letterboxd')
  const [watchlist, setWatchlist] = useState(false)
  const [rows, setRows] = useState<Row[]>()
  const [backup, setBackup] = useState<LibraryData>()
  const [page, setPage] = useState(1)
  const [note, setNote] = useState('')
  const request = useRef<AbortController>(undefined)
  const [busy, setBusy] = useState(false)
  useEffect(() => () => request.current?.abort(), [])
  const selected = rows?.filter(item => item.selected !== undefined) ?? []
  const conflicts = (entry: FilmEntry, id?: number) => id !== undefined && Object.keys(entry).some(key => {
    const field = key as keyof FilmEntry
    const value = libraryFilms[id]?.[field]
    return value !== undefined && value !== entry[field]
  })

  async function read(file: File) {
    request.current?.abort()
    const controller = new AbortController()
    request.current = controller
    setBackup(undefined)
    setRows(undefined)
    setPage(1)
    setNote('')
    setBusy(true)
    try {
      if (file.size > 20_000_000) throw new Error('Файл больше 20 МБ')
      const content = await file.text()
      if (controller.signal.aborted) return
      if (file.name.toLowerCase().endsWith('.json')) setBackup(readBackup(content))
      else {
        const data = csvRows(content, source, source !== 'hive' && (watchlist || /^watchlist\.csv$/i.test(file.name)))
        if (!data.length) throw new Error('Нет строк с названием или идентификатором')
        const result = await matchRows(data, controller.signal)
        if (!controller.signal.aborted) setRows(result)
      }
    } catch (error) { if (!controller.signal.aborted) setNote(error instanceof Error ? error.message : 'Не удалось прочитать файл') }
    finally { if (!controller.signal.aborted) { request.current = undefined; setBusy(false) } }
  }

  function apply() {
    const library = useLibrary.getState()
    if (library.ownerId !== owner) { setNote('Профиль изменился. Загрузите файл заново'); return }
    const data = backup ?? emptyLibrary()
    if (!backup) for (const row of selected) {
      const film = row.matches.find(item => item.id === row.selected)!
      const previous = data.films[film.id]
      data.films[film.id] = { ...previous, ...row.entry, details: film,
        ...(previous?.watchedAt && { watchedAt: Math.max(previous.watchedAt, row.entry.watchedAt ?? 0) }) }
    }
    if (!library.importBackup(data)) { setNote('Не удалось сохранить импорт'); return }
    setRows(undefined)
    setBackup(undefined)
    setNote('Импорт сохранён. При совпадениях текущие записи профиля сохранены.')
  }

  return <section className='profile-transfer' aria-label='Перенос библиотеки'>
    <h2>Перенос библиотеки</h2>
    <div className='profile-library-tools'>
      <button type='button' onClick={() => saveDownload(JSON.stringify(snapshotLibrary(useLibrary.getState()), null, 2), 'application/json', 'movie-hive-library.json')}>Скачать резервную копию JSON</button>
      <button type='button' onClick={() => saveDownload(exportCsv(snapshotLibrary(useLibrary.getState())), 'text/csv;charset=utf-8', 'movie-hive-library.csv')}>Скачать CSV</button>
    </div>
    <p>Импорт сначала показывает совпадения. Уже сохранённые оценки и отзывы имеют приоритет.</p>
    <div className='profile-library-tools'>
      <Select value={source} onValueChange={value => { setSource(value as Source); setRows(undefined) }} disabled={busy}>
        <SelectTrigger className='workspace-genre-trigger' aria-label='Источник CSV'><SelectValue /></SelectTrigger>
        <SelectContent className='workspace-genre-menu'>
          <SelectItem value='letterboxd'>Letterboxd</SelectItem><SelectItem value='kinopoisk'>Кинопоиск</SelectItem><SelectItem value='hive'>Movie Hive</SelectItem>
        </SelectContent>
      </Select>
      {source !== 'hive' && <label><input type='checkbox' disabled={busy} checked={watchlist} onChange={event => { setWatchlist(event.target.checked); setRows(undefined) }} /> Импортировать в «Хочу посмотреть»</label>}
      <label>Файл JSON или CSV <input type='file' accept='.json,.csv,application/json,text/csv' onChange={event => {
        const file = event.target.files?.[0]
        if (file) void read(file)
        event.target.value = ''
      }} /></label>
    </div>
    {busy && <p role='status'>Читаем файл и ищем совпадения…</p>}
    {backup && <p>Резервная копия: {Object.keys(backup.films).length} тайтлов, {backup.collections.length} коллекций и {backup.earnedTickets.length} билетов</p>}
    {rows && <>
      <p>К импорту: {selected.length} из {rows.length} · Без совпадений: {rows.filter(item => !item.matches.length).length} · Конфликты: {selected.filter(item => conflicts(item.entry, item.selected)).length}</p>
      <ul className='profile-import-preview'>
        {rows.slice((page - 1) * 30, page * 30).map((row, index) => <li key={index}>
          <strong>{row.query.title || row.query.imdb || row.query.id}{row.query.year ? ` · ${row.query.year}` : ''}</strong>
          {row.matches.length ? <Select value={row.selected === undefined ? 'skip' : String(row.selected)} onValueChange={value => {
            const indexInFile = (page - 1) * 30 + index
            setRows(old => old?.map((item, position) => position === indexInFile ? { ...item, selected: value === 'skip' ? undefined : Number(value) } : item))
          }}>
            <SelectTrigger aria-label={`Совпадение для ${row.query.title || row.query.id}`}><SelectValue /></SelectTrigger>
            <SelectContent className='workspace-genre-menu'><SelectItem value='skip'>Пропустить</SelectItem>
              {row.matches.map(item => <SelectItem key={item.id} value={String(item.id)}>{item.title} {item.release_year || ''}</SelectItem>)}
            </SelectContent>
          </Select> : <span>Совпадений нет</span>}
          {conflicts(row.entry, row.selected) && <small>Уже есть запись. Существующие поля сохранятся.</small>}
        </li>)}
      </ul>
      {rows.length > 30 && <nav className='profile-library-tools' aria-label='Страницы предпросмотра'>
        <button type='button' disabled={page === 1} onClick={() => setPage(value => value - 1)}>Назад</button>
        <span>{page} из {Math.ceil(rows.length / 30)}</span>
        <button type='button' disabled={page * 30 >= rows.length} onClick={() => setPage(value => value + 1)}>Далее</button>
      </nav>}
    </>}
    {(backup || selected.length > 0) && <button type='button' className='workspace-primary' disabled={busy} onClick={apply}>Подтвердить импорт</button>}
    {note && <p role='status'>{note}</p>}
  </section>
}

import {episodeResumeTarget,sameEpisode} from './episode-resume'
import { useEffect, useRef, useState } from 'react'
import { getPersistentSettings } from '@/utils/settings'
import { Bookmark, Check, Film as FilmIcon } from 'lucide-react'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/cmps/ui/select'
import { episodeKey, isEpisodeComplete, type EpisodeProgress, type FilmEntry } from '@/store/library'
import { fetchProviderEpisodes, mergeEpisodeLists, isCombinedRangers, rangerSeasonLabel, requestedSeriesEpisodes, type CatalogEpisode } from './episode-provider'

const PAGE_SIZE = 12

function EpisodeArt({ image, fallback }: { image?: string; fallback: string }) {
  const [failed, setFailed] = useState<string[]>([])
  const src = image && !failed.includes(image) ? image : fallback && !failed.includes(fallback) ? fallback : ''
  return <span className='film-episode-art' data-fallback={src !== image || undefined}>
    {src ? <img key={src} src={src} alt='' loading='lazy' decoding='async' width={256} height={144}
      onError={() => setFailed(current => [...current, src])} /> : <FilmIcon size={24} aria-hidden='true' />}
  </span>
}

export function EpisodeGrid({ episodes, selected, entry, fallback, disabled, onSelect, onMarkResume, onEnrich, filmId, title, imdbId, tvmazeId }: {
  filmId: number
  title: string
  imdbId?: string
  tvmazeId?: number
  onEnrich: (episodes: CatalogEpisode[]) => void
  episodes: CatalogEpisode[]
  selected: EpisodeProgress
  entry?: FilmEntry
  fallback: string
  disabled: boolean
  onSelect: (episode: EpisodeProgress) => void
  onMarkResume: (episode: EpisodeProgress) => void
}) {
  const readSeason = () => { const raw = new URLSearchParams(location.search).get('season'); const value = Number(raw); return raw !== null && raw !== '' && location.pathname === '/film/' + filmId && Number.isSafeInteger(value) && value >= 0 && value <= 9999 ? value : undefined }
  const [opened, setOpened] = useState<number | undefined>(readSeason)
  const [season, setSeason] = useState(opened ?? selected.season)
  const section = useRef<HTMLElement>(null)
  const openSeason = (value?: number) => {
    setOpened(value); setSeason(value ?? selected.season); setPage(undefined)
    if (location.pathname === '/film/' + filmId) {
      const url = new URL(location.href)
      if (value !== undefined) url.searchParams.set('season', String(value)); else url.searchParams.delete('season')
      history.pushState(history.state, '', url.pathname + url.search + url.hash)
    }
  }
  useEffect(() => {
    const restore = () => { const value = readSeason(); setOpened(value); setSeason(value ?? selected.season); setPage(undefined) }
    window.addEventListener('popstate', restore)
    return () => window.removeEventListener('popstate', restore)
  }, [filmId, selected.season])
  useEffect(() => { if (opened !== undefined) section.current?.scrollIntoView({ block: 'start' }) }, [opened])
  useEffect(() => { if (opened === undefined) { setSeason(selected.season); setPage(undefined) } }, [selected.season, selected.episode, opened])
  const [hideSpoilers, setHideSpoilers] = useState(() => getPersistentSettings().hideEpisodeSpoilers !== false)
  const [page, setPage] = useState<number>()
  const [enriched, setEnriched] = useState<CatalogEpisode[]>()
  useEffect(() => {
    if (opened === undefined || enriched !== undefined || (filmId <= -2000000 && !tvmazeId) || episodes.every(item=>item.seasonPoster || item.seasonPremiere || item.airdate)) return
    const controller = new AbortController()
    fetchProviderEpisodes(filmId, imdbId, AbortSignal.any([controller.signal, AbortSignal.timeout(8000)]), tvmazeId).then(items => { if (!controller.signal.aborted) { setEnriched(items); if (items.length) onEnrich(items) } }).catch(() => { if (!controller.signal.aborted) setEnriched([]) })
    return () => controller.abort()
  }, [opened, enriched, filmId, imdbId, tvmazeId, episodes, onEnrich])
  const allEpisodes = requestedSeriesEpisodes(filmId,imdbId,mergeEpisodeLists(episodes, enriched),tvmazeId)
  const seasons = [...new Set(allEpisodes.map(item => item.season))]
  const originalMoneyHeist = (imdbId === 'tt6468322' || filmId === -1027436) && seasons.includes(1) && !seasons.includes(2) && seasons.includes(3) && allEpisodes.filter(item => item.season === 1).length === 15
  const seasonLabel = (number: number) => (isCombinedRangers(filmId,imdbId,tvmazeId)?rangerSeasonLabel(number):undefined) ?? (number === 0 ? 'Спецвыпуски' : originalMoneyHeist ? (number === 1 ? 'Части 1–2 (оригинал)' : 'Часть ' + number) : 'Сезон ' + number)
  const seasonEpisodes = allEpisodes.filter(item => item.season === season)
  const resumeTarget=episodeResumeTarget(entry,allEpisodes)
  const pageTarget=resumeTarget?.season===season?resumeTarget:selected
  const selectedIndex = season === pageTarget.season ? seasonEpisodes.findIndex(item => item.episode === pageTarget.episode) : 0
  const currentPage = page ?? Math.floor(Math.max(0, selectedIndex) / PAGE_SIZE)
  const count = allEpisodes.filter(item => isEpisodeComplete(entry, item)).length
  const completed = seasonEpisodes.filter(item => isEpisodeComplete(entry, item)).length
  const seasonInfo = seasonEpisodes.find(item => item.seasonPoster) ?? seasonEpisodes.find(item => item.seasonPremiere || item.airdate)
  const ratings = seasonEpisodes.map(item => item.rating).filter((value): value is number => typeof value === 'number' && Number.isFinite(value) && value > 0)
  const year = (seasonInfo?.seasonPremiere || seasonInfo?.airdate)?.slice(0,4)
  const next = seasonEpisodes.find(item=>sameEpisode(item,resumeTarget)) ?? seasonEpisodes.find(item => !isEpisodeComplete(entry, item)) ?? seasonEpisodes[0]
  return <section ref={section} className='film-episode-grid' data-season-page={opened !== undefined || undefined} aria-label={opened !== undefined ? 'Страница сезона' : 'Серии'}>
    {opened !== undefined ? <div className='film-season-hero'><button type='button' onClick={() => openSeason()}>← Все сезоны</button><div className='film-season-heading'>{(seasonInfo?.seasonPoster || fallback) && <img src={seasonInfo?.seasonPoster || fallback} alt={seasonInfo?.seasonPoster ? 'Постер сезона' : 'Постер сериала'} loading='lazy'/>}<div><small>{title}</small><h3>{seasonLabel(season)}</h3><p>{year && year + ' · '}{seasonEpisodes.length} серий{ratings.length > 0 && ' · Средняя оценка серий ' + (ratings.reduce((a,b)=>a+b,0)/ratings.length).toFixed(1)}</p><progress value={completed} max={seasonEpisodes.length || 1}/><p>{completed} из {seasonEpisodes.length} просмотрено</p>{next && <button type='button' className='film-card-jump' disabled={disabled} onClick={() => onSelect(next)}>{sameEpisode(next,resumeTarget)?'Продолжить с серии '+next.episode:completed === seasonEpisodes.length ? 'Пересмотреть сезон' : 'Продолжить сезон'}</button>}</div></div></div> : <div className='film-season-list' role='group' aria-label='Сезоны'>{seasons.map(number => {
      const items = allEpisodes.filter(item => item.season === number)
      const done = items.filter(item => isEpisodeComplete(entry, item)).length
      return <button type='button' key={number} aria-pressed={season === number} onClick={() => { setSeason(number); setPage(undefined) }}>
        <strong>{seasonLabel(number)}</strong><small>{resumeTarget?.season === number ? `Остановились на ${resumeTarget.episode}` : done === items.length && done ? 'Просмотрен' : done ? `${done} из ${items.length}` : `${items.length} серий`}</small>
      </button> })}</div>}
    {originalMoneyHeist && <p className='film-card-hint'>Первые две части объединены в 15 оригинальных испанских серий. Части 3–5 сохранены с исходной нумерацией.</p>}
    <div className='film-episode-grid-heading'>
      <h4>Серии <small>{count} из {allEpisodes.length} просмотрено</small></h4>
      <label className='film-spoiler-toggle'><input type='checkbox' checked={hideSpoilers} onChange={event => setHideSpoilers(event.target.checked)} /> Без спойлеров</label>
      {opened === undefined ? <button type='button' className='film-season-about' onClick={() => openSeason(season)}>О сезоне</button> : seasons.length > 1 && <Select value={String(season)} onValueChange={value => { if (opened !== undefined) openSeason(Number(value)); else { setSeason(Number(value)); setPage(undefined) } }}>
        <SelectTrigger className='film-card-quality-trigger' aria-label='Сезон'><SelectValue /></SelectTrigger>
        <SelectContent className='workspace-genre-menu film-card-quality-menu'>
          {seasons.map(number => <SelectItem key={number} value={String(number)}>{seasonLabel(number)}</SelectItem>)}
        </SelectContent>
      </Select>}
    </div>
    <div className='film-episode-tiles'>
      {seasonEpisodes.slice(currentPage * PAGE_SIZE, (currentPage + 1) * PAGE_SIZE).map(item => {
        const key = episodeKey(item.season, item.episode)
        const position = entry?.playback?.[key]
        const complete = isEpisodeComplete(entry, item)
        const concealed = hideSpoilers && !complete
        const resumeHere=sameEpisode(item,resumeTarget)
        return <article key={key} className='film-episode-tile-wrap' data-resume={resumeHere||undefined}><button type='button' className='film-episode-tile' disabled={disabled}
          aria-pressed={selected.season === item.season && selected.episode === item.episode}
          onClick={() => onSelect(item)}>
          <EpisodeArt key={key} image={concealed ? undefined : item.image} fallback={fallback} />
          {!complete && !!position?.duration && <progress aria-label='Прогресс серии' value={position.time} max={position.duration} />}
          <span className='film-episode-label'>
            <span>{item.episode}. {concealed ? 'Серия' : item.name || 'Серия'}{opened && item.runtime ? ' · ' + item.runtime + ' мин' : ''}</span>
            {complete && <Check size={14} aria-label='Просмотрено' />}
          </span>
        </button>
        <button type='button' className='film-episode-resume-mark' aria-label={'Продолжить с серии '+item.episode} title='Отметить место остановки' aria-pressed={resumeHere} disabled={disabled} onClick={()=>onMarkResume(item)}><Bookmark size={16} fill={resumeHere?'currentColor':'none'} aria-hidden='true'/></button>
        {resumeHere&&<span className='film-episode-resume-label'>Продолжить отсюда</span>}
        </article>
      })}
    </div>
    {seasonEpisodes.length > PAGE_SIZE && <div className='film-episode-pages'>
      <button type='button' disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}>← Назад</button>
      <span>{currentPage * PAGE_SIZE + 1}–{Math.min((currentPage + 1) * PAGE_SIZE, seasonEpisodes.length)} из {seasonEpisodes.length}</span>
      <button type='button' disabled={(currentPage + 1) * PAGE_SIZE >= seasonEpisodes.length} onClick={() => setPage(currentPage + 1)}>Далее →</button>
    </div>}
  </section>
}

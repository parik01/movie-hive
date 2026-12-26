import { choosePlot, cleanPlot, isRussianPlot } from './catalog-plot'
import { applyCrossTypeMovieAliases } from './catalog-cross-type-aliases'
import { existsSync, readFileSync } from 'node:fs'
import { restoreRecognizedMovies } from './app/cmps/views/film/view/catalog-recognition'
import { curatedFranchises, curatedFranchiseMovies, franchiseSearchAliases } from './app/cmps/views/film/view/curated-franchises'
import { animeSeriesRegistry, animeStoryGroups, duplicateAnimeIds } from './app/cmps/views/film/view/anime-series-registry'
import { jojoSeries, jojoCombinedId, jojoCombinedSeasons } from './app/cmps/views/film/view/jojo-series'
import { narutoMovies, narutoMovieMalIds } from './app/cmps/views/film/view/naruto-movies'
import { catalogAdditions, familyUniverseAdditions, verifiedUniverseAdditions, childhoodCartoonAdditions } from './app/cmps/views/film/view/catalog-additions'
import type { CatalogFilm } from './app/cmps/views/film/view/local-catalog'
import { cinemaUniverses } from './app/cmps/views/film/view/cinema-universes'
import { extraSeriesIdentities } from './app/cmps/views/film/view/connected-stories'
import { mergeSeasonCounts } from './app/cmps/views/film/view/episode-provider'
import { restoreImportedTvmazeIds, applyVerifiedSeasonSnapshots, type VerifiedSeasonSnapshot } from './catalog-season-metadata'


// A frozen list of metadata-only identity cross-references. Never replace a
// valid identity or change a local card ID, and reject conflicting candidates.
export type CatalogIdentityRecord = {id:number;kind:string;type:string;year:number;original_title:string;imdb_id:string;source:string;source_id:number;source_property:'P4947'|'P4983'|'P8600'}
export function applyVerifiedCatalogIdentities(catalog: CatalogFilm[], records: CatalogIdentityRecord[]) {
  const byId = new Map(catalog.map(film => [film.id,film]))
  const valid = (value:unknown) => /^tt\d{5,12}$/.test(String(value??''))
  const used = new Set(catalog.filter(film => !film.catalog_duplicate_of && valid(film.imdb_id)).map(film => String(film.imdb_id)))
  const counts = new Map<string,number>(), localCounts = new Map<number,number>()
  for(const record of records){counts.set(record.imdb_id,(counts.get(record.imdb_id)??0)+1);localCounts.set(record.id,(localCounts.get(record.id)??0)+1)}
  let applied=0
  for(const record of records){
    const film=byId.get(record.id)
    if(!film||film.catalog_duplicate_of||valid(film.imdb_id)||!valid(record.imdb_id)||used.has(record.imdb_id)||counts.get(record.imdb_id)!==1||localCounts.get(record.id)!==1)continue
    if(film.kind!==record.kind||film.tmdb_type!==record.type||Number(film.release_year)!==record.year||film.original_title!==record.original_title)continue
    if(!Number.isSafeInteger(record.source_id)||record.source_id<1||!/^https:\/\/(?:www\.wikidata\.org\/wiki\/Q\d+|www\.imdb\.com\/title\/tt\d+\/?|www\.tvmaze\.com\/shows\/\d+|www\.themoviedb\.org\/(?:movie|tv)\/\d+)$/u.test(record.source))continue
    if(record.source.startsWith('https://www.imdb.com/title/')&&record.source.replace(/\/$/,'')!=='https://www.imdb.com/title/'+record.imdb_id)continue
    if(record.source.startsWith('https://www.tvmaze.com/shows/')&&(record.source_property!=='P8600'||record.source!=='https://www.tvmaze.com/shows/'+record.source_id))continue
    const maze=Number(film.tvmaze_id)||(film.id<=-1000000&&film.id>-2000000?-1000000-film.id:0)
    const anchored=record.source_property==='P4947'?film.tmdb_type==='movie'&&Number(film.tmdb_id)===record.source_id:record.source_property==='P4983'?film.tmdb_type==='tv'&&Number(film.tmdb_id)===record.source_id:record.source_property==='P8600'&&film.tmdb_type==='tv'&&maze===record.source_id
    if(!anchored)continue
    film.imdb_id=record.imdb_id;film.source_identity_metadata=record.source
    used.add(record.imdb_id);applied++
  }
  return applied
}


// Verified poster links are a fallback for missing artwork only. Keep the
// original poster when it is present, and bind each link to exact movie metadata.
export type CatalogPosterRecord={id:number;imdb_id:string;year:number;original_title:string;source:string;poster_url:string}
export function applyVerifiedCatalogPosters(catalog:CatalogFilm[],records:CatalogPosterRecord[]){
  const byId=new Map(catalog.map(f=>[f.id,f]));let applied=0
  for(const record of records){
    const film=byId.get(record.id)
    if(!film||film.catalog_duplicate_of||film.tmdb_type!=='movie'||film.imdb_id!==record.imdb_id||Number(film.release_year)!==record.year||film.original_title!==record.original_title||film.poster_path||(film.poster_url&&film.poster_url!=='/api/catalog/poster?id='+film.id))continue
    try{
      const poster=new URL(record.poster_url),source=new URL(record.source)
      if(poster.protocol!=='https:'||!['upload.wikimedia.org','thumb.wikimedia.org'].includes(poster.hostname)||poster.username||poster.password||poster.port||poster.search||poster.hash||!/^\/wikipedia\//.test(poster.pathname)||! /\.(?:jpg|jpeg|png|webp)$/i.test(poster.pathname))continue
      if(source.protocol!=='https:'||!['ru.wikipedia.org','en.wikipedia.org'].includes(source.hostname)||!source.pathname.startsWith('/wiki/')||source.username||source.password||source.port)continue
      film.poster_url=record.poster_url;film.source_poster=record.source;applied++
    }catch{continue}
  }
  return applied
}

// Shared metadata snapshot for Vite and the isolated preview catalog API.
export function loadCatalogData(workRoot: URL) {
  const russianLabels = JSON.parse(readFileSync(new URL('catalog-data/tmdb-russian-labels-v7.json', workRoot), 'utf8')) as Record<string, { title: string }>
  russianLabels['635910'] = { title: 'Последнее путешествие «Деметра»' }
  const curatedCatalog = JSON.parse(readFileSync(new URL('reference-adapter/src/catalog.json', workRoot), 'utf8')) as { id: number; tmdbId?: number; title: string; original: string; kind: string; year: number; genres: string[]; cast: string[]; description: string; posterSource: string; rating?: number }[]
  for (const film of curatedCatalog) if (film.tmdbId) russianLabels[String(film.tmdbId)] = { title: film.title }
  const originalMetadata = JSON.parse(readFileSync(new URL('catalog-data/reference-metadata.json', workRoot), 'utf8')) as Record<string, string | number>[]
  const metadataById = new Map(originalMetadata.map(film => [Number(film.id), film]))
  // IMDb IDs verified against the TVmaze records in the curated catalog.
  const curatedImdbIds: Record<number, string> = {
    42: 'tt0903747', 43: 'tt4574334', 44: 'tt5753856', 45: 'tt2560140',
    46: 'tt0877057', 47: 'tt0213338', 48: 'tt11126994',
  }
  const localCatalog = curatedCatalog.flatMap<CatalogFilm>(film => {
    const metadata = film.tmdbId ? metadataById.get(film.tmdbId) : undefined
    if (film.kind !== 'movie') return [{
      id: -100000 - film.id, title: film.title, original_title: film.original,
      kind: film.kind, release_year: film.year, genres: film.genres.map(genre => genre === 'Science-Fiction' ? 'Science Fiction' : genre).join(', '),
      vote_average: '', popularity: 0, poster_path: '', poster_url: film.posterSource,
      backdrop_path: '', imdb_id: curatedImdbIds[film.id] ?? '', tagline: '', overview: film.description,
      cast: film.cast.join('|'),
    }]
    return metadata ? [{
      id: Number(metadata.id), title: film.title, original_title: metadata.title, kind: 'movie', release_year: metadata.release_year,
      vote_average: metadata.vote_average, popularity: metadata.popularity,
      poster_path: metadata.poster_path, backdrop_path: metadata.backdrop_path,
      genres: metadata.genres, imdb_id: metadata.imdb_id, tagline: metadata.tagline,
      overview: film.description || metadata.overview, cast: film.cast.join('|'),
    }] : []
  })
  const universeAdditions: [number, string][] = [
    [671, 'Гарри Поттер и философский камень'],
    [12444, 'Гарри Поттер и Дары Смерти: Часть 1'],
    [259316, 'Фантастические твари и где они обитают'],
    [338952, 'Фантастические твари: Преступления Грин-де-Вальда'],
    [338953, 'Фантастические твари: Тайны Дамблдора'],
    [559969, 'Эль Камино: Во все тяжкие'],
  ]
  for (const [id, title] of universeAdditions) {
    const source = metadataById.get(id)
    if (!source || localCatalog.some(film => film.id === id)) continue
    localCatalog.push({ ...source, id, title, original_title: source.title, kind: 'movie', cast: '' })
    russianLabels[String(id)] = { title }
  }
  const collectionByFilm = JSON.parse(readFileSync(new URL('catalog-data/film-collections.json', workRoot), 'utf8')) as Record<string, number>
  const catalogOverrides = JSON.parse(readFileSync(new URL('catalog-data/expansion-existing.json', workRoot), 'utf8')) as Record<string, Partial<CatalogFilm>>
  const extraMovies = JSON.parse(readFileSync(new URL('catalog-data/expansion-movies.json', workRoot), 'utf8')) as CatalogFilm[]
  const extraShows = JSON.parse(readFileSync(new URL('catalog-data/expansion-tvmaze.json', workRoot), 'utf8')) as CatalogFilm[]
  const tvTitlesPath = new URL('catalog-data/tv-russian-titles.json', workRoot)
  const tvTitles = existsSync(tvTitlesPath) ? JSON.parse(readFileSync(tvTitlesPath, 'utf8')) as Record<string, string> : {}
  for (const film of extraShows) {
    if (tvTitles[String(film.id)]) film.title = tvTitles[String(film.id)]
  }
  const extraAnime = JSON.parse(readFileSync(new URL('catalog-data/expansion-anime.json', workRoot), 'utf8')) as CatalogFilm[]
  const animeTitles = JSON.parse(readFileSync(new URL('catalog-data/anime-russian-titles.json', workRoot), 'utf8')) as Record<string, string>
  for (const film of extraAnime) {
    if (animeTitles[String(film.id)]) film.title = animeTitles[String(film.id)]
  }
  for (const film of localCatalog) {
    if (film.kind === 'movie') Object.assign(film, { tmdb_id: film.id, tmdb_type: 'movie' })
    Object.assign(film, catalogOverrides[film.id])
  }
  localCatalog.push(...extraMovies, ...extraShows, ...extraAnime)
  const runtimePath = new URL('catalog-data/catalog-runtime.json', workRoot)
  const runtimeById = existsSync(runtimePath)
    ? JSON.parse(readFileSync(runtimePath, 'utf8')) as Record<string, [string, number, number]>
    : {}
  for (const film of localCatalog) {
    const known = runtimeById[film.id] ?? runtimeById[Number(film.tmdb_id)]
    if (!known || known[0] !== film.imdb_id) continue
    if (known[1] && !film.runtime) film.runtime = known[1]
    if (known[2]) film.adult = 1
  }
  const wikiPath = new URL('catalog-data/russian-wikidata.json', workRoot)
  const wikiData = existsSync(wikiPath)
    ? JSON.parse(readFileSync(wikiPath, 'utf8')) as Record<string, { title?: string; overview?: string; wikipedia?: string }>
    : {}
  for (const film of localCatalog) {
    if (film.overview && !film.source_wikipedia) film.game_plot = film.overview
    const localized = wikiData[String(film.id)]
    if (!localized) continue
    if (localized.title && !/[А-Яа-яЁё]/.test(film.title)) film.title = localized.title
    if (localized.overview && !/[А-Яа-яЁё]/.test(String(film.overview || ''))) {
      film.overview = localized.overview
      if (localized.wikipedia) film.source_wikipedia = localized.wikipedia
    }
  }
  const filmCredits = JSON.parse(readFileSync(new URL('catalog-data/film-credits.json', workRoot), 'utf8')) as Record<string, { director: string; cast: string; photos?: Record<string, string> }>
  const additionalActors = JSON.parse(readFileSync(new URL('catalog-data/wikidata-actors.json', workRoot), 'utf8')) as Record<string, string>
  const tmdbLocalizationPath = new URL('catalog-data/tmdb-localization.json', workRoot)
  const tmdbLocalization = existsSync(tmdbLocalizationPath)
    ? JSON.parse(readFileSync(tmdbLocalizationPath, 'utf8')) as Record<string, Partial<CatalogFilm>>
    : {}
  for (const film of localCatalog) {
    if (film.tmdb_type !== 'movie') continue
    const currentMetadata = metadataById.get(Number(film.tmdb_id))
    if (currentMetadata?.poster_path) film.poster_path = String(currentMetadata.poster_path)
    const credits = filmCredits[String(film.tmdb_id)]
    if (credits) {
      film.director = credits.director
      film.people_photos = JSON.stringify(credits.photos ?? {})
      if (!film.cast) film.cast = credits.cast
    }
    if (!film.cast && additionalActors[String(film.tmdb_id)]) film.cast = additionalActors[String(film.tmdb_id)]
  }
  for (const film of localCatalog) {
    const localized = tmdbLocalization[String(film.id)]
    if (!localized) continue
    if (localized.title && !/[А-Яа-яЁё]/.test(film.title)) film.title = String(localized.title)
    if (localized.overview && !/[А-Яа-яЁё]/.test(String(film.overview || ''))) {
      film.overview = localized.overview
      film.source_wikipedia = ''
      film.game_plot = localized.overview
    }
    // Provider plot outranks a Wikipedia lead, even when the lead is Russian.
    if (localized.overview) {
      const plot=choosePlot(film.source_wikipedia ? localized.overview : film.overview, localized.overview, film.game_plot)
      if(plot && plot!==film.overview){film.overview=plot;film.source_wikipedia='';film.game_plot=plot}
    }
    if (!film.cast && localized.cast) film.cast = String(localized.cast)
    if (!film.director && localized.director) film.director = localized.director
    if (!film.people_photos && localized.people_photos) film.people_photos = localized.people_photos
    if (!film.tmdb_id && localized.tmdb_id) film.tmdb_id = localized.tmdb_id
  }
  const localizedDetails: Record<number, { title: string; overview: string }> = {
    11660: { title: 'Преследование', overview: 'Молодой писатель следит за незнакомцами на улицах Лондона и оказывается втянут в преступный мир.' },
    9289: { title: 'Самый длинный день', overview: 'История высадки союзников в Нормандии 6 июня 1944 года, показанная с разных сторон.' },
    43629: { title: 'Жук-скакун', overview: 'Мужчина пытается поймать насекомое в своей квартире.' },
    423204: { title: 'Падение Ангела', overview: 'Агента секретной службы обвиняют в покушении на президента. Спасаясь от преследования, он пытается выяснить правду.' },
  }
  for (const item of catalogAdditions) {
    const existing = localCatalog.find(film => film.id === item.id || (film.tmdb_type === item.tmdb_type && ((item.tmdb_id && film.tmdb_id === item.tmdb_id) || (item.imdb_id && film.imdb_id === item.imdb_id))))
    if (!existing) localCatalog.push({ ...item })
    else {
      // Preserve existing local IDs, user history and provider metadata.
      for (const [key, value] of Object.entries(item)) if (key !== 'id' && key !== 'tmdb_seasons' && !existing[key] && value !== '') existing[key] = value
      const seasons = mergeSeasonCounts(existing.tmdb_seasons, item.tmdb_seasons)
      if (seasons) existing.tmdb_seasons = seasons
    }
  }
  const importedCatalog = ['recent-movies', 'recent-series', 'historical-movies', 'historical-series', 'historical-series-tvmaze'].flatMap(name => {
    const path = new URL(`catalog-data/${name}.json`, workRoot)
    return existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) as CatalogFilm[] : []
  })
  const existingIds = new Set(localCatalog.map(film => film.id))
  const existingById = new Map(localCatalog.map(film => [film.id, film]))
  const mediaType = (film: CatalogFilm) => film.tmdb_type || (film.kind === 'tv' || film.kind === 'anime' ? 'tv' : 'movie')
  const tmdbKey = (film: CatalogFilm) => `${mediaType(film)}:${film.tmdb_id}`
  const imdbKey = (film: CatalogFilm) => `${mediaType(film)}:${film.imdb_id}`
  const existingTmdb = new Map(localCatalog.filter(film => film.tmdb_id).map(film => [tmdbKey(film), film]))
  const existingImdb = new Map(localCatalog.filter(film => /^tt\d+$/.test(String(film.imdb_id))).map(film => [imdbKey(film), film]))
  const titleKeys = (film: CatalogFilm) => [film.title, film.original_title]
    .map(value => String(value ?? '').normalize('NFKC').toLocaleLowerCase('ru').replace(/ё/g, 'е').replace(/[^\p{L}\p{N}]/gu, ''))
    .filter(Boolean).map(title => `${mediaType(film)}:${film.release_year}:${title}`)
  const existingTitles = new Set(localCatalog.flatMap(titleKeys))
  for (const item of importedCatalog) {
    const existing = existingById.get(item.id) || (item.tmdb_id && existingTmdb.get(tmdbKey(item))) || (item.imdb_id && existingImdb.get(imdbKey(item)))
    const releaseYear = Number(item.release_year)
    const referenceYear = item.tmdb_type === 'movie' ? metadataById.get(Number(item.tmdb_id))?.release_year : undefined
    const knownYear = Number((existing && existing.release_year) ?? referenceYear)
    if (existing) {
      // Do not overwrite TMDB votes with TVmaze's independent popularity measure.
      const keepTmdbRating = item.rating_source === 'tvmaze' && existing.rating_source !== 'tvmaze' && Number(existing.vote_count) > 0
      if (item.rating_source === 'tvmaze' && existing.rating_source === 'tvmaze' && !item.vote_count && item.vote_average) delete existing.vote_count
      Object.assign(existing, {
        ...(knownYear === releaseYear && item.release_date && { release_date: item.release_date }),
        ...(item.tmdb_id && { tmdb_id: item.tmdb_id }), ...(item.tmdb_type && { tmdb_type: item.tmdb_type }), ...(item.imdb_id && { imdb_id: item.imdb_id }),
        ...(!keepTmdbRating && item.vote_average && { vote_average: item.vote_average }), ...(!keepTmdbRating && item.vote_count && { vote_count: item.vote_count }),
        ...(item.popularity && { popularity: item.popularity }), ...(!keepTmdbRating && item.rating_source && { rating_source: item.rating_source }),
        ...(item.tvmaze_id && { tvmaze_id: item.tvmaze_id }), ...(item.tvmaze_weight !== undefined && { tvmaze_weight: item.tvmaze_weight }),
        ...(item.source_tvmaze && { source_tvmaze: item.source_tvmaze }), ...(item.source_metadata_license && { source_metadata_license: item.source_metadata_license }),
        ...(item.networks && { networks:item.networks }), ...(item.production_companies && {production_companies:item.production_companies}),
        ...(item.source_wikidata && { source_wikidata: item.source_wikidata }), ...(item.metadata_description && { metadata_description: item.metadata_description }),
        ...(item.poster_url && (item.rating_source === 'tvmaze' && !existing.poster_path || !existing.poster_url && !existing.poster_path) && { poster_url: item.poster_url }),
        ...(mergeSeasonCounts(existing.tmdb_seasons, item.tmdb_seasons) && { tmdb_seasons: mergeSeasonCounts(existing.tmdb_seasons, item.tmdb_seasons)! }),
        ...(item.poster_path && !existing.poster_path && !existing.poster_url && { poster_path: item.poster_path }),
        ...(item.title && /[А-Яа-яЁё]/.test(String(item.title)) && !/[А-Яа-яЁё]/.test(existing.title) && { title: item.title }),
        ...(item.overview && /[А-Яа-яЁё]/.test(String(item.overview)) && !/[А-Яа-яЁё]/.test(String(existing.overview || '')) && { overview: item.overview }),
      })
      if (existing.tmdb_id) existingTmdb.set(tmdbKey(existing), existing)
      if (existing.imdb_id) existingImdb.set(imdbKey(existing), existing)
    } else if (!existingIds.has(item.id) && !(knownYear > 0 && knownYear < releaseYear)) {
      const keys = titleKeys(item)
      if (keys.some(key => existingTitles.has(key))) continue
      localCatalog.push(item)
      existingIds.add(item.id)
      existingById.set(item.id,item)
      if(item.tmdb_id) existingTmdb.set(tmdbKey(item), item)
      if (item.imdb_id) existingImdb.set(imdbKey(item), item)
      keys.forEach(key => existingTitles.add(key))
    }
  }
  // Restore exact feature film identities; preserve local IDs and enrich from reference metadata.
  for (const item of narutoMovies) {
    const row = localCatalog.find(f=>f.id===item.id || (f.tmdb_type==='movie' && (Number(f.tmdb_id)===Number(item.tmdb_id) || f.imdb_id===item.imdb_id)))
    if (!row) continue
    const metadata = metadataById.get(Number(item.tmdb_id))
    if (metadata && Number(metadata.release_year)===Number(item.release_year) && (!metadata.imdb_id || metadata.imdb_id===item.imdb_id)) {
      for (const key of ['poster_path','backdrop_path','vote_count','vote_average','popularity'] as const) if (!row[key] && metadata[key]) row[key]=metadata[key]
    }
    Object.assign(row,{kind:'anime',tmdb_type:'movie',tmdb_id:item.tmdb_id,imdb_id:item.imdb_id,title:item.title,original_title:item.original_title,search_aliases:item.search_aliases,release_year:item.release_year,release_date:item.release_date,source_wikipedia:item.source_wikipedia})
  }
  const recognition = restoreRecognizedMovies(localCatalog, originalMetadata, russianLabels, wikiData, new Set([423204]))
  // Fill curated gaps after generic imports. Keep existing IDs and provider metadata.
  const rowsById = new Map(localCatalog.map(f=>[f.id,f]))
  for(const item of curatedFranchiseMovies){
    const metadata = item.tmdb_id ? metadataById.get(Number(item.tmdb_id)) : undefined
    const existing = rowsById.get(item.id)
    // Kingsman premiered at a festival in 2014 and opened widely in 2015.
    // The title and both external identifiers prove this is the same film.
    const kingsmanReleaseVariant=existing?.id===207703&&Number(existing.tmdb_id)===207703&&existing.imdb_id==='tt2802144'&&item.imdb_id==='tt2802144'&&Number(existing.release_year)===2015&&Number(item.release_year)===2014
    if(kingsmanReleaseVariant){existing.festival_premiere='2014-12-13';existing.source_release='https://www.imdb.com/title/tt2802144/releaseinfo/'}
    if(existing && Number(existing.release_year)!==Number(item.release_year) && !kingsmanReleaseVariant) {
      console.warn('Curated identity year mismatch:',item.id,existing.title,item.title)
      continue
    }
    const row:CatalogFilm=existing??{...item}
    if(!existing){localCatalog.push(row);rowsById.set(row.id,row)}
    if(metadata && Number(metadata.release_year)===Number(item.release_year) && (!item.imdb_id || !metadata.imdb_id || item.imdb_id===metadata.imdb_id)){
      for(const key of ['poster_path','backdrop_path','vote_count','vote_average','popularity','imdb_id','runtime','overview'] as const)if(!row[key]&&metadata[key])row[key]=metadata[key]
    }
    row.kind=item.kind;row.tmdb_type='movie'
    if(!existing || !/[А-Яа-яЁё]/.test(row.title))row.title=item.title
    if(!row.original_title)row.original_title=item.original_title
    if(item.tmdb_id&&!row.tmdb_id)row.tmdb_id=item.tmdb_id
    if(item.imdb_id&&!row.imdb_id)row.imdb_id=item.imdb_id
    row.search_aliases=[...new Set([String(row.search_aliases||''),item.title,item.original_title,item.search_aliases].filter(Boolean))].join('|')
    if(item.source_wikipedia&&!row.source_wikipedia)row.source_wikipedia=item.source_wikipedia
  }
  for(const group of curatedFranchises)for(const id of group.ids){
    const row=rowsById.get(id);if(!row)continue
    row.search_aliases=[...new Set([String(row.search_aliases||''),group.title.split(' · ')[0],franchiseSearchAliases[id]].filter(Boolean))].join('|')
  }
  for(const [id,alias] of Object.entries(franchiseSearchAliases)){const row=rowsById.get(Number(id));if(row)row.search_aliases=[String(row.search_aliases||''),alias].filter(Boolean).join('|')}
  const hunter=rowsById.get(-1001536);if(hunter){hunter.title='Охотник × Охотник';hunter.search_aliases='Hunter x Hunter|Охотник х Охотник (2011)'}
  const pokemonSpecial=rowsById.get(36897);if(pokemonSpecial){pokemonSpecial.kind='anime';pokemonSpecial.title='Покемон: Возвращение Мьюту'}
  for(const item of jojoSeries){
    const row=rowsById.get(item.id)
    if(row){
      if(Number(row.release_year)!==Number(item.release_year))throw Error('JoJo identity mismatch: '+item.id)
      Object.assign(row,{title:item.title,original_title:item.original_title,tmdb_type:'tv',kind:'anime',release_date:item.release_date,tmdb_seasons:item.tmdb_seasons,search_aliases:[row.search_aliases,item.search_aliases].filter(Boolean).join('|')})
    }else{localCatalog.push({...item});rowsById.set(item.id,item)}
  }
  const jojoCombined=rowsById.get(jojoCombinedId)
  if(jojoCombined){jojoCombined.title='Невероятные приключения ДжоДжо · все сезоны';jojoCombined.tmdb_seasons=jojoCombinedSeasons;jojoCombined.search_aliases='ДжоДжо|JoJo|JoJo’s Bizarre Adventure|ДжоДжо все сезоны'}
  // Restore complete anime release chains without resetting existing IDs or metadata.
  for(const item of animeSeriesRegistry){
    const row=rowsById.get(item.id)
    if(row){
      if(Math.abs(Number(row.release_year)-Number(item.release_year))>1)throw Error('Anime identity mismatch: '+item.id+' '+row.title+' / '+item.title)
      Object.assign(row,{tmdb_type:item.tmdb_type,kind:'anime',...(item.tmdb_seasons?{tmdb_seasons:mergeSeasonCounts(row.tmdb_seasons,item.tmdb_seasons)}:{}),search_aliases:[row.search_aliases,item.title,item.original_title,item.search_aliases].filter(Boolean).join('|')})
      if(!row.poster_url&&!row.poster_path&&item.poster_url)row.poster_url=item.poster_url
    }else{const added={...item};localCatalog.push(added);rowsById.set(added.id,added)}
  }
  for(const group of animeStoryGroups)for(const member of group.members){
    const row=rowsById.get(member.id)
    if(row)row.search_aliases=[...new Set([String(row.search_aliases||''),group.title,group.english].filter(Boolean))].join('|')
  }
  for(const [aliasId,canonicalId] of duplicateAnimeIds){
    const alias=rowsById.get(aliasId),canonical=rowsById.get(canonicalId)
    if(!alias||!canonical)continue
    canonical.search_aliases=[canonical.search_aliases,alias.title,alias.original_title,alias.search_aliases].filter(Boolean).join('|')
    if(!canonical.poster_path&&alias.poster_path)canonical.poster_path=alias.poster_path
    if(!canonical.poster_path&&!canonical.poster_url&&alias.poster_url)canonical.poster_url=alias.poster_url
    if(canonical.tmdb_type==='movie'&&alias.tmdb_type==='movie'&&!canonical.tmdb_id&&alias.tmdb_id)canonical.tmdb_id=alias.tmdb_id
    if(!canonical.imdb_id&&alias.imdb_id)canonical.imdb_id=alias.imdb_id
    // Do not delete the alias: existing library entries and direct links still resolve.
    alias.catalog_duplicate_of=canonicalId
  }
  for(const film of localCatalog)if(film.kind==='anime'&&(film.id<=-2000000||narutoMovieMalIds[Number(film.tmdb_id)])&&!film.poster_url&&!film.poster_path)film.poster_url='/api/catalog/poster?id='+film.id
  // Normalize franchise metadata after all imports; do not replace the user's existing local IDs.
  for(const item of familyUniverseAdditions){
    const row=localCatalog.find(f=>f.imdb_id===item.imdb_id||(f.tmdb_type===item.tmdb_type&&item.tmdb_id&&Number(f.tmdb_id||f.id)===Number(item.tmdb_id))) 
    if(!row)continue
    const source=item.tmdb_type==='movie'?metadataById.get(Number(item.tmdb_id)):undefined
    if(source&&Number(source.release_year)===Number(item.release_year)&&(!source.imdb_id||source.imdb_id===item.imdb_id)){
      for(const key of ['poster_path','backdrop_path','vote_average','vote_count','popularity','runtime','overview'] as const)if(!row[key]&&source[key])row[key]=source[key]
    }
    Object.assign(row,{title:item.title,original_title:item.original_title,kind:item.kind,tmdb_type:item.tmdb_type,imdb_id:item.imdb_id,...(item.tmdb_id&&{tmdb_id:item.tmdb_id}),...(item.tvmaze_id&&{tvmaze_id:item.tvmaze_id}),search_aliases:[row.search_aliases,item.search_aliases].filter(Boolean).join('|')})
    if(item.poster_path&&!row.poster_path&&!row.poster_url)row.poster_path=item.poster_path
    if(item.tmdb_seasons)row.tmdb_seasons=mergeSeasonCounts(row.tmdb_seasons,item.tmdb_seasons)
  }
  // Close known franchise gaps from the original metadata, independently of discovery quotas.
  // Exact identities only; never match an unrelated remake by title.
  const activeById=new Map(localCatalog.filter(f=>!f.catalog_duplicate_of).map(f=>[f.id,f]))
  const activeByImdb=new Map(localCatalog.filter(f=>!f.catalog_duplicate_of&&f.imdb_id).map(f=>[String(f.imdb_id),f]))
  const activeByMovieTmdb=new Map(localCatalog.filter(f=>!f.catalog_duplicate_of&&f.tmdb_type==='movie'&&f.tmdb_id).map(f=>[Number(f.tmdb_id),f]))
  const rawByImdb=new Map(originalMetadata.filter(f=>/^tt\d+$/.test(String(f.imdb_id))).map(f=>[String(f.imdb_id),f]))
  const sourceByImdb=new Map([...extraShows,...extraAnime,...importedCatalog].filter(f=>f.imdb_id).map(f=>[String(f.imdb_id),f]))
  const occupiedIds=new Set(localCatalog.map(f=>f.id))
  function restoreWorldRow(item:CatalogFilm){
    if(occupiedIds.has(item.id)||item.imdb_id&&activeByImdb.has(String(item.imdb_id)))return
    if(item.tmdb_type==='movie'&&item.tmdb_id&&activeByMovieTmdb.has(Number(item.tmdb_id)))return
    localCatalog.push(item);occupiedIds.add(item.id);activeById.set(item.id,item)
    if(item.imdb_id)activeByImdb.set(String(item.imdb_id),item)
    if(item.tmdb_type==='movie'&&item.tmdb_id)activeByMovieTmdb.set(Number(item.tmdb_id),item)
  }
  function restoreWorldMovie(source:Record<string,string|number>){
    const id=Number(source.id)
    if(!Number.isSafeInteger(id)||id<=0||!source.title||!/^tt\d+$/.test(String(source.imdb_id)))return
    const label=russianLabels[String(id)]?.title||wikiData[String(id)]?.title||String(source.title)
    const animation=String(source.genres||'').split(',').some(g=>g.trim()==='Animation')
    restoreWorldRow({...source,id,tmdb_id:id,tmdb_type:'movie',kind:animation?'cartoon':'movie',title:label,original_title:String(source.title),cast:filmCredits[String(id)]?.cast||'',director:filmCredits[String(id)]?.director||'',...(wikiData[String(id)]?.overview&&{overview:wikiData[String(id)].overview})})
  }
  for(const item of extraSeriesIdentities){
    const existing=localCatalog.find(f=>f.id===item.id||f.tmdb_type==='tv'&&Number(f.tvmaze_id)===item.tvmaze_id)
    if(existing){
      if(!existing.tvmaze_id)existing.tvmaze_id=item.tvmaze_id
      if(item.tmdb_seasons)existing.tmdb_seasons=mergeSeasonCounts(existing.tmdb_seasons,item.tmdb_seasons)
      existing.search_aliases=[existing.search_aliases,item.search_aliases].filter(Boolean).join('|')
      // Preserve current catalog IDs; a second card for the same provider identity is not needed.
      if(!existing.poster_path&&!existing.poster_url)existing.poster_url='/api/catalog/poster?id='+existing.id
    }else restoreWorldRow({...item,poster_url:'/api/catalog/poster?id='+item.id})
  }
  for(const world of cinemaUniverses){
    for(const id of world.ids){
      if(activeById.has(id)||activeByMovieTmdb.has(id))continue
      const source=metadataById.get(id);if(source)restoreWorldMovie(source)
    }
    for(const imdb of world.imdbIds??[]){
      if(activeByImdb.has(imdb))continue
      const source=sourceByImdb.get(imdb)
      if(source)restoreWorldRow({...source})
      else {const movie=rawByImdb.get(imdb);if(movie)restoreWorldMovie(movie)}
    }
  }
  // Versioned, provider-validated repairs are applied after generic imports.
  const repairsPath=new URL('catalog-data/universe-repairs.json',workRoot)
  const repairs=existsSync(repairsPath)?JSON.parse(readFileSync(repairsPath,'utf8')) as CatalogFilm[]:[]
  for(const item of repairs){
    if(!/^tt\d+$/.test(String(item.imdb_id))||!item.title||!item.tmdb_type)continue
    const existing=activeByImdb.get(String(item.imdb_id))
    if(!existing){restoreWorldRow({...item});continue}
    if(existing.tmdb_type&&existing.tmdb_type!==item.tmdb_type)continue
    // Verified provider identity and aired episodes take precedence over speculative counts.
    if(item.tvmaze_id&&!existing.tvmaze_id)existing.tvmaze_id=item.tvmaze_id
    if(item.tmdb_id&&!existing.tmdb_id)existing.tmdb_id=item.tmdb_id
    if(item.tmdb_seasons&&!existing.tmdb_seasons)existing.tmdb_seasons=item.tmdb_seasons
    if(item.poster_url)existing.poster_url=item.poster_url
    if(item.poster_path){existing.poster_path=item.poster_path;if(!item.poster_url)existing.poster_url=''}
    if(item.source_tvmaze)existing.source_tvmaze=item.source_tvmaze
    if(item.source_metadata_license)existing.source_metadata_license=item.source_metadata_license
    if(!existing.release_date&&item.release_date)existing.release_date=item.release_date
    if(!existing.vote_average&&item.vote_average)existing.vote_average=item.vote_average
    if(!existing.vote_count&&item.vote_count)existing.vote_count=item.vote_count
    if(!existing.cast&&item.cast)existing.cast=item.cast
    if(item.title&&/[А-Яа-яЁё]/.test(item.title)&&!/[А-Яа-яЁё]/.test(existing.title))existing.title=item.title
    existing.search_aliases=[existing.search_aliases,item.search_aliases,item.original_title].filter(Boolean).join('|')
  }
  // Recovery from successful TVmaze import logs, only fill missing season snapshots.
  const seasonRepairPath=new URL('catalog-data/universe-season-repairs.json',workRoot)
  const seasonRepairs=existsSync(seasonRepairPath)?JSON.parse(readFileSync(seasonRepairPath,'utf8')) as Record<string,{title:string;counts:number[][]}>:{}
  for(const row of localCatalog){
    if(row.tmdb_type!=='tv'||row.kind==='anime'||row.tmdb_seasons)continue
    const repair=seasonRepairs[String(row.imdb_id)]
    if(repair)row.tmdb_seasons=JSON.stringify(repair.counts)
  }
  // MAL entries are individual seasons; combined TVmaze titles keep provider season numbering.
  const animeEpisodeCounts:Record<string,number>={"-2000020":220,"-2001735":500,"-2031592":47,"-2000223":153,"-2000813":291,"-2000136":62,"-2000121":51,"-2005114":64,"-2000269":366,"-2041467":13,"-2053998":13,"-2056784":14,"-2040748":24,"-2051009":23,"-2057658":12,"-2038000":26,"-2049926":7,"-2047778":11,"-2051019":11,"-2055701":8,"-2030831":10,"-2032937":10,"-2049458":11,"-2054565":3,"-2055830":13}
  const combinedAnimeImdb:Record<string,string>={"-1001925":"tt0112159","-1000590":"tt0168366","-1001536":"tt2098220","-1041469":"tt9335498","-1002059":"tt2250192","-100045":"tt2560140","-1014459":"tt5607616"}
  const verifiedProviderCounts:Record<string,number[][]>={"-1027436":[[1,15],[3,8],[4,8],[5,10]],"-1005429":[[1996,42],[1997,43],[1998,43],[1999,45],[2000,45],[2001,44],[2002,41],[2003,41],[2004,39],[2005,41],[2006,35],[2007,31],[2008,30],[2009,41],[2010,40],[2011,40],[2012,39],[2013,43],[2014,39],[2015,41],[2016,41],[2017,42],[2018,40],[2019,38],[2020,28],[2021,40],[2022,35],[2023,41],[2024,39],[2025,39],[2026,35]],"-1001505":[[1999,8],[2000,44],[2001,42],[2002,44],[2003,37],[2004,39],[2005,39],[2006,38],[2007,45],[2008,47],[2009,49],[2010,49],[2011,48],[2012,49],[2013,48],[2014,50],[2015,48],[2016,46],[2017,49],[2018,47],[2019,49],[2020,41],[2021,48],[2022,41],[2023,43],[2024,34],[2025,33],[2026,26]]}
  for(const row of localCatalog){
    if(row.tmdb_type!=='tv'||row.tmdb_seasons)continue
    const key=String(row.id)
    const count=animeEpisodeCounts[key]
    const combinedImdb=combinedAnimeImdb[key]
    const counts=verifiedProviderCounts[key]||(combinedImdb&&String(row.imdb_id)===combinedImdb?seasonRepairs[combinedImdb]?.counts:undefined)||(count&&row.kind==='anime'?[[1,count]]:undefined)
    if(counts?.length)row.tmdb_seasons=JSON.stringify(counts)
  }
  for(const item of verifiedUniverseAdditions){
    const row=localCatalog.find(f=>f.imdb_id===item.imdb_id)
    if(!row)continue
    // Preserve existing local IDs and never replace a known poster with a placeholder.
    row.tmdb_type=item.tmdb_type
    if(item.tvmaze_id)row.tvmaze_id=item.tvmaze_id
    if(item.tmdb_id)row.tmdb_id=item.tmdb_id
    if(item.poster_path&&!row.poster_path&&!row.poster_url)row.poster_path=item.poster_path
    if(!row.tmdb_seasons&&item.tmdb_seasons)row.tmdb_seasons=item.tmdb_seasons
  }
  for(const item of childhoodCartoonAdditions){
    const row=localCatalog.find(f=>Number(f.tvmaze_id)===item.tvmaze_id || !!item.imdb_id&&f.imdb_id===item.imdb_id || f.id===item.id)
    if(!row)continue
    Object.assign(row,{title:item.title,original_title:item.original_title,release_year:item.release_year,kind:'cartoon',tmdb_type:'tv',tvmaze_id:item.tvmaze_id,genres:item.genres,search_aliases:[row.search_aliases,item.search_aliases].filter(Boolean).join('|')})
    if(item.imdb_id&&!row.imdb_id)row.imdb_id=item.imdb_id
    if(!row.poster_url&&!row.poster_path)row.poster_url='/api/catalog/poster?id='+row.id
  }
  // Source-verified childhood TV metadata; preserve existing local IDs and reject ambiguous identities.
  const channelRowsPath=new URL('catalog-data/childhood-channel-titles.json',workRoot)
  const channelRows=existsSync(channelRowsPath)?JSON.parse(readFileSync(channelRowsPath,'utf8')) as CatalogFilm[]:[]
  const channelById=new Map(localCatalog.map(f=>[f.id,f]))
  const channelByImdb=new Map(localCatalog.filter(f=>f.imdb_id&&!f.catalog_duplicate_of).map(f=>[String(f.imdb_id),f]))
  const normalizeChannelTitle=(v:unknown)=>String(v??'').normalize('NFKC').toLowerCase().replace(/ё/g,'е').replace(/[^\p{L}\p{N}]/gu,'')
  for(const item of channelRows){
    const exact=channelByImdb.get(String(item.imdb_id))
    const sameProvider=localCatalog.find(f=>f.tmdb_type==='tv'&&Number(f.tvmaze_id)===Number(item.tvmaze_id)&&(!f.imdb_id||f.imdb_id===item.imdb_id))
    const sameTitle=localCatalog.find(f=>f.tmdb_type==='tv'&&Number(f.release_year)===Number(item.release_year)&&normalizeChannelTitle(f.original_title||f.title)===normalizeChannelTitle(item.original_title)&&(!f.imdb_id||f.imdb_id===item.imdb_id))
    const row=exact||sameProvider||sameTitle
    const knownCounts=seasonRepairs[String(item.imdb_id)]?.counts
    const seasonSnapshot=mergeSeasonCounts(item.tmdb_seasons, knownCounts)
    if(row){
      if(row.tmdb_type==='movie'||row.catalog_duplicate_of)continue
      // A curated channel title can be an anime co-production (e.g. Oban Star-Racers).
      // Only reclassify an anime when its existing IMDb identity exactly matches the curated TV row.
      if(row.kind==='anime'&&!(row.tmdb_type==='tv'&&/^tt\d+$/.test(String(item.imdb_id))&&row.imdb_id===item.imdb_id))continue
      row.kind='cartoon';row.tmdb_type='tv';row.tvmaze_id=item.tvmaze_id
      if(!row.imdb_id)row.imdb_id=item.imdb_id
      if(item.tmdb_id&&row.imdb_id===item.imdb_id&&!row.tmdb_id)row.tmdb_id=item.tmdb_id
      if(item.kinopoisk_id&&row.imdb_id===item.imdb_id&&!row.kinopoisk_id)row.kinopoisk_id=item.kinopoisk_id
      if(seasonSnapshot&&!row.tmdb_seasons)row.tmdb_seasons=seasonSnapshot
      row.cartoon_channels=[...new Set([String(row.cartoon_channels||''),String(item.cartoon_channels||'')].flatMap(v=>v.split('|')).filter(Boolean))].join('|')
      row.networks=[...new Set([row.networks,item.networks].filter(Boolean))].join('|')
      if(!/[А-Яа-яЁё]/.test(row.title))row.title=item.title
      if(!row.original_title)row.original_title=item.original_title
      row.search_aliases=[...new Set([row.search_aliases,item.search_aliases].filter(Boolean))].join('|')
      if(!row.poster_path&&(!row.poster_url||String(row.poster_url).startsWith('/api/')))row.poster_url=item.poster_url
      if(!row.genres)row.genres=item.genres
      if(!row.runtime&&item.runtime)row.runtime=item.runtime
      continue
    }
    if(channelById.has(item.id))continue
    const added={...item,...(seasonSnapshot&&{tmdb_seasons:seasonSnapshot})}
    localCatalog.push(added);channelById.set(item.id,added);channelByImdb.set(String(item.imdb_id),added)
  }
  // Restore the original combined series identity and keep only requested seasons.
  // Preserve the original catalog ID, poster and personal history when available.
  const requested70s: CatalogFilm={id:1000000052,tmdb_id:52,tvmaze_id:587,imdb_id:'tt0165598',title:'Шоу 70-х',original_title:"That '70s Show",release_year:1998,kind:'tv',tmdb_type:'tv',genres:'Comedy, Drama',cast:'',tmdb_seasons:'[[1,25],[2,26],[3,25],[4,27],[5,25],[6,25],[7,25],[8,22]]'}
  const normalizeRequestedTitle=(value:unknown)=>String(value??'').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'')
  const show70s=localCatalog.find(f=>f.tmdb_type==='tv'&&!f.catalog_duplicate_of&&(f.imdb_id===requested70s.imdb_id||Number(f.tvmaze_id)===587||Number(f.tmdb_id)===52||Number(f.release_year)===1998&&normalizeRequestedTitle(f.original_title)==='that70sshow'))
  if(show70s)Object.assign(show70s,{title:requested70s.title,imdb_id:requested70s.imdb_id,tmdb_id:52,tvmaze_id:587,tmdb_seasons:requested70s.tmdb_seasons})
  else if(!localCatalog.some(f=>f.id===requested70s.id))localCatalog.push(requested70s)
  const rangers:CatalogFilm={id:-1000794,tmdb_id:2328,tvmaze_id:794,imdb_id:'tt0106064',title:'Могучие рейнджеры',original_title:'Power Rangers',release_year:1993,kind:'tv',tmdb_type:'tv',genres:'Action, Adventure, Science Fiction',cast:'',tmdb_seasons:'[[5,45],[6,43],[14,32]]',search_aliases:'Могучие рейнджеры|Турбо|В космосе|Мистическая сила|Power Rangers Turbo|Power Rangers in Space|Power Rangers Mystic Force'}
  const combined=localCatalog.find(f=>f.tmdb_type==='tv'&&!f.catalog_duplicate_of&&(f.imdb_id===rangers.imdb_id||Number(f.tvmaze_id)===794||Number(f.tmdb_id)===2328||Number(f.release_year)===1993&&normalizeRequestedTitle(f.original_title)==='powerrangers'))
  const rangerRow=combined??rangers
  if(!combined&&!localCatalog.some(f=>f.id===rangers.id))localCatalog.push(rangerRow)
  Object.assign(rangerRow,{title:rangers.title,original_title:rangers.original_title,kind:'tv',tmdb_type:'tv',imdb_id:rangers.imdb_id,tmdb_id:2328,tvmaze_id:794,tmdb_seasons:rangers.tmdb_seasons,search_aliases:rangers.search_aliases})
  if(!rangerRow.poster_path&&!rangerRow.poster_url)rangerRow.poster_url='/api/catalog/poster?id='+rangerRow.id
  for(let i=localCatalog.length-1;i>=0;i--){
    const f=localCatalog[i]
    if(f.tmdb_type!=='tv'||f===rangerRow)continue
    if([f.title,f.original_title].some(t=>/^(?:power\s+rangers|mighty\s+morphin\s+(?:power|alien)\s+rangers|могучие\s+рейнджеры|могучие\s+морфины)/i.test(String(t??'').trim()))||Number(f.tmdb_id)===2328||Number(f.tvmaze_id)===794||['tt0106064','tt0118436','tt0120575','tt0451469'].includes(String(f.imdb_id)))localCatalog.splice(i,1)
  }
  // Keep explicit search aliases even if a source used a different Russian title.
  for(const item of curatedFranchiseMovies.filter(f=>[7191,333371,384521,207703,343668,476669,27902].includes(f.id))){
    const row=localCatalog.find(f=>f.id===item.id)
    if(row)row.search_aliases=[row.search_aliases,item.search_aliases].filter(Boolean).join('|')
  }
  // Explicit editorial exceptions for requested classics, with strict identity matching.
  const requestedClassics: [number,string,string,string,number,string,string,string][] = [[2006,"Питер и волк","Peter & the Wolf","tt0863136",14518,"cartoon","Animation, Family, Music","Peter and the Wolf|Петя и волк|Питер и волк"],[2000,"ДМБ","DMB","tt0266437",0,"movie","Comedy","ДМБ|Дембель"],[1977,"Мимино","Mimino","tt0076391",0,"movie","Comedy, Drama","Мимино"],[1987,"Где находится нофелет?","Where Is the Nophelet?","tt0093077",131958,"movie","Comedy, Romance","Где находится нофелет|Что такое нофелет|Нофелет"],[2020,"Призраки войны","Ghosts of War","tt6508228",608195,"movie","Horror, War, Thriller","Призраки войны"],[2005,"Длинный уикенд","The Long Weekend","tt0385057",19109,"movie","Comedy","Длинный уикенд"],[1965,"Операция «Ы» и другие приключения Шурика","Operation Y and Other Shurik's Adventures","tt0059550",0,"movie","Comedy","Операция Ы|Приключения Шурика"],[1967,"Кавказская пленница, или Новые приключения Шурика","Kidnapping, Caucasian Style","tt0060584",0,"movie","Comedy","Кавказская пленница|Новые приключения Шурика"],[1973,"Иван Васильевич меняет профессию","Ivan Vasilievich Changes His Profession","tt0070233",0,"movie","Comedy, Science Fiction","Иван Васильевич|Шурик"],[1969,"Бриллиантовая рука","The Diamond Arm","tt0062759",0,"movie","Comedy","Бриллиантовая рука"],[1971,"Джентльмены удачи","Gentlemen of Fortune","tt0068519",0,"movie","Comedy, Crime","Джентльмены удачи"],[1971,"12 стульев","The Twelve Chairs","",0,"movie","Comedy","Двенадцать стульев|12 стульев Гайдая"],[1975,"Не может быть!","It Can't Be!","",0,"movie","Comedy","Не может быть"],[1977,"Служебный роман","Office Romance","tt0076727",0,"movie","Comedy, Romance","Служебный роман"],[1975,"Ирония судьбы, или С лёгким паром!","The Irony of Fate","tt0073179",0,"movie","Comedy, Romance","Ирония судьбы|С легким паром"],[1979,"Москва слезам не верит","Moscow Does Not Believe in Tears","tt0079579",0,"movie","Drama, Romance","Москва слезам не верит"],[1984,"Любовь и голуби","Love and Pigeons","",0,"movie","Comedy, Romance","Любовь и голуби"],[1975,"Афоня","Afonya","",0,"movie","Comedy, Drama","Афоня"],[1979,"Осенний марафон","Autumn Marathon","",0,"movie","Comedy, Drama","Осенний марафон"],[1983,"Вокзал для двоих","Station for Two","",0,"movie","Romance, Drama","Вокзал для двоих"],[1985,"Самая обаятельная и привлекательная","The Most Charming and Attractive","",0,"movie","Comedy, Romance","Самая обаятельная и привлекательная"],[1982,"Чародеи","Magicians","",0,"movie","Comedy, Fantasy, Romance","Чародеи"],[1982,"Спортлото-82","Sportloto-82","",0,"movie","Comedy","Спортлото 82"],[1977,"Неоконченная пьеса для механического пианино","An Unfinished Piece for Mechanical Piano","",0,"movie","Drama","Неоконченная пьеса для механического пианино"],[1986,"Кин-дза-дза!","Kin-dza-dza!","",0,"movie","Comedy, Science Fiction","Кин дза дза"],[1976,"Труффальдино из Бергамо","Truffaldino from Bergamo","",0,"movie","Comedy, Music","Труффальдино из Бергамо"],[1986,"Курьер","Courier","",0,"movie","Comedy, Drama","Курьер"],[1979,"Гараж","The Garage","",0,"movie","Comedy","Гараж"],[1984,"Жестокий романс","A Cruel Romance","",0,"movie","Drama, Romance","Жестокий романс"],[1978,"Обыкновенное чудо","An Ordinary Miracle","",0,"movie","Fantasy, Romance","Обыкновенное чудо"],[1973,"Большая перемена","Big School-Break","",0,"tv","Comedy","Большая перемена"],[1980,"Тот самый Мюнхгаузен","The Very Same Munchhausen","",0,"movie","Comedy, Fantasy","Тот самый Мюнхгаузен"]]
  // Road-trip, college and buddy comedies: editorial restoration from existing snapshots.
  requestedClassics.push(...([[2004,"Евротур","EuroTrip","tt0356150",9352,"movie","Comedy","Евротур|EuroTrip"],[2000,"Дорожное приключение","Road Trip","tt0215129",9285,"movie","Comedy","Дорожное приключение|Road Trip"],[2008,"Сексдрайв","Sex Drive","tt1135985",13523,"movie","Comedy","Сексдрайв|Sex Drive"],[2009,"Дорожное приключение 2: Пивной понг","Road Trip: Beer Pong","",0,"movie","Comedy","Дорожное приключение 2: Пивной понг|Road Trip: Beer Pong"],[2004,"Гарольд и Кумар уходят в отрыв","Harold & Kumar Go to White Castle","tt0366551",11282,"movie","Comedy","Гарольд и Кумар уходят в отрыв|Harold & Kumar Go to White Castle"],[2008,"Гарольд и Кумар: Побег из Гуантанамо","Harold & Kumar Escape from Guantanamo Bay","tt0481536",13335,"movie","Comedy","Гарольд и Кумар: Побег из Гуантанамо|Harold & Kumar Escape from Guantanamo Bay"],[2011,"Убойное Рождество Гарольда и Кумара","A Very Harold & Kumar 3D Christmas","",0,"movie","Comedy","Убойное Рождество Гарольда и Кумара|A Very Harold & Kumar 3D Christmas"],[2002,"Король вечеринок","National Lampoon's Van Wilder","tt0283111",11452,"movie","Comedy","Король вечеринок|National Lampoon's Van Wilder"],[2006,"Король вечеринок 2","Van Wilder 2: The Rise of Taj","",0,"movie","Comedy","Король вечеринок 2|Van Wilder 2: The Rise of Taj"],[2009,"Король вечеринок 3","Van Wilder: Freshman Year","",0,"movie","Comedy","Король вечеринок 3|Van Wilder: Freshman Year"],[2006,"Нас приняли!","Accepted","tt0384793",9788,"movie","Comedy","Нас приняли!|Accepted"],[2007,"SuperПерцы","Superbad","tt0829482",8363,"movie","Comedy","SuperПерцы|Superbad"],[2001,"Недетское кино","Not Another Teen Movie","tt0277371",11397,"movie","Comedy","Недетское кино|Not Another Teen Movie"],[2004,"Соседка","The Girl Next Door","tt0265208",10591,"movie","Comedy","Соседка|The Girl Next Door"],[2004,"Трое в каноэ","Without a Paddle","tt0364725",9472,"movie","Comedy","Трое в каноэ|Without a Paddle"],[2009,"Трое в каноэ 2: Зов природы","Without a Paddle: Nature's Calling","",0,"movie","Comedy","Трое в каноэ 2: Зов природы|Without a Paddle: Nature's Calling"],[2000,"Где моя тачка, чувак?","Dude, Where's My Car?","tt0242423",8859,"movie","Comedy","Где моя тачка, чувак?|Dude, Where's My Car?"],[2003,"Старая закалка","Old School","tt0302886",11635,"movie","Comedy","Старая закалка|Old School"],[2002,"40 дней и 40 ночей","40 Days and 40 Nights","tt0243736",2752,"movie","Comedy","40 дней и 40 ночей|40 Days and 40 Nights"],[2003,"Молодожёны","Just Married","tt0306047",4256,"movie","Comedy","Молодожёны|Just Married"],[2002,"Цыпочка","The Hot Chick","tt0302640",11852,"movie","Comedy","Цыпочка|The Hot Chick"],[2005,"Большая жратва","Waiting...","tt0348333",7553,"movie","Comedy","Большая жратва|Waiting..."],[2009,"Большая жратва 2","Still Waiting...","",0,"movie","Comedy","Большая жратва 2|Still Waiting..."],[2006,"Мальчик на троих","Grandma's Boy","tt0456554",9900,"movie","Comedy","Мальчик на троих|Grandma's Boy"],[2006,"Скамейка запасных","The Benchwarmers","tt0437863",9957,"movie","Comedy","Скамейка запасных|The Benchwarmers"],[2007,"Лезвия славы: Звездуны на льду","Blades of Glory","tt0445934",9955,"movie","Comedy","Лезвия славы: Звездуны на льду|Blades of Glory"],[2004,"Вышибалы","DodgeBall: A True Underdog Story","",0,"movie","Comedy","Вышибалы|DodgeBall: A True Underdog Story"],[2008,"Школа выживания","Drillbit Taylor","tt0817538",8457,"movie","Comedy","Школа выживания|Drillbit Taylor"],[2008,"Взрослая неожиданность","Role Models","tt0430922",15373,"movie","Comedy","Взрослая неожиданность|Role Models"],[2009,"Мальчишник в Вегасе","The Hangover","tt1119646",18785,"movie","Comedy","Мальчишник в Вегасе|The Hangover"],[2011,"Мальчишник 2: Из Вегаса в Бангкок","The Hangover Part II","tt1411697",45243,"movie","Comedy","Мальчишник 2: Из Вегаса в Бангкок|The Hangover Part II"],[2013,"Мальчишник: Часть III","The Hangover Part III","tt1951261",109439,"movie","Comedy","Мальчишник: Часть III|The Hangover Part III"],[2010,"Впритык","Due Date","tt1231583",41733,"movie","Comedy","Впритык|Due Date"],[2013,"Мы — Миллеры","We're the Millers","tt1723121",138832,"movie","Comedy","Мы — Миллеры|We're the Millers"],[2012,"Проект X: Дорвались","Project X","tt1636826",57214,"movie","Comedy","Проект X: Дорвались|Project X"],[2013,"21 и больше","21 & Over","tt1711425",107811,"movie","Comedy","21 и больше|21 & Over"],[2015,"Каникулы","Vacation","tt1524930",296099,"movie","Comedy","Каникулы|Vacation"],[2015,"Неоконченный бизнес","Unfinished Business","",0,"movie","Comedy","Неоконченный бизнес|Unfinished Business"],[2011,"Переростки","The Inbetweeners Movie","",0,"movie","Comedy","Переростки|The Inbetweeners Movie"],[2014,"Переростки 2","The Inbetweeners 2","",0,"movie","Comedy","Переростки 2|The Inbetweeners 2"],[2008,"В пролёте","Forgetting Sarah Marshall","tt0800039",9870,"movie","Comedy","В пролёте|Forgetting Sarah Marshall"],[2010,"Побег из Вегаса","Get Him to the Greek","tt1226229",32823,"movie","Comedy","Побег из Вегаса|Get Him to the Greek"],[2009,"Я люблю тебя, чувак","I Love You, Man","tt1155056",16538,"movie","Comedy","Я люблю тебя, чувак|I Love You, Man"],[2009,"Я люблю тебя, Бет Купер","I Love You, Beth Cooper","tt1032815",19840,"movie","Comedy","Я люблю тебя, Бет Купер|I Love You, Beth Cooper"],[2009,"Зажги этим летом!","Fired Up!","tt1082601",17336,"movie","Comedy","Зажги этим летом!|Fired Up!"],[2008,"Мальчикам это нравится","The House Bunny","tt0852713",12620,"movie","Comedy","Мальчикам это нравится|The House Bunny"],[2004,"Дрянные девчонки","Mean Girls","tt0377092",10625,"movie","Comedy","Дрянные девчонки|Mean Girls"],[2005,"Свадебные гости","Wedding Crashers","tt0396269",9522,"movie","Comedy","Свадебные гости|Wedding Crashers"],[2007,"Немножко беременна","Knocked Up","tt0478311",4964,"movie","Comedy","Немножко беременна|Knocked Up"],[2005,"Сорокалетний девственник","The 40-Year-Old Virgin","tt0405422",6957,"movie","Comedy","Сорокалетний девственник|The 40-Year-Old Virgin"],[2008,"Ананасовый экспресс: Сижу, курю","Pineapple Express","tt0910936",10189,"movie","Comedy","Ананасовый экспресс: Сижу, курю|Pineapple Express"],[2010,"Машина времени в джакузи","Hot Tub Time Machine","tt1231587",23048,"movie","Comedy","Машина времени в джакузи|Hot Tub Time Machine"],[2010,"Одноклассники","Grown Ups","tt1375670",38365,"movie","Comedy","Одноклассники|Grown Ups"],[2013,"Одноклассники 2","Grown Ups 2","tt2191701",109418,"movie","Comedy","Одноклассники 2|Grown Ups 2"],[2012,"Третий лишний","Ted","tt1637725",72105,"movie","Comedy","Третий лишний|Ted"],[2015,"Третий лишний 2","Ted 2","tt2637276",214756,"movie","Comedy","Третий лишний 2|Ted 2"],[2014,"Соседи. На тропе войны","Neighbors","tt2004420",195589,"movie","Comedy","Соседи. На тропе войны|Neighbors"],[2011,"Несносные боссы","Horrible Bosses","tt1499658",51540,"movie","Comedy","Несносные боссы|Horrible Bosses"],[2014,"Несносные боссы 2","Horrible Bosses 2","tt2170439",227159,"movie","Comedy","Несносные боссы 2|Horrible Bosses 2"],[1999,"Американский пирог","American Pie","tt0163651",2105,"movie","Comedy","Американский пирог|American Pie"],[2001,"Американский пирог 2","American Pie 2","tt0252866",2770,"movie","Comedy","Американский пирог 2|American Pie 2"],[2003,"Американский пирог: Свадьба","American Wedding","tt0328828",8273,"movie","Comedy","Американский пирог: Свадьба|American Wedding"],[2012,"Американский пирог: Все в сборе","American Reunion","tt1605630",71552,"movie","Comedy","Американский пирог: Все в сборе|American Reunion"],[2005,"Американский пирог: Музыкальный лагерь","American Pie Presents: Band Camp","tt0436058",8274,"movie","Comedy","Американский пирог: Музыкальный лагерь|American Pie Presents: Band Camp"],[2006,"Американский пирог: Голая миля","American Pie Presents: The Naked Mile","",0,"movie","Comedy","Американский пирог: Голая миля|American Pie Presents: The Naked Mile"],[2007,"Американский пирог: Переполох в общаге","American Pie Presents: Beta House","",0,"movie","Comedy","Американский пирог: Переполох в общаге|American Pie Presents: Beta House"],[2009,"Американский пирог: Книга любви","American Pie Presents: The Book of Love","",0,"movie","Comedy","Американский пирог: Книга любви|American Pie Presents: The Book of Love"],[2004,"Наполеон Динамит","Napoleon Dynamite","tt0374900",8193,"movie","Comedy","Наполеон Динамит|Napoleon Dynamite"],[2005,"Придурки из Хаззарда","The Dukes of Hazzard","tt0377818",6519,"movie","Comedy","Придурки из Хаззарда|The Dukes of Hazzard"],[1999,"Мужчина по вызову","Deuce Bigalow: Male Gigolo","",0,"movie","Comedy","Мужчина по вызову|Deuce Bigalow: Male Gigolo"],[2005,"Мужчина по вызову 2","Deuce Bigalow: European Gigolo","",0,"movie","Comedy","Мужчина по вызову 2|Deuce Bigalow: European Gigolo"],[2004,"Убойная парочка: Старски и Хатч","Starsky & Hutch","tt0335438",9384,"movie","Comedy","Убойная парочка: Старски и Хатч|Starsky & Hutch"],[2007,"Типа крутые легавые","Hot Fuzz","tt0425112",4638,"movie","Comedy","Типа крутые легавые|Hot Fuzz"],[2004,"Зомби по имени Шон","Shaun of the Dead","tt0365748",747,"movie","Comedy","Зомби по имени Шон|Shaun of the Dead"],[2013,"Армагеддец","The World's End","tt1213663",107985,"movie","Comedy","Армагеддец|The World's End"]] as typeof requestedClassics))
  const titleKey=(v:unknown)=>String(v??'').normalize('NFKD').toLowerCase().replace(/ё/g,'е').replace(/[^\p{L}\p{N}]/gu,'')
  // Reviewed cross-references for editorial exceptions. Exact external identity
  // must be known before inserting a missing card; never change a local ID.
  const classicsAuditPath=new URL('catalog-data/catalog-classics-audit.json',workRoot)
  const classicsAudit=existsSync(classicsAuditPath)?JSON.parse(readFileSync(classicsAuditPath,'utf8')) as Array<{title:string;original_title:string;year:number;kind:string;imdb_id:string;tmdb_id:number;source:string;release_years:number[];tvmaze_id?:number;season_counts?:string;source_seasons?:string;poster_url?:string;poster_source?:string}>:[]
  const classicsByTitle=new Map(classicsAudit.map(entry=>[entry.title,entry]))
  for(const [year,title,original,oldImdb,oldTmdb,kind,genres,aliases] of requestedClassics){
    const reviewed=classicsByTitle.get(title)
    const identity=reviewed&&reviewed.year===year&&reviewed.kind===kind&&reviewed.original_title===original?reviewed:undefined
    const imdb=identity?.imdb_id??oldImdb,tmdb=identity?.tmdb_id??oldTmdb
    const matches=(f:Record<string,string|number>)=>{
      if(Number(f.release_year)!==year && !(identity&&f.imdb_id===imdb&&identity.release_years.includes(Number(f.release_year))) && !(title==='Кавказская пленница, или Новые приключения Шурика'&&Number(f.release_year)===1966))return false
      if(kind==='tv' ? f.tmdb_type!=='tv'&&f.kind!=='tv' : f.tmdb_type==='tv'||f.kind==='tv')return false
      if(imdb&&f.imdb_id===imdb)return !tmdb||!f.tmdb_id||Number(f.tmdb_id)===tmdb
      if(tmdb&&Number(f.tmdb_id??f.id)===tmdb)return !imdb||!f.imdb_id||f.imdb_id===imdb
      if(imdb&&f.imdb_id&&f.imdb_id!==imdb)return false
      const keys=[title,original,...aliases.split('|')].map(titleKey).filter(k=>k.length>4)
      return [f.title,f.original_title,russianLabels[String(f.id)]?.title,wikiData[String(f.id)]?.title].some(v=>keys.includes(titleKey(v)))
    }
    let row=localCatalog.find(matches)
    if(!row){
      const source=originalMetadata.find(matches)
      // Synthetic internal IDs are separate from external IDs, never advertised as TMDB.
      const id=Number(source?.id||(identity?.tvmaze_id?-(1000000+identity.tvmaze_id):tmdb)||(imdb?-(3000000+Number(imdb.slice(2))):0))
      if(!id||localCatalog.some(f=>f.id===id)){console.warn('Requested classic needs verified identity:',title,year);continue}
      row={...(source??{}),id,title,original_title:String(source?.original_title||source?.title||original),release_year:year,kind,tmdb_type:kind==='tv'?'tv':'movie',cast:filmCredits[String(id)]?.cast||'',genres:String(source?.genres||genres),...(imdb&&{imdb_id:imdb}),...(source||tmdb?{tmdb_id:Number(source?.id||tmdb)}:{})}
      localCatalog.push(row)
    }
    row.title=title;row.kind=kind;row.editorial_classic=1
    if(identity){
      if(!row.imdb_id)row.imdb_id=identity.imdb_id
      if(!row.tmdb_id)row.tmdb_id=identity.tmdb_id
      row.source_classic_identity=identity.source
      if(identity.tvmaze_id)row.tvmaze_id=identity.tvmaze_id
      if(identity.season_counts&&!row.tmdb_seasons)row.tmdb_seasons=identity.season_counts
      if(identity.source_seasons)row.source_seasons=identity.source_seasons
      if(identity.poster_url&&!row.poster_path&&!row.poster_url){row.poster_url=identity.poster_url;row.source_poster=identity.poster_source||''}
    }
    row.search_aliases=[row.search_aliases,original,aliases].filter(Boolean).join('|')
  }

  // Three editorial tuples previously pointed at different films. Their catalog
  // IDs and underlying metadata belong to the originals, not the mistaken labels.
  for(const [id,imdb,original,localized] of [[9472,'tt0364725','DodgeBall: A True Underdog Story','Вышибалы'],[4256,'tt0306047','Scary Movie 3','Очень страшное кино 3'],[17336,'tt1082601','Fighting','Бой без правил']] as const){
    const row=localCatalog.find(f=>f.id===id&&f.tmdb_type==='movie'&&f.imdb_id===imdb&&f.original_title===original)
    if(row){row.title=localized;row.editorial_classic=1}
  }

  // Requested catalog entries: resolve exact external identities before insertion.
  // Never replace an existing internal ID (personal libraries reference it).
  const requestedTitles: CatalogFilm[] = [
    {id:620578,tmdb_id:620578,tmdb_type:'movie',kind:'anime',imdb_id:'tt10734928',poster_url:'https://resizing.flixster.com/-XZAfHZM39UwaGJIFWKAE8fS0ak%3D/v3/t/assets/p19649599_p_v13_ab.jpg',title:'Легенда о Хэй',original_title:'The Legend of Hei',release_year:2019,genres:'Animation, Fantasy, Action',cast:'',search_aliases:'Легенда о Ло Сяохэе|Легенда о Хее|The Legend of Hei|Luo Xiao Hei Zhan Ji',runtime:102,overview:'Маленький дух-кот Хэй теряет свой дом и отправляется в мир людей, где ищет место для себя.'},
    {id:-1034916,tmdb_id:72351,tmdb_type:'tv',kind:'tv',tvmaze_id:34916,imdb_id:'tt0163450',poster_url:'https://static.tvmaze.com/uploads/images/medium_portrait/146/365597.jpg',title:'Неукротимая Хильда',original_title:'Hilda Furacão',release_year:1998,genres:'Drama, Romance',cast:'Ana Paula Arósio|Rodrigo Santoro',tmdb_seasons:'[[1,32]]',search_aliases:'Хильда Ураган|Хильда Фуракао|Hilda Furacao|Hilda Hurricane',overview:'Бразильский мини-сериал о молодой женщине, бросившей вызов общественным условностям, и её отношениях с послушником.'},
    {id:976893,tmdb_id:976893,tmdb_type:'movie',kind:'movie',imdb_id:'tt27503384',poster_url:'https://resizing.flixster.com/isGf6ps1V4OEDLi3FTUfHBJyDag%3D/ems.cHJkLWVtcy1hc3NldHMvbW92aWVzLzg2MmQ1ZGY2LThjMGItNGI4My1hZWQ4LTBjNmViZjFhMDZjOS5qcGc%3D',title:'Идеальные дни',original_title:'Perfect Days',release_year:2023,genres:'Drama',cast:'Kōji Yakusho',runtime:124,overview:'Хираяма работает уборщиком общественных туалетов в Токио и находит красоту в повседневных мелочах.'},
    {id:-1049314,tmdb_id:102788,tmdb_type:'tv',kind:'anime',tvmaze_id:49314,imdb_id:'tt12953630',poster_url:'https://static.tvmaze.com/uploads/images/medium_portrait/378/945628.jpg',title:'Туманный холм пяти стихий',original_title:'Fog Hill of Five Elements',release_year:2020,genres:'Animation, Fantasy, Action',cast:'',tmdb_seasons:'[[1,3],[2,4]]',search_aliases:'Туманный холм пяти элементов|Fog Hill of the Five Elements|Foghill of the Five Elements|Wu Shan Wu Xing',overview:'В мире демонов и стихий избранные воины получают силу пяти элементов.'},
    {id:913673,tmdb_id:913673,tmdb_type:'movie',kind:'movie',imdb_id:'tt14537248',poster_url:'https://resizing.flixster.com/CoV9h8uAjRfrx5fFGDo-BSKvbWk%3D/ems.cHJkLWVtcy1hc3NldHMvbW92aWVzLzIxY2NmYmU1LWJkZjUtNDE0MC1iNTlhLTY3OTFmZDRlMmE0NC5qcGc%3D',title:'Нефариус',original_title:'Nefarious',release_year:2023,genres:'Horror, Thriller, Drama',cast:'Sean Patrick Flanery|Jordan Belfi',runtime:98,search_aliases:'Нечестивый|Нефариус|Nefarious',overview:'Перед казнью осуждённый утверждает на встрече с психиатром, что он демон.'},
    {id:-2058913,tmdb_id:278196,tmdb_type:'tv',kind:'anime',imdb_id:'tt33028568',poster_url:'https://cdn.myanimelist.net/images/anime/1104/148614.jpg',title:'Лето, когда умер Хикару',original_title:'Hikaru ga Shinda Natsu',release_year:2025,genres:'Animation, Horror, Mystery, Drama',cast:'',tmdb_seasons:'[[1,12]]',search_aliases:'Лето когда умер Хикару|The Summer Hikaru Died|Hikaru ga Shinda Natsu',overview:'Ёсики замечает, что его друг Хикару после исчезновения в горах вернулся совершенно другим.'},
  ]
  for (const item of requestedTitles) {
    const sameIdentity = (f: CatalogFilm) => {
      const type = f.tmdb_type || (f.kind === 'tv' || f.kind === 'anime' && f.tmdb_seasons ? 'tv' : 'movie')
      return type === item.tmdb_type && (f.imdb_id === item.imdb_id ||
        Number(f.release_year) === Number(item.release_year) && (!f.imdb_id || f.imdb_id === item.imdb_id) &&
        (Number(f.tmdb_id) === Number(item.tmdb_id) || f.id === item.id || !!item.tvmaze_id && Number(f.tvmaze_id) === Number(item.tvmaze_id) ||
          [f.title,f.original_title].some(v=>[item.title,item.original_title,...String(item.search_aliases||'').split('|')].some(alias=>titleKey(v) && titleKey(v)===titleKey(alias)))))
    }
    const matches=localCatalog.filter(sameIdentity)
    let row=matches.find(f=>!f.catalog_duplicate_of)??matches[0]
    if(!row){
      if(localCatalog.some(f=>f.id===item.id)){console.warn('Requested catalog ID collision:',item.title);continue}
      row={...item};localCatalog.push(row)
    }
    const raw=item.tmdb_type==='movie'?metadataById.get(Number(item.tmdb_id)):undefined
    if(raw&&Number(raw.release_year)===Number(item.release_year)&&(!raw.imdb_id||raw.imdb_id===item.imdb_id)){
      for(const key of ['poster_path','backdrop_path','vote_count','vote_average','popularity','runtime','overview'] as const)if(!row[key]&&raw[key])row[key]=raw[key]
    }
    for(const [key,value] of Object.entries(item))if(key!=='id'&&key!=='tmdb_seasons'&&!row[key]&&value!=='')row[key]=value
    Object.assign(row,{title:item.title,kind:item.kind,tmdb_type:item.tmdb_type,tmdb_id:item.tmdb_id,imdb_id:item.imdb_id,editorial_classic:1,search_aliases:[row.search_aliases,item.original_title,item.search_aliases].filter(Boolean).join('|')})
    if(item.tmdb_seasons)row.tmdb_seasons=mergeSeasonCounts(row.tmdb_seasons,item.tmdb_seasons)
    // Use the title-specific static poster when the saved poster is a dynamic lookup or absent.
    if(item.poster_url&&(!row.poster_url||String(row.poster_url).startsWith('/api/catalog/poster?')))row.poster_url=item.poster_url
    if(!row.poster_url&&!row.poster_path)row.poster_url='/api/catalog/poster?id='+row.id
    delete row.catalog_duplicate_of
    for(const duplicate of matches)if(duplicate!==row)duplicate.catalog_duplicate_of=row.id
  }
  const catalogById = new Map(localCatalog.map(film => [film.id, film]))
  const seriesSearchAliases: Record<string,string> = {
    tt0417299: 'Аватар: Легенда об Аанге|Легенда об Аанге|Аанг|Avatar The Last Airbender|ATLA',
    tt1695360: 'Аватар: Легенда о Корре|Легенда о Корре|Корра|The Legend of Korra',
    tt2632424: 'Древние|Первородные|The Originals',
    tt0118480: 'Звёздные врата: ЗВ-1|Звездные врата ЗВ1|Stargate SG-1',
    tt0407362: 'Звёздный крейсер Галактика 2004|Battlestar Galactica 2004',
    tt3581920: 'Последние из нас|Одни из нас|The Last of Us',
    tt13443470: 'Уэнсдей|Уэнсдэй|Уэнздей|Wednesday',
    tt7569592: 'Ужасающие приключения Сабрины|Леденящие душу приключения Сабрины|Chilling Adventures of Sabrina',
  }
  // Merge credits after all catalog restorations, not only for initially empty casts.
  // Verified Oscar Isaac credits missing from the imported cast snapshots.
  const oscarIsaacCredits:Record<string,string>={"12113":"tt0758774","20662":"tt0955308","23629":"tt0978764","64690":"tt0780504","140607":"tt2488496","181808":"tt2527336","181812":"tt2527338","300668":"tt2798920","324857":"tt4633694","399361":"tt1488606","491472":"tt6938828","493551":"tt5208252","569094":"tt9362722","639721":"tt11125620","643532":"tt11196036"}
  const mergeNames = (...values: unknown[]) => [...new Map(values.flatMap(v=>String(v||'').split('|')).map(name=>name.trim()).filter(Boolean).map(name=>[name.normalize('NFKD').replace(/\p{Diacritic}/gu,'').toLowerCase(),name])).values()].join('|')
  for (const film of localCatalog) {
    if (film.tmdb_type === 'movie') {
      const key = String(film.tmdb_id || film.id)
      const source = metadataById.get(Number(key))
      // Do not combine credits from an unrelated movie with a conflicting identity.
      if (!source || !source.imdb_id || !film.imdb_id || source.imdb_id === film.imdb_id) {
        if (!film.runtime && Number(source?.runtime)>0) film.runtime=source!.runtime
        if (!film.vote_count && Number(source?.vote_count)>0) film.vote_count=source!.vote_count
        if (!film.keywords && source?.keywords) film.keywords=source.keywords
        const credits = filmCredits[key]
        film.cast = mergeNames(film.cast, credits?.cast, additionalActors[key], tmdbLocalization[String(film.id)]?.cast)
        if (!film.director && credits?.director) film.director = credits.director
        if (!film.people_photos && credits?.photos) film.people_photos = JSON.stringify(credits.photos)
      }
    }
    const aliases = seriesSearchAliases[String(film.imdb_id)]
    if (aliases) film.search_aliases = [...new Set([String(film.search_aliases || ''), ...aliases.split('|')].filter(Boolean))].join('|')
    if(film.imdb_id==='tt0417299'||(film.tmdb_type==='tv'&&Number(film.tmdb_id)===246)){
      film.title='Аватар: Легенда об Аанге';film.kind='cartoon';film.tmdb_type='tv';film.tmdb_id=246;film.tvmaze_id=555;film.imdb_id='tt0417299';film.tmdb_seasons='[[1,20],[2,20],[3,21]]'
    }
    if(film.imdb_id==='tt1695360'||(film.tmdb_type==='tv'&&Number(film.tmdb_id)===33880)){
      film.title='Аватар: Легенда о Корре';film.kind='cartoon';film.tmdb_type='tv';film.tmdb_id=33880;film.tvmaze_id=178;film.imdb_id='tt1695360';film.tmdb_seasons='[[1,12],[2,14],[3,13],[4,13]]'
    }
    if((oscarIsaacCredits[String(film.id)]&&film.imdb_id===oscarIsaacCredits[String(film.id)])||(film.id===1062722&&Number(film.release_year)===2025&&film.original_title==='Frankenstein')){
      film.cast=mergeNames(film.cast,'Oscar Isaac')
    }
    if(film.imdb_id==='tt7631058'||(film.tmdb_type==='tv'&&Number(film.tvmaze_id)===33352)){
      film.title='Властелин колец: Кольца власти'
      film.imdb_id='tt7631058';film.tvmaze_id=33352;film.tmdb_type='tv';film.kind='tv'
      film.tmdb_seasons=mergeSeasonCounts(film.tmdb_seasons,'[[1,8],[2,8],[3,8]]')
      film.search_aliases=[film.search_aliases,'Кольца власти','Средиземье','Властелин колец сериал','The Lord of the Rings: The Rings of Power','The Rings of Power'].filter(Boolean).join('|')
      if(!film.overview||!/[А-Яа-яЁё]/.test(String(film.overview)))film.overview='За тысячи лет до путешествия Фродо Средиземье переживает Вторую эпоху. Галадриэль, эльфы, гномы и люди сталкиваются с возвращением древнего зла, а Саурон стремится обрести власть над свободными народами.'
    }
    // Preserve the TVmaze catalog IDs and disambiguate the two Office series.
    if(film.imdb_id==='tt0386676'||(film.tmdb_type==='tv'&&Number(film.tvmaze_id)===526)){
      film.title='Офис (США)';film.overview='В небольшом филиале бумажной компании в Скрантоне сотрудники пытаются справляться с буднями офиса, нелепыми инициативами начальника Майкла Скотта и собственными отношениями.';film.tmdb_id=2316;film.tmdb_type='tv';film.imdb_id='tt0386676'
      film.search_aliases=[film.search_aliases,'Офис американский','Американский офис','Офис США','The Office US','The Office (US)'].filter(Boolean).join('|')
    }
    if(film.imdb_id==='tt0290978'||(film.tmdb_type==='tv'&&Number(film.tvmaze_id)===1292)){
      film.title='Офис (Великобритания)';film.search_aliases=[film.search_aliases,'Британский офис','Офис UK','The Office UK'].filter(Boolean).join('|')
    }
    // These two historical TMDB movie IDs were replaced by MAL catalog IDs.
    if(film.id===-2000199&&Number(film.release_year)===2001){film.tmdb_type='movie';film.tmdb_id=129;film.imdb_id='tt0245429';film.search_aliases=[film.search_aliases,'Spirited Away'].filter(Boolean).join('|')}
    if(film.id===-2032281&&Number(film.release_year)===2016){film.tmdb_type='movie';film.tmdb_id=372058;film.imdb_id='tt5311514';film.search_aliases=[film.search_aliases,'Your Name','Kimi no Na wa'].filter(Boolean).join('|')}
    if(film.id===1137350&&film.tmdb_type==='movie'&&Number(film.release_year)===2025){
      film.imdb_id='tt30840798';film.director='Wes Anderson'
      film.cast=mergeNames('Benicio del Toro|Mia Threapleton|Michael Cera|Riz Ahmed|Tom Hanks|Bryan Cranston|Mathieu Amalric|Jeffrey Wright|Scarlett Johansson|Richard Ayoade|Benedict Cumberbatch|Rupert Friend|Hope Davis',film.cast)
    }
    if(film.id===1595124&&film.tmdb_type==='movie'){film.imdb_id='tt14413964';film.original_language='en';film.playback_quarantined=1}
    // A live-action drama with animated sequences is not a cartoon.
    if(film.imdb_id==='tt1808454'||(film.tmdb_type==='movie'&&Number(film.tmdb_id||film.id)===72478))film.kind='movie'
    // Confirmed Western animation; preserve the existing catalog ID and personal history.
    if (film.imdb_id === 'tt6718170' || (film.tmdb_type === 'movie' && Number(film.tmdb_id || film.id) === 502356)) film.kind = 'cartoon'
    const localized = localizedDetails[film.id]
    if (localized) Object.assign(film, localized)
    const reference=film.tmdb_type==='movie'?metadataById.get(Number(film.tmdb_id||film.id)):undefined
    const referencePlot=reference&&(!reference.imdb_id||!film.imdb_id||reference.imdb_id===film.imdb_id)?reference.overview:undefined
    const plot=choosePlot(film.overview,film.game_plot,referencePlot)
    if(plot!==String(film.overview||'')){film.overview=plot;film.source_wikipedia=''}
    film.game_plot=cleanPlot(film.game_plot)||plot
    if(film.imdb_id==='tt0863136'||(film.tmdb_type==='movie'&&Number(film.tmdb_id||film.id)===14518&&Number(film.release_year)===2006)){film.title='Питер и волк';film.search_aliases=[film.search_aliases,'Петя и волк','Peter and the Wolf'].filter(Boolean).join('|');russianLabels[String(film.tmdb_id||film.id)]={title:'Питер и волк'}}
    if(film.tmdb_type==='tv'&&Number(film.tvmaze_id)>0&&!film.poster_path&&!film.poster_url)film.poster_url='/api/catalog/poster?id='+film.id
    if(process.env.MOVIE_HIVE_TMDB_TOKEN&&film.tmdb_type==='movie'&&(Number(film.tmdb_id)>0||/^tt\d+$/.test(String(film.imdb_id||'')))&&!film.poster_path&&!film.poster_url)film.poster_url='/api/catalog/poster?id='+film.id
    if (film.id === 43629) film.poster_url = 'https://m.media-amazon.com/images/M/MV5BNGYyMmIwNzYtMzU5Ni00NjkzLWI2ZTYtNzAzZTViNTUxMDI0XkEyXkFqcGc%40._V1_.jpg'
  }
  // Bounded, separately reviewed metadata snapshot. Exact external identities only.
  const enrichmentPath=new URL('catalog-data/film-metadata-enrichment.json',workRoot)
  if(existsSync(enrichmentPath)){
    const enrichment=JSON.parse(readFileSync(enrichmentPath,'utf8')) as Record<string,Partial<CatalogFilm>>
    for(const film of localCatalog){
      const row=enrichment[film.id]
      if(!row||row.id!==film.id||row.tmdb_type!==film.tmdb_type||Number(row.release_year)!==Number(film.release_year))continue
      const exactTv=!!row.imdb_id&&row.imdb_id===film.imdb_id&&Number(row.tvmaze_id)>0&&Number(row.tvmaze_id)===Number(film.tvmaze_id)
      const exactAnime=film.kind==='anime'&&film.id<-2000000&&film.id>-2200000&&Number(row.mal_id)===-2000000-film.id&&!!row.original_title&&titleKey(row.original_title)===titleKey(film.original_title)
      if(!exactTv&&!exactAnime)continue
      if(!film.cast&&row.cast)film.cast=row.cast
      if(!film.director&&row.director)film.director=row.director
      if((!cleanPlot(film.overview)||!isRussianPlot(film.overview)&&isRussianPlot(row.overview))&&row.overview)film.overview=cleanPlot(row.overview)
      if(!film.tmdb_seasons&&row.tmdb_seasons)film.tmdb_seasons=row.tmdb_seasons
      if(!film.runtime&&row.runtime)film.runtime=row.runtime
      if(row.source_tvmaze)film.source_tvmaze=row.source_tvmaze
      if(row.source_metadata_license)film.source_metadata_license=row.source_metadata_license
      if(row.source_metadata_snapshot)film.source_metadata_snapshot=row.source_metadata_snapshot
    }
  }
  // Verified editorial metadata, keeping the old catalog IDs stable.
  for(const film of localCatalog){
    if(film.id===1304313&&Number(film.release_year)===2026&&!film.imdb_id)film.imdb_id='tt32612507'
    if(film.imdb_id==='tt0266437'&&Number(film.release_year)===2000){
      if(!cleanPlot(film.overview))film.overview='Трое непохожих друг на друга новобранцев оказываются в одной части. Пока они пытаются привыкнуть к армейским порядкам и дожить до присяги, с ними происходят абсурдные истории.'
      film.original_language='ru';if(!film.director)film.director='Роман Качанов';if(!film.cast)film.cast='Пётр Коршунков|Станислав Дужников|Михаил Петровский';film.source_metadata='https://ruskino.ru/mov/40'
    }
  }
  applyCrossTypeMovieAliases(localCatalog)
  // TVmaze groups Rebel Moon's separate films and director's cuts into one
  // show. IMDb tt14998742 belongs only to Part One, not the group. Retain the
  // old library card and its local ID, but do not advertise a false identity.
  const rebelGroup=localCatalog.find(f=>f.id===-1070770&&f.tmdb_type==='tv'&&Number(f.tvmaze_id)===70770&&f.imdb_id==='tt14998742'&&f.original_title==='Rebel Moon')
  if(rebelGroup){rebelGroup.imdb_id='';rebelGroup.title='Мятежная Луна (серия фильмов)';rebelGroup.source_identity_metadata='https://www.tvmaze.com/shows/70770/rebel-moon'}
  const identityPath=new URL('catalog-data/catalog-identity-enrichment.json',workRoot)
  const verifiedIdentities=existsSync(identityPath)?JSON.parse(readFileSync(identityPath,'utf8')) as CatalogIdentityRecord[]:[]
  applyVerifiedCatalogIdentities(localCatalog,verifiedIdentities)
  const specialIdentityPath=new URL('catalog-data/catalog-special-identity-audit.json',workRoot)
  if(existsSync(specialIdentityPath))applyVerifiedCatalogIdentities(localCatalog,(JSON.parse(readFileSync(specialIdentityPath,'utf8')) as {confirmed:CatalogIdentityRecord[]}).confirmed)
  // Read the original import rows afresh; the assembled rows are mutated by
  // later enrichments and cannot serve as independent identity evidence.
  const rawTvmazeRows=['expansion-tvmaze','historical-series-tvmaze'].flatMap(name=>{
    const path=new URL('catalog-data/'+name+'.json',workRoot)
    return existsSync(path)?JSON.parse(readFileSync(path,'utf8')) as CatalogFilm[]:[]
  })
  restoreImportedTvmazeIds(localCatalog,rawTvmazeRows,verifiedIdentities)
  const verifiedSeasonPath=new URL('catalog-data/catalog-season-snapshot.json',workRoot)
  if(existsSync(verifiedSeasonPath))applyVerifiedSeasonSnapshots(localCatalog,JSON.parse(readFileSync(verifiedSeasonPath,'utf8')) as VerifiedSeasonSnapshot[])
  const posterPath=new URL('catalog-data/catalog-poster-enrichment.json',workRoot)
  if(existsSync(posterPath))applyVerifiedCatalogPosters(localCatalog,JSON.parse(readFileSync(posterPath,'utf8')) as CatalogPosterRecord[])
  const hiveOnly = [423204].flatMap(id => {
    const source = metadataById.get(id)
    if (!source) return []
    return [{ ...source, ...localizedDetails[id], id, kind: 'movie', tmdb_type: 'movie', tmdb_id: id,
      cast: 'Gerard Butler|Morgan Freeman|Danny Huston|Jada Pinkett Smith', director: 'Ric Roman Waugh' } as CatalogFilm]
  })
  return { localCatalog, collectionByFilm, hiveOnly, russianLabels, localizedDetails, catalogById, recognition }
}

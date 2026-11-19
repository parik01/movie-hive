import { readFile, writeFile } from 'node:fs/promises'

const dataDir = new URL('./catalog-data/', import.meta.url)
const movies = JSON.parse(await readFile(new URL('expansion-movies.json', dataDir), 'utf8'))
const tv = JSON.parse(await readFile(new URL('expansion-tvmaze.json', dataDir), 'utf8'))
const old = JSON.parse(await readFile(new URL('reference-metadata.json', dataDir), 'utf8'))
const credits = JSON.parse(await readFile(new URL('film-credits.json', dataDir), 'utf8'))
const entries = [...movies, ...tv, ...old.map(row => ({ ...row, tmdb_id: row.id, tmdb_type: 'movie' }))]
const movieIndex = new Map(entries.filter(row => row.tmdb_type === 'movie' && row.tmdb_id).map(row => [String(row.tmdb_id), row.id]))
const tvIndex = new Map(entries.filter(row => row.tmdb_type === 'tv' && row.imdb_id).map(row => [row.imdb_id, row.id]))
const checkpoint = new URL('./russian-wikidata-progress.json', dataDir)
let progress
try { progress = JSON.parse(await readFile(checkpoint, 'utf8')) } catch { progress = { matches: {}, offsets: {}, articleOffset: 0 } }
const matches = progress.matches
const request = async url => {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const response = await fetch(url, { headers: { 'User-Agent': 'MovieHive/1.0 (local non-commercial catalog)' }, signal: AbortSignal.timeout(45000) })
      if (response.ok) return await response.json()
      if (![429, 500, 502, 503, 504].includes(response.status)) throw new Error(`HTTP ${response.status}`)
    } catch (error) {
      if (error.message.startsWith('HTTP ')) throw error
    }
    await new Promise(resolve => setTimeout(resolve, 20000 * (attempt + 1)))
  }
  throw new Error('Source rate limit')
}
for (const [property, index] of [['P4947', movieIndex], ['P345', tvIndex]]) {
  const ids = [...index.keys()]
  for (let i = progress.offsets[property] || 0; i < ids.length; i += 80) {
    const chunk = ids.slice(i, i + 80)
    const values = chunk.map(id => JSON.stringify(id)).join(' ')
    const query = `SELECT ?external ?item ?label ?article WHERE {
      VALUES ?external { ${values} } ?item wdt:${property} ?external.
      OPTIONAL { ?item rdfs:label ?label FILTER(LANG(?label)="ru") }
      OPTIONAL { ?article schema:about ?item; schema:isPartOf <https://ru.wikipedia.org/> }
    }`
    const url = new URL('https://query.wikidata.org/sparql')
    url.search = new URLSearchParams({ query, format: 'json' })
    const result = await request(url)
    for (const binding of result.results.bindings) {
      const id = index.get(binding.external.value)
      if (id === undefined || matches[id]) continue
      matches[id] = { title: binding.label?.value || '', wikipedia: binding.article?.value || '' }
    }
    progress.offsets[property] = Math.min(i + 80, ids.length)
    await writeFile(checkpoint, JSON.stringify(progress))
    if (i % 800 === 0) console.log(property, i, '/', ids.length, 'matched', Object.keys(matches).length)
    await new Promise(resolve => setTimeout(resolve, 400))
  }
}
const articles = Object.entries(matches).filter(([, row]) => row.wikipedia)
for (let i = progress.articleOffset || 0; i < articles.length; i += 20) {
  const chunk = articles.slice(i, i + 20)
  const titles = chunk.map(([, row]) => decodeURIComponent(new URL(row.wikipedia).pathname.slice('/wiki/'.length)).replaceAll('_', ' '))
  const url = new URL('https://ru.wikipedia.org/w/api.php')
  url.search = new URLSearchParams({ action: 'query', prop: 'extracts', explaintext: '1', exintro: '1', redirects: '1', titles: titles.join('|'), format: 'json' })
  const result = await request(url)
  const pageByTitle = new Map(Object.values(result.query.pages).map(page => [page.title, page]))
  const redirects = new Map((result.query.redirects || []).map(row => [row.from, row.to]))
  for (let j = 0; j < chunk.length; j++) {
    const [id] = chunk[j]
    const title = redirects.get(titles[j]) || titles[j]
    const extract = pageByTitle.get(title)?.extract?.trim()
    if (extract && /[А-Яа-яЁё]/.test(extract)) matches[id].overview = extract.slice(0, 1200)
  }
  progress.articleOffset = Math.min(i + 20, articles.length)
  await writeFile(checkpoint, JSON.stringify(progress))
  if (i % 400 === 0) console.log('Wikipedia', i, '/', articles.length)
  await new Promise(resolve => setTimeout(resolve, 2000))
}
await writeFile(new URL('russian-wikidata.json', dataDir), JSON.stringify(matches) + '\n')
console.log('Wikidata results', Object.keys(matches).length, 'descriptions', Object.values(matches).filter(row => row.overview).length)

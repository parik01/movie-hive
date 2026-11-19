import { readFile, writeFile } from 'node:fs/promises'
const data = new URL('./catalog-data/', import.meta.url)
const movies = JSON.parse(await readFile(new URL('expansion-movies.json', data), 'utf8'))
const credits = JSON.parse(await readFile(new URL('film-credits.json', data), 'utf8'))
const missing = movies.filter(movie => movie.tmdb_id && !credits[String(movie.tmdb_id)]?.cast)
const all = {}
for (let offset = 0; offset < missing.length; offset += 40) {
  const slice = missing.slice(offset, offset + 40)
  const values = slice.map(row => JSON.stringify(String(row.tmdb_id))).join(' ')
  const query = `SELECT ?id ?actor ?ru ?en WHERE {
    VALUES ?id { ${values} } ?film wdt:P4947 ?id; wdt:P161 ?actor.
    OPTIONAL { ?actor rdfs:label ?ru FILTER(LANG(?ru)="ru") }
    OPTIONAL { ?actor rdfs:label ?en FILTER(LANG(?en)="en") }
  }`
  const url = new URL('https://query.wikidata.org/sparql')
  url.search = new URLSearchParams({ query, format: 'json' })
  const response = await fetch(url, { headers: { 'User-Agent': 'MovieHive/1.0 local catalog metadata' }, signal: AbortSignal.timeout(45000) })
  if (!response.ok) throw new Error(`Wikidata HTTP ${response.status}`)
  const result = await response.json()
  for (const row of result.results.bindings) {
    const name = row.ru?.value || row.en?.value
    if (name) (all[row.id.value] ??= []).push(name)
  }
  await new Promise(resolve => setTimeout(resolve, 1000))
}
for (const id of Object.keys(all)) all[id] = [...new Set(all[id])].slice(0, 4).join('|')
await writeFile(new URL('wikidata-actors.json', data), JSON.stringify(all, null, 2) + '\n')
console.log('Additional movie casts', Object.keys(all).length, '/', missing.length)

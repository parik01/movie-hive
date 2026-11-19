import { readFile, writeFile } from 'node:fs/promises'

const data = new URL('./catalog-data/', import.meta.url)
const shows = JSON.parse(await readFile(new URL('expansion-tvmaze.json', data), 'utf8'))
const wiki = JSON.parse(await readFile(new URL('russian-wikidata.json', data), 'utf8'))
const missing = shows.filter(show => !/[А-Яа-яЁё]/.test(show.title) && !/[А-Яа-яЁё]/.test(wiki[show.id]?.title || ''))
const path = new URL('tv-russian-titles.json', data)
let progress
try { progress = JSON.parse(await readFile(path, 'utf8')) } catch { progress = {} }
for (let index = 0; index < missing.length; index++) {
  const show = missing[index]
  if (Object.hasOwn(progress, show.id)) continue
  const showId = -1000000 - show.id
  const response = await fetch(`https://api.tvmaze.com/shows/${showId}/akas`, {
    headers: { 'User-Agent': 'MovieHive local catalog' }, signal: AbortSignal.timeout(10000),
  })
  if (response.status === 429) { console.log('Rate limited at', index); break }
  if (!response.ok) { console.log('HTTP', response.status, 'at', index); break }
  const aliases = await response.json()
  progress[show.id] = aliases.find(alias => alias.country?.code === 'RU')?.name || ''
  await writeFile(path, JSON.stringify(progress))
  if (index % 50 === 0) console.log(index, '/', missing.length, 'translated', Object.values(progress).filter(Boolean).length)
  await new Promise(resolve => setTimeout(resolve, 700))
}
console.log('TV title lookups', Object.keys(progress).length, '/', missing.length, 'Russian titles', Object.values(progress).filter(Boolean).length)

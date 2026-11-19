import { readFile, writeFile } from 'node:fs/promises'

const path = new URL('./catalog-data/expansion-anime.json', import.meta.url)
const output = new URL('./catalog-data/anime-russian-titles.json', import.meta.url)
const entries = JSON.parse(await readFile(path, 'utf8'))
const labels = {}
for (let index = 0; index < entries.length; index += 50) {
  const ids = entries.slice(index, index + 50).map(row => -2000000 - row.id)
  const url = new URL('https://shikimori.one/api/animes')
  url.search = new URLSearchParams({ ids: ids.join(','), limit: '50' })
  const response = await fetch(url, { headers: { 'User-Agent': 'MovieHive local catalog' }, signal: AbortSignal.timeout(15000) })
  if (!response.ok) throw new Error(`Shikimori returned ${response.status} at index ${index}`)
  for (const anime of await response.json()) {
    if (anime.russian) labels[String(-2000000 - anime.id)] = anime.russian
  }
  await new Promise(resolve => setTimeout(resolve, 750))
}
await writeFile(output, JSON.stringify(labels, null, 2) + '\n')
console.log('Russian titles', Object.keys(labels).length, 'of', entries.length)

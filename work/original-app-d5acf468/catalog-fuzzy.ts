import type { CatalogFilm } from './app/cmps/views/film/view/local-catalog'

// Used only after the normal search returned nothing, so exact results never change.
const cyrillic: Record<string, string> = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'o', ж: 'j', з: 'z', и: 'i', й: 'i', к: 'k', л: 'l', м: 'm', н: 'n',
  о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 's', ч: 'c', ш: 'x', щ: 'x', ъ: '', ы: 'i', ь: '', э: 'e', ю: 'iu', я: 'ia',
}
const latinRules: [RegExp, string][] = [
  [/^wr/g, 'r'], [/^kn/g, 'n'], [/^x/g, 'z'], [/sch/g, 'x'], [/tch/g, 'c'], [/sh/g, 'x'], [/chr/g, 'kr'], [/ch/g, 'c'], [/ph/g, 'f'], [/th/g, 't'],
  [/a([^aeiouy])e$/g, 'ei$1'], [/(?<=[^aeiou])e$/g, ''], [/ay|ai/g, 'ei'], [/igh/g, 'ai'], [/gh$/g, ''], [/gh/g, 'g'], [/ck/g, 'k'], [/qu/g, 'kv'], [/x/g, 'ks'], [/c(?=[eiy])/g, 's'], [/(?<!^)c(?=[^h]|$)/g, 'k'], [/^c(?=[^h])/g, 'k'],
  [/ee|ea|ie/g, 'i'], [/oo|ou/g, 'u'], [/w/g, 'v'], [/y/g, 'i'],
]
export const searchWords = (text: unknown) => String(text ?? '').normalize('NFKC').toLocaleLowerCase('ru').replace(/ё/g, 'е')
  .normalize('NFD').replace(/(?<![иИ])\p{Diacritic}/gu, '').normalize('NFC').split(/[^\p{L}\p{N}]+/u).filter(Boolean)

/** Rough sound of a Russian or Latin spelling, comparable between both alphabets. */
export function soundOf(word: string) {
  let value = word.toLocaleLowerCase('ru')
  if (/[а-яё]/.test(value)) value = Array.from(value.replace(/дж/g, 'ж').replace(/кс/g, 'ks'), letter => cyrillic[letter] ?? letter).join('')
  else {
    // "ch" becomes a private symbol first, otherwise the later "c" rules would change it.
    value = value.replace(/tch|ch(?!r)/g, '\u0001')
    for (const [pattern, replacement] of latinRules) value = value.replace(pattern, replacement)
    value = value.replaceAll('\u0001', 'c')
  }
  return value.replace(/(.)\1+/g, '$1')
}

const vowel = (letter: string) => 'aeiou'.includes(letter)
const similar = new Set(['sz', 'ck', 'gj', 'cj', 'hk', 'gh', 'cx', 'jz', 'uv', 'fv', 'bv', 'dt', 'st', 'iv', 'ij', 'sx', 'cs'])
const swapCost = (a: string, b: string) => a === b ? 0 : vowel(a) && vowel(b) ? .25 : similar.has(a < b ? a + b : b + a) ? .35 : 1
const dropCost = (letter: string) => vowel(letter) ? .35 : letter === 'h' || letter === 'g' ? .5 : 1

export function soundSimilarity(first: string, second: string) {
  let row = [0]
  for (let j = 0; j < second.length; j++) row.push(row[j] + dropCost(second[j]))
  for (let i = 0; i < first.length; i++) {
    const next = [row[0] + dropCost(first[i])]
    for (let j = 0; j < second.length; j++) next.push(Math.min(
      row[j] + swapCost(first[i], second[j]), row[j + 1] + dropCost(first[i]), next[j] + dropCost(second[j])))
    row = next
  }
  return 1 - row[second.length] / Math.max(first.length, second.length, 1)
}

/** Edit distance with neighbouring letters swapped counted once; stops above the limit. */
export function typoDistance(first: string, second: string, limit: number) {
  if (Math.abs(first.length - second.length) > limit) return limit + 1
  let before: number[] = []
  let row = Array.from({ length: second.length + 1 }, (_, index) => index)
  for (let i = 1; i <= first.length; i++) {
    const next = [i]
    for (let j = 1; j <= second.length; j++) {
      let value = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (first[i - 1] === second[j - 1] ? 0 : 1))
      if (i > 1 && j > 1 && first[i - 1] === second[j - 2] && first[i - 2] === second[j - 1]) value = Math.min(value, before[j - 2] + 1)
      next.push(value)
    }
    if (Math.min(...next) > limit) return limit + 1
    before = row
    row = next
  }
  return row[second.length]
}

type Person = { name: string; sounds: string[]; surname: string; weight: number }
export interface Correction { query: string; kind: 'person' | 'title' }
type Match = Correction & { distance: number }

export function createFuzzySearch(catalog: CatalogFilm[]) {
  let people: Person[] | undefined
  let words: Map<string, Set<number>> | undefined
  const weights = catalog.map(film => Math.log10(10 + (Number(film.vote_count) || 0)))

  function loadPeople() {
    const found = new Map<string, number>()
    catalog.forEach((film, index) => {
      const add = (list: unknown, share: number) => {
        for (const raw of String(list ?? '').split('|')) {
          const name = raw.trim()
          if (name && !/[а-яё]/i.test(name)) found.set(name, (found.get(name) ?? 0) + weights[index] * share)
        }
      }
      add(film.director, 1.5)
      add(film.cast, 1)
    })
    return [...found].flatMap(([name, weight]) => {
      const parts = searchWords(name).filter(part => part !== 'jr' && part !== 'sr')
      const surname = parts.at(-1)
      return surname ? [{ name, weight, surname, sounds: parts.map(soundOf) }] : []
    })
  }
  function loadWords() {
    const index = new Map<string, Set<number>>()
    catalog.forEach((film, position) => {
      for (const word of searchWords([film.title, film.original_title, film.search_aliases].join(' '))) {
        const films = index.get(word) ?? new Set<number>()
        films.add(position)
        index.set(word, films)
      }
    })
    return index
  }

  /** Russian spelling of a foreign name: «Киану Ривз» finds Keanu Reeves. */
  function person(query: string): Match | undefined {
    const parts = searchWords(query)
    if (!parts.length || parts.length > 3 || parts.some(part => part.length < (parts.length > 1 ? 2 : 3)) || !parts.every(part => /^[а-яё]+$/.test(part))) return
    const sounds = parts.map(soundOf)
    let best: { person: Person; similarity: number; score: number } | undefined
    for (const candidate of people ??= loadPeople()) {
      let similarity: number
      if (sounds.length === 1) similarity = soundSimilarity(sounds[0], candidate.sounds.at(-1)!)
      else {
        // Names are written in order: first name to first name, surname to surname.
        const last = soundSimilarity(sounds.at(-1)!, candidate.sounds.at(-1)!)
        if (last < .68) continue
        const first = soundSimilarity(sounds[0], candidate.sounds[0])
        // Two or three letters resemble too many names to be forgiven a mistake.
        if (first < (parts[0].length < 4 ? .85 : .55)) continue
        similarity = (last * 1.3 + first) / 2.3
      }
      if (similarity < (sounds.length === 1 ? .84 : .74)) continue
      const score = similarity + Math.min(.09, Math.log10(1 + candidate.weight) * .045)
      if (!best || score > best.score) best = { person: candidate, similarity, score }
    }
    return best && { query: parts.length === 1 ? best.person.surname[0].toUpperCase() + best.person.surname.slice(1) : best.person.name, kind: 'person', distance: 1 - best.similarity }
  }

  /** Misspelled title: «гарри потер» finds «Гарри Поттер». Every word must have a close match in one title. */
  function title(query: string): Match | undefined {
    const parts = searchWords(query)
    if (!parts.length || parts.length > 6) return
    const index = words ??= loadWords()
    let films: Map<number, { distance: number; words: string[] }> | undefined
    for (const part of parts) {
      const limit = part.length < 4 ? 0 : part.length < 8 ? 1 : 2
      const matches = new Map<number, { distance: number; word: string }>()
      for (const [word, positions] of index) {
        const distance = word === part ? 0 : limit && word[0] === part[0] || limit && word[1] === part[1] ? typoDistance(part, word, limit) : limit + 1
        if (distance > limit) continue
        for (const position of positions) {
          const known = matches.get(position)
          if (!known || distance < known.distance) matches.set(position, { distance, word })
        }
      }
      const next = new Map<number, { distance: number; words: string[] }>()
      for (const [position, match] of matches) {
        const previous = films ? films.get(position) : { distance: 0, words: [] }
        if (previous) next.set(position, { distance: previous.distance + match.distance, words: [...previous.words, match.word] })
      }
      if (!next.size) return
      films = next
    }
    const best = [...films!].sort(([a, x], [b, y]) => x.distance - y.distance || weights[b] - weights[a])[0]
    return { query: best[1].words.join(' '), kind: 'title', distance: best[1].distance }
  }

  return (query: string): Correction | undefined => {
    const byTitle = title(query)
    const byPerson = person(query)
    // One wrong letter in a title is a stronger signal than a similar surname, unless the name sounds identical.
    const preferPerson = byPerson && (!byTitle || byTitle.distance > 1 || byTitle.distance === 1 && byPerson.distance < .05)
    const found = preferPerson ? byPerson : byTitle ?? byPerson
    return found && { query: found.query, kind: found.kind }
  }
}

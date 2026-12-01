// Cross-media relationships are separate from the sequential collection/achievement index.
import { animeStoryGroups } from './anime-series-registry'
import { jojoMainIds,jojoCombinedId,jojoSpinoffId } from './jojo-series'
import type { CatalogSummary } from './local-catalog'
type Story = { id?: number; aliases?: readonly number[]; imdb?: string; role: string }
type Group = { key: string; title: string; members: Story[] }
const movie = (id: number, role = 'Фильм'): Story => ({ id, role })
const show = (imdb: string, role = 'Сериал'): Story => ({ imdb, role })
export const connectedStories: Group[] = [
  ...animeStoryGroups.map(group=>({key:group.key,title:group.title,members:group.members})),
  {key:'jojo',title:'Невероятные приключения ДжоДжо',members:[...jojoMainIds.map((id,i)=>({id,role:['Части 1–2','Часть 3 · начало','Часть 3 · Египет','Часть 4','Часть 5','Часть 6 · выпуск 1','Часть 6 · выпуск 2','Часть 6 · выпуск 3','Часть 7'][i]})),{id:jojoSpinoffId,role:'Спин-офф'},{id:jojoCombinedId,role:'Объединённая версия'}]},
  // Disney explicitly describes these three miniseries as one trilogy.
  {key:'wandavision-trilogy',title:'Трилогия Ванды и Вижна',members:[{id:1000085271,aliases:[-1041748],imdb:'tt9140560',role:'Первая часть'},{id:1000138501,aliases:[-1058948],imdb:'tt15571732',role:'Вторая часть · спин-офф'},{id:1000213375,aliases:[-1064950],imdb:'tt23112594',role:'Заключительная часть'}]},
  {key:'breaking-bad',title:'Во все тяжкие',members:[show('tt0903747','Основной сериал'),show('tt3032476','Приквел / спин-офф'),show('tt9243946','Фильм-продолжение')]},
  {key:'westeros',title:'Мир Вестероса',members:[{id:-1000082,imdb:'tt0944947',role:'Основной сериал'},{id:1000094997,imdb:'tt11198330',role:'Приквел'},{id:1000224372,imdb:'tt27497448',role:'Приквел'}]},
  {key:'walking-dead',title:'Ходячие мертвецы',members:[show('tt1520211','Основной сериал'),show('tt3743822','Спин-офф'),show('tt18546730','Спин-офф'),show('tt13062500','Спин-офф'),show('tt9859436','Спин-офф')]},
  {key:'yellowstone',title:'Вселенная Йеллоустоуна',members:[show('tt4236770','Основной сериал'),show('tt13991232','Приквел'),show('tt18335752','Приквел')]},
  {key:'star-wars',title:'Звёздные войны',members:[...([11,1891,1892,1893,1894,1895,140607,181808,181812].map(id=>movie(id))),movie(330459,'Спин-офф'),movie(348350,'Спин-офф'),show('tt8111088','Сериал'),show('tt9253284','Сериал'),show('tt13622776','Сериал'),show('tt8466564','Сериал'),show('tt0458290','Мультсериал'),show('tt2930604','Мультсериал')]},
  {key:'kung-fu-panda',title:'Кунг-фу Панда',members:[movie(9502),movie(49444),movie(140300),movie(1011985),show('tt1545214','Мультсериал'),show('tt18783984','Мультсериал')]},
  {key:'shrek',title:'Мир Шрека',members:[movie(808),movie(809),movie(810),movie(10192),movie(417859,'Спин-офф'),movie(315162,'Продолжение спин-оффа')]},
  {key:'madagascar',title:'Мадагаскар',members:[movie(953),movie(10527),movie(80321),movie(270946,'Спин-офф'),show('tt0892700','Мультсериал'),show('tt3807022','Мультсериал')]},
  {key:'dragons',title:'Как приручить дракона',members:[movie(10191),movie(82702),movie(166428),movie(638507,'Спецвыпуск'),show('tt2325846','Мультсериал')]},
  {key:'despicable-me',title:'Гадкий я и Миньоны',members:[movie(20352),movie(93456),movie(324852),movie(519182),movie(211672,'Спин-офф'),movie(438148,'Спин-офф')]},
  {key:'rocky',title:'Рокки и Крид',members:[movie(1366),movie(1367),movie(1371),movie(1374),movie(1369),movie(1246),movie(312221,'Спин-офф'),movie(480530,'Продолжение спин-оффа'),movie(677179,'Продолжение спин-оффа')]},
  {key:'ice-age-world',title:'Вселенная Ледникового периода',members:[movie(425),movie(950),movie(8355),movie(57800),movie(278154),movie(774825,'Спин-офф')]},
  {key:'boss-baby-world',title:'Вселенная Босса-молокососа',members:[movie(295693),movie(459151),show('tt7741824','Мультсериал'),show('tt19361940','Мультсериал')]},
  {key:'spongebob-world',title:'Вселенная Губки Боба',members:[movie(11836),movie(228165),movie(400160),movie(991494),show('tt0206512','Основной мультсериал'),show('tt10436284','Спин-офф')]},
  {key:'john-wick',title:'Джон Уик',members:[movie(245891),movie(324552),movie(458156),movie(603692),movie(541671,'Спин-офф'),show('tt6486762','Приквел-сериал')]},
]
const matchesStory = (member: Story, film: Pick<CatalogSummary,'id'> & { imdb_id?: unknown }) => member.id === film.id || !!member.aliases?.includes(film.id) || (!!member.imdb && member.imdb === film.imdb_id)
export function storyGroupFor(film: Pick<CatalogSummary,'id'> & { imdb_id?: unknown }) {
  return connectedStories.find(group => group.members.some(member => matchesStory(member,film)))
}
export async function resolveStoryGroup(film: CatalogSummary, lookup: (ids: string, signal: AbortSignal) => Promise<CatalogSummary[]>, signal: AbortSignal) {
  const group = storyGroupFor(film)
  if (!group) return
  const ids = group.members.flatMap(member => matchesStory(member,film) ? [] : [...(member.id === undefined ? [] : [member.id]), ...(member.aliases ?? [])])
  const imdbs = group.members.filter(member => member.imdb && !matchesStory(member,film))
  const [byId, byImdb] = await Promise.all([
    ids.length ? lookup(ids.join(','), signal).catch(() => []) : Promise.resolve([]),
    imdbs.length ? fetch('/api/catalog/import-match', { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(imdbs.map(member=>({imdb:member.imdb}))),signal })
      .then(async response => response.ok ? await response.json() as CatalogSummary[][] : []).catch(() => []) : Promise.resolve([]),
  ])
  signal.throwIfAborted()
  const entries = group.members.flatMap<CatalogSummary & { relation: string }>(member => {
    const item = matchesStory(member,film) ? film : member.id !== undefined
      ? byId.find(item => item.id === member.id) ?? byId.find(item=>matchesStory(member,item)) ?? byImdb.flat().find(item=>!!member.imdb && item.imdb_id === member.imdb)
      : byImdb.flat().find(item=>item.imdb_id === member.imdb)
    return item && item.id !== film.id ? [{ ...item, relation: member.role }] : []
  })
  return { key: group.key, title: group.title, items: [...new Map(entries.map(item=>[item.id,item])).values()].sort((a,b)=>(Number(a.release_year)||9999)-(Number(b.release_year)||9999)||a.id-b.id) }
}

// Cross-media relationships are separate from the sequential collection/achievement index.
import { animeStoryGroups } from './anime-series-registry'
import { jojoMainIds,jojoCombinedId,jojoSpinoffId } from './jojo-series'
import type { CatalogSummary } from './local-catalog'
type Story = { id?: number; aliases?: readonly number[]; imdb?: string; role: string }
type Group = { key: string; title: string; members: Story[] }
const movie = (id: number, role = 'Фильм'): Story => ({ id, role })
const show = (imdb: string, role = 'Сериал'): Story => ({ imdb, role })
export const extraSeriesIdentities = [
  {
    "id": -1076566,
    "tvmaze_id": 76566,
    "title": "Джорджи и Мэнди: Первый брак",
    "original_title": "Georgie & Mandy's First Marriage",
    "release_year": 2024,
    "kind": "tv",
    "tmdb_type": "tv",
    "genres": "Drama",
    "cast": "",
    "search_aliases": "Джорджи и Мэнди: Первый брак|Georgie & Mandy's First Marriage",
    "source_tvmaze": "https://www.tvmaze.com/shows/76566",
    "source_metadata_license": "CC BY-SA 4.0"
  },
  {
    "id": -1084526,
    "tvmaze_id": 84526,
    "title": "Маршалы",
    "original_title": "Marshals",
    "release_year": 2026,
    "kind": "tv",
    "tmdb_type": "tv",
    "genres": "Drama",
    "cast": "",
    "search_aliases": "Маршалы|Marshals",
    "source_tvmaze": "https://www.tvmaze.com/shows/84526",
    "source_metadata_license": "CC BY-SA 4.0"
  },
  {
    "id": -1072619,
    "tvmaze_id": 72619,
    "title": "Спартак: Дом Ашура",
    "original_title": "Spartacus: House of Ashur",
    "release_year": 2025,
    "kind": "tv",
    "tmdb_type": "tv",
    "genres": "Drama",
    "cast": "",
    "search_aliases": "Спартак: Дом Ашура|Spartacus: House of Ashur",
    "source_tvmaze": "https://www.tvmaze.com/shows/72619",
    "source_metadata_license": "CC BY-SA 4.0"
  },
  {
    "id": -1061910,
    "tvmaze_id": 61910,
    "title": "Босс-молокосос: Снова в колыбели",
    "original_title": "The Boss Baby: Back in the Crib",
    "release_year": 2022,
    "kind": "cartoon",
    "tmdb_type": "tv",
    "genres": "Animation",
    "cast": "",
    "search_aliases": "Босс-молокосос: Снова в колыбели|The Boss Baby: Back in the Crib",
    "source_tvmaze": "https://www.tvmaze.com/shows/61910",
    "source_metadata_license": "CC BY-SA 4.0",
    "tmdb_seasons": "[[1,12],[2,16]]"
  },
  {
    "id": -1082759,
    "tvmaze_id": 82759,
    "title": "911: Нэшвилл",
    "original_title": "9-1-1: Nashville",
    "release_year": 2025,
    "kind": "tv",
    "tmdb_type": "tv",
    "genres": "Drama",
    "cast": "",
    "search_aliases": "911: Нэшвилл|9-1-1: Nashville",
    "source_tvmaze": "https://www.tvmaze.com/shows/82759",
    "source_metadata_license": "CC BY-SA 4.0"
  },
  {
    "id": -1042164,
    "tvmaze_id": 42164,
    "title": "911: Одинокая звезда",
    "original_title": "9-1-1: Lone Star",
    "release_year": 2020,
    "kind": "tv",
    "tmdb_type": "tv",
    "genres": "Drama",
    "cast": "",
    "search_aliases": "911: Одинокая звезда|9-1-1: Lone Star",
    "source_tvmaze": "https://www.tvmaze.com/shows/42164",
    "source_metadata_license": "CC BY-SA 4.0"
  },
  {
    "id": -1028152,
    "tvmaze_id": 28152,
    "title": "911",
    "original_title": "9-1-1",
    "release_year": 2018,
    "kind": "tv",
    "tmdb_type": "tv",
    "genres": "Drama",
    "cast": "",
    "search_aliases": "911|9-1-1",
    "source_tvmaze": "https://www.tvmaze.com/shows/28152",
    "source_metadata_license": "CC BY-SA 4.0"
  },
  {
    "id": -1066869,
    "tvmaze_id": 66869,
    "title": "Элсбет",
    "original_title": "Elsbeth",
    "release_year": 2024,
    "kind": "tv",
    "tmdb_type": "tv",
    "genres": "Drama",
    "cast": "",
    "search_aliases": "Элсбет|Elsbeth",
    "source_tvmaze": "https://www.tvmaze.com/shows/66869",
    "source_metadata_license": "CC BY-SA 4.0"
  },
  {
    "id": -1000290,
    "tvmaze_id": 290,
    "title": "Время приключений",
    "original_title": "Adventure Time",
    "release_year": 2010,
    "kind": "cartoon",
    "tmdb_type": "tv",
    "genres": "Animation",
    "cast": "",
    "search_aliases": "Время приключений|Adventure Time",
    "source_tvmaze": "https://www.tvmaze.com/shows/290",
    "source_metadata_license": "CC BY-SA 4.0"
  },
  {
    "id": -1056904,
    "tvmaze_id": 56904,
    "title": "Время приключений: Фионна и Кейк",
    "original_title": "Adventure Time: Fionna and Cake",
    "release_year": 2023,
    "kind": "cartoon",
    "tmdb_type": "tv",
    "genres": "Animation",
    "cast": "",
    "search_aliases": "Время приключений: Фионна и Кейк|Adventure Time: Fionna and Cake",
    "source_tvmaze": "https://www.tvmaze.com/shows/56904",
    "source_metadata_license": "CC BY-SA 4.0"
  },
  {
    "id": -1001615,
    "tvmaze_id": 1615,
    "title": "Вселенная Стивена",
    "original_title": "Steven Universe",
    "release_year": 2013,
    "kind": "cartoon",
    "tmdb_type": "tv",
    "genres": "Animation",
    "cast": "",
    "search_aliases": "Вселенная Стивена|Steven Universe",
    "source_tvmaze": "https://www.tvmaze.com/shows/1615",
    "source_metadata_license": "CC BY-SA 4.0"
  },
  {
    "id": -1045148,
    "tvmaze_id": 45148,
    "title": "Вселенная Стивена: Будущее",
    "original_title": "Steven Universe Future",
    "release_year": 2019,
    "kind": "cartoon",
    "tmdb_type": "tv",
    "genres": "Animation",
    "cast": "",
    "search_aliases": "Вселенная Стивена: Будущее|Steven Universe Future",
    "source_tvmaze": "https://www.tvmaze.com/shows/45148",
    "source_metadata_license": "CC BY-SA 4.0"
  },
  {
    "id": -1074419,
    "tvmaze_id": 74419,
    "title": "Мегамозг правит!",
    "original_title": "Megamind Rules!",
    "release_year": 2024,
    "kind": "cartoon",
    "tmdb_type": "tv",
    "genres": "Animation",
    "cast": "",
    "search_aliases": "Мегамозг правит!|Megamind Rules!",
    "source_tvmaze": "https://www.tvmaze.com/shows/74419",
    "source_metadata_license": "CC BY-SA 4.0"
  },
  {
    "id": -1005557,
    "tvmaze_id": 5557,
    "title": "Леди Баг и Супер-Кот",
    "original_title": "Miraculous: Tales of Ladybug & Cat Noir",
    "release_year": 2015,
    "kind": "cartoon",
    "tmdb_type": "tv",
    "genres": "Animation",
    "cast": "",
    "search_aliases": "Леди Баг и Супер-Кот|Miraculous: Tales of Ladybug & Cat Noir",
    "source_tvmaze": "https://www.tvmaze.com/shows/5557",
    "source_metadata_license": "CC BY-SA 4.0"
  },
  {
    "id": -1035181,
    "tvmaze_id": 35181,
    "title": "Босс-молокосос: Снова в деле",
    "original_title": "The Boss Baby: Back in Business",
    "release_year": 2018,
    "kind": "cartoon",
    "tmdb_type": "tv",
    "genres": "Animation",
    "cast": "",
    "search_aliases": "Босс-молокосос: Снова в деле|The Boss Baby: Back in Business",
    "source_tvmaze": "https://www.tvmaze.com/shows/35181",
    "source_metadata_license": "CC BY-SA 4.0",
    "tmdb_seasons": "[[1,13],[2,13],[3,11],[4,12]]"
  },
  {
    "id": -1026020,
    "tvmaze_id": 26020,
    "title": "Детство Шелдона",
    "original_title": "Young Sheldon",
    "release_year": 2017,
    "kind": "tv",
    "tmdb_type": "tv",
    "genres": "Drama",
    "cast": "",
    "search_aliases": "Детство Шелдона|Young Sheldon",
    "source_tvmaze": "https://www.tvmaze.com/shows/26020",
    "source_metadata_license": "CC BY-SA 4.0"
  },
  {
    "id": -1000716,
    "tvmaze_id": 716,
    "title": "Спартак",
    "original_title": "Spartacus",
    "release_year": 2010,
    "kind": "tv",
    "tmdb_type": "tv",
    "genres": "Drama",
    "cast": "",
    "search_aliases": "Спартак|Spartacus",
    "source_tvmaze": "https://www.tvmaze.com/shows/716",
    "source_metadata_license": "CC BY-SA 4.0"
  },
  {
    "id": -1000358,
    "tvmaze_id": 358,
    "title": "Спартак: Боги арены",
    "original_title": "Spartacus: Gods of the Arena",
    "release_year": 2011,
    "kind": "tv",
    "tmdb_type": "tv",
    "genres": "Drama",
    "cast": "",
    "search_aliases": "Спартак: Боги арены|Spartacus: Gods of the Arena",
    "source_tvmaze": "https://www.tvmaze.com/shows/358",
    "source_metadata_license": "CC BY-SA 4.0"
  },
  {
    "id": -1000056,
    "tvmaze_id": 56,
    "title": "Полиция Чикаго",
    "original_title": "Chicago P.D.",
    "release_year": 2014,
    "kind": "tv",
    "tmdb_type": "tv",
    "genres": "Drama",
    "cast": "",
    "search_aliases": "Полиция Чикаго|Chicago P.D.",
    "source_tvmaze": "https://www.tvmaze.com/shows/56",
    "source_metadata_license": "CC BY-SA 4.0"
  },
  {
    "id": -1046849,
    "tvmaze_id": 46849,
    "title": "Время приключений: Далёкие земли",
    "original_title": "Adventure Time: Distant Lands",
    "release_year": 2020,
    "kind": "cartoon",
    "tmdb_type": "tv",
    "genres": "Animation",
    "cast": "",
    "tmdb_seasons": "[[1,4]]",
    "source_tvmaze": "https://www.tvmaze.com/shows/46849/adventure-time-distant-lands",
    "source_metadata_license": "CC BY-SA 4.0"
  },
  {
    "id": -1042437,
    "tvmaze_id": 42437,
    "title": "Лагерь Коралл: Детство Губки Боба",
    "original_title": "Kamp Koral: SpongeBob's Under Years",
    "release_year": 2021,
    "kind": "cartoon",
    "tmdb_type": "tv",
    "genres": "Animation",
    "cast": "",
    "tmdb_seasons": "[[1,26],[2,13]]",
    "source_tvmaze": "https://www.tvmaze.com/shows/42437/kamp-koral-spongebobs-under-years",
    "source_metadata_license": "CC BY-SA 4.0"
  }
] satisfies import('./local-catalog').CatalogFilm[]
const tvmaze = (id:number,role='Сериал'):Story=>({id:-1000000-id,role})
export const connectedStories: Group[] = [
  {key:'big-bang',title:'Вселенная Теории большого взрыва',members:[show('tt0898266','Основной сериал'),{...tvmaze(26020,'Приквел'),imdb:'tt6226232'},tvmaze(76566,'Спин-офф')]},
  {key:'chicago',title:'Вселенная Чикаго',members:[show('tt2261391'),{...tvmaze(56),imdb:'tt2805096'},show('tt4655480'),show('tt5640060')]},
  {key:'911',title:'Вселенная 911',members:[{...tvmaze(28152,'Основной сериал'),imdb:'tt7235466'},{...tvmaze(42164,'Спин-офф'),imdb:'tt10323338'},tvmaze(82759,'Спин-офф')]},
  {key:'good-wife',title:'Вселенная Хорошей жены',members:[show('tt1442462','Основной сериал'),show('tt5853176','Спин-офф'),tvmaze(66869,'Спин-офф')]},
  {key:'spartacus',title:'Вселенная Спартака',members:[{...tvmaze(716,'Основной сериал'),imdb:'tt1442449'},{...tvmaze(358,'Приквел'),imdb:'tt1758429'},tvmaze(72619,'Альтернативное ответвление')]},
  {key:'law-order',title:'Вселенная Закона и порядка',members:[show('tt0098844'),show('tt0203259'),show('tt0275140'),show('tt12677870'),show('tt14212076')]},
  {key:'adventure-time',title:'Вселенная Времени приключений',members:[{...tvmaze(290,'Основной мультсериал'),imdb:'tt1305826'},{...tvmaze(46849,'Спецвыпуски'),imdb:'tt11165358'},tvmaze(56904,'Спин-офф')]},
  {key:'steven-universe',title:'Вселенная Стивена',members:[{...tvmaze(1615,'Основной мультсериал'),imdb:'tt3061046'},show('tt10515852','Фильм'),tvmaze(45148,'Продолжение')]},
  {key:'miraculous',title:'Вселенная Леди Баг и Супер-Кота',members:[{...tvmaze(5557,'Основной мультсериал'),imdb:'tt2580046'},movie(1147400,'Спецвыпуск'),movie(1147416,'Спецвыпуск'),movie(1147411,'Спецвыпуск'),show('tt10364034','Отдельная экранизация')]},
  {key:'megamind',title:'Вселенная Мегамозга',members:[movie(38055),movie(1239251,'Продолжение'),tvmaze(74419,'Мультсериал')]},
  {key:'spirit',title:'Вселенная Спирита',members:[movie(9023),movie(637693,'Отдельная история'),show('tt6710838','Мультсериал')]},
  {key:'paw-patrol',title:'Вселенная Щенячьего патруля',members:[show('tt3121722','Мультсериал'),movie(675445),movie(893723),movie(1185806)]},
  {key:'lego-movies',title:'Вселенная Лего',members:[movie(137106),movie(280217),movie(324849,'Спин-офф'),movie(274862,'Отдельная история')]},
  {key:'quiet-place-world',title:'Вселенная Тихого места',members:[movie(447332),movie(520763),movie(762441,'Приквел')]},
  {key:'mad-max-world',title:'Вселенная Безумного Макса',members:[movie(9659),movie(8810),movie(9355),movie(76341),movie(786892,'Приквел')]},
  ...animeStoryGroups.map(group=>({key:group.key,title:group.title,members:group.members})),
  {key:'jojo',title:'Невероятные приключения ДжоДжо',members:[...jojoMainIds.map((id,i)=>({id,role:['Части 1–2','Часть 3 · начало','Часть 3 · Египет','Часть 4','Часть 5','Часть 6 · выпуск 1','Часть 6 · выпуск 2','Часть 6 · выпуск 3','Часть 7'][i]})),{id:jojoSpinoffId,role:'Спин-офф'},{id:jojoCombinedId,role:'Объединённая версия'}]},
  // Disney explicitly describes these three miniseries as one trilogy.
  {key:'wandavision-trilogy',title:'Трилогия Ванды и Вижна',members:[{id:1000085271,aliases:[-1041748],imdb:'tt9140560',role:'Первая часть'},{id:1000138501,aliases:[-1058948],imdb:'tt15571732',role:'Вторая часть · спин-офф'},{id:1000213375,aliases:[-1064950],imdb:'tt23112594',role:'Заключительная часть'}]},
  {key:'breaking-bad',title:'Во все тяжкие',members:[show('tt0903747','Основной сериал'),show('tt3032476','Приквел / спин-офф'),show('tt9243946','Фильм-продолжение')]},
  {key:'westeros',title:'Мир Вестероса',members:[{id:-1000082,imdb:'tt0944947',role:'Основной сериал'},{id:1000094997,imdb:'tt11198330',role:'Приквел'},{id:1000224372,imdb:'tt27497448',role:'Приквел'}]},
  {key:'walking-dead',title:'Ходячие мертвецы',members:[show('tt1520211','Основной сериал'),show('tt3743822','Спин-офф'),show('tt18546730','Спин-офф'),show('tt13062500','Спин-офф'),show('tt9859436','Спин-офф')]},
  {key:'yellowstone',title:'Вселенная Йеллоустоуна',members:[show('tt4236770','Основной сериал'),show('tt13991232','Приквел'),show('tt18335752','Приквел'),tvmaze(84526,'Спин-офф')]},
  {key:'star-wars',title:'Звёздные войны',members:[...([11,1891,1892,1893,1894,1895,140607,181808,181812].map(id=>movie(id))),movie(330459,'Спин-офф'),movie(348350,'Спин-офф'),show('tt8111088','Сериал'),show('tt9253284','Сериал'),show('tt13622776','Сериал'),show('tt8466564','Сериал'),show('tt0458290','Мультсериал'),show('tt2930604','Мультсериал'),show('tt12708542','Мультсериал'),show('tt20600980','Сериал'),show('tt13668894','Сериал'),show('tt12262202','Сериал'),show('tt36594331','Мультсериал'),show('tt32019314','Мультсериал'),show('tt20674124','Мультсериал'),show('tt20723374','Мультсериал'),show('tt8336340','Мультсериал'),movie(12180,'Анимационный фильм')]},
  {key:'kung-fu-panda',title:'Кунг-фу Панда',members:[movie(9502),movie(49444),movie(140300),movie(1011985),show('tt1545214','Мультсериал'),show('tt18783984','Мультсериал')]},
  {key:'shrek',title:'Мир Шрека',members:[movie(808),movie(809),movie(810),movie(10192),movie(417859,'Спин-офф'),movie(315162,'Продолжение спин-оффа')]},
  {key:'madagascar',title:'Мадагаскар',members:[movie(953),movie(10527),movie(80321),movie(270946,'Спин-офф'),show('tt0892700','Мультсериал'),show('tt3807022','Мультсериал')]},
  {key:'dragons',title:'Как приручить дракона',members:[movie(10191),movie(82702),movie(166428),movie(638507,'Спецвыпуск'),show('tt2325846','Мультсериал')]},
  {key:'despicable-me',title:'Гадкий я и Миньоны',members:[movie(20352),movie(93456),movie(324852),movie(519182),movie(211672,'Спин-офф'),movie(438148,'Спин-офф'),movie(1315772,'Продолжение спин-оффа')]},
  {key:'rocky',title:'Рокки и Крид',members:[movie(1366),movie(1367),movie(1371),movie(1374),movie(1375),movie(1246),movie(312221,'Спин-офф'),movie(480530,'Продолжение спин-оффа'),movie(677179,'Продолжение спин-оффа')]},
  {key:'ice-age-world',title:'Вселенная Ледникового периода',members:[movie(425),movie(950),movie(8355),movie(57800),movie(278154),movie(774825,'Спин-офф')]},
  {key:'boss-baby-world',title:'Вселенная Босса-молокососа',members:[movie(295693),movie(459151),{...tvmaze(35181,'Мультсериал'),imdb:'tt7741824'},tvmaze(61910,'Продолжение мультсериала')]},
  {key:'spongebob-world',title:'Вселенная Губки Боба',members:[movie(11836),movie(228165),movie(400160),movie(991494),show('tt0206512','Основной мультсериал'),{...tvmaze(42437,'Спин-офф'),imdb:'tt10436284'}]},
  // Shared worlds are broader than sequential film collections. Label spin-offs
  // and alternate movie cycles explicitly instead of merging their watch order.
  {key:'monsterverse',title:'Вселенная MonsterVerse',members:[movie(124905),movie(293167,'Самостоятельная история Конга'),movie(373571),movie(399566,'Кроссовер'),movie(823464,'Кроссовер'),show('tt17220216','Сериал')]},
  {key:'fast-furious-world',title:'Вселенная Форсажа',members:[...[9799,584,9615,13804,51497,82992,168259,337339,385128,385687].map(id=>movie(id)),movie(384018,'Спин-офф')]},
  {key:'men-in-black-world',title:'Вселенная Людей в чёрном',members:[movie(607),movie(608),movie(41154),movie(479455,'Отдельная история')]},
  {key:'oceans-world',title:'Вселенная друзей Оушена',members:[movie(161),movie(163),movie(298),movie(402900,'Спин-офф')]},
  {key:'transformers-live-world',title:'Трансформеры · игровые фильмы',members:[...[1858,8373,38356,91314,335988].map(id=>movie(id,'Оригинальная киносага')),movie(424783,'Новая киносага'),movie(667538,'Продолжение новой киносаги')]},
  {key:'john-wick',title:'Джон Уик',members:[movie(245891),movie(324552),movie(458156),movie(603692),movie(541671,'Спин-офф'),show('tt6486762','Приквел-сериал')]},
]
const matchesStory = (member: Story, film: Pick<CatalogSummary,'id'> & { imdb_id?: unknown }) => member.id === film.id || !!member.aliases?.includes(film.id) || (!!member.imdb && member.imdb === film.imdb_id)
export function storyGroupFor(film: Pick<CatalogSummary,'id'> & { imdb_id?: unknown }) {
  return connectedStories.find(group => group.members.some(member => matchesStory(member,film)))
}
export async function resolveStoryGroup(film: CatalogSummary, lookup: (ids: string, signal: AbortSignal) => Promise<CatalogSummary[]>, signal: AbortSignal, existing: CatalogSummary[] = []) {
  const group = storyGroupFor(film)
  if (!group) return
  const has = (member:Story) => existing.some(item=>matchesStory(member,item))
  const ids = group.members.flatMap(member => matchesStory(member,film) || has(member) ? [] : [...(member.id === undefined ? [] : [member.id]), ...(member.aliases ?? [])])
  const imdbs = group.members.filter(member => member.imdb && !matchesStory(member,film) && !has(member))
  const [byId, byImdb] = await Promise.all([
    ids.length ? lookup(ids.join(','), signal).catch(() => []) : Promise.resolve([]),
    imdbs.length ? fetch('/api/catalog/import-match', { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(imdbs.map(member=>({imdb:member.imdb}))),signal })
      .then(async response => response.ok ? await response.json() as CatalogSummary[][] : []).catch(() => []) : Promise.resolve([]),
  ])
  signal.throwIfAborted()
  const allById:CatalogSummary[]=[...byId,...existing]
  const allByImdb=[...byImdb.flat(),...existing]
  const entries = group.members.flatMap<CatalogSummary & { relation: string }>(member => {
    const item = matchesStory(member,film) ? film : member.id !== undefined
      ? allById.find(item => item.id === member.id) ?? allById.find(item=>matchesStory(member,item)) ?? allByImdb.find(item=>!!member.imdb && item.imdb_id === member.imdb)
      : allByImdb.find(item=>item.imdb_id === member.imdb)
    return item && item.id !== film.id ? [{ ...item, relation: member.role }] : []
  })
  return { key: group.key, title: group.title, items: [...new Map(entries.map(item=>[item.id,item])).values()].sort((a,b)=>(Number(a.release_year)||9999)-(Number(b.release_year)||9999)||a.id-b.id) }
}

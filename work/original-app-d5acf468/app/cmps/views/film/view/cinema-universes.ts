import { animeStoryGroups } from './anime-series-registry'
import { jojoMainIds, jojoCombinedId, jojoSpinoffId } from './jojo-series'
import { connectedStories } from './connected-stories'
import { curatedFranchises } from './curated-franchises'
import { narutoMovieIds, narutoMovies } from './naruto-movies'

// Cross-series worlds, separate from sequential film collections.
// Movies use internal catalog IDs; imported series also match exact IMDb and known TVmaze-derived catalog IDs.
// Marvel Studios MCU projects, not every Marvel Comics adaptation. Alternate timelines are part of the broader MCU shelf.
export const mcuSeriesImdbIds = [
  'tt9140560', 'tt9208876', 'tt9140554', 'tt10168312', 'tt10160804', 'tt10234724',
  'tt10857164', 'tt10857160', 'tt13157618', 'tt13966962', 'tt15571732',
  'tt18923754', 'tt13623148', 'tt13968252', 'tt16027014', 'tt21066182', 'tt23112594', 'tt16027074',
  // Defenders Saga, included in Marvel's official MCU timeline.
  'tt3322312', 'tt2357547', 'tt3322314', 'tt3322310', 'tt4230076', 'tt5675620',
] as const
export const wandaVisionCatalogIds = [1000085271, 1000138501, 1000213375, -1041748, -1058948, -1064950] as const
interface Universe { key: string; title: string; ids: readonly number[]; seriesIds?: readonly number[]; imdbIds?: readonly string[] }

const explicitUniverses: readonly Universe[] = [
  ...animeStoryGroups.filter(group=>group.key!=='naruto-series').map(group=>({key:group.key,title:group.title,ids:[],seriesIds:group.members.map(member=>member.id)})),
  {key:'jojo',title:'Вселенная ДжоДжо',ids:[],seriesIds:[...jojoMainIds,jojoSpinoffId,jojoCombinedId]},
  ...curatedFranchises.filter(group=>group.seriesIds.length>0).map(group=>({key:group.key,title:group.title.split(' · ')[0]+' · вселенная',ids:group.ids,seriesIds:group.seriesIds})),
  {key:'evangelion-world',title:'Вселенная Евангелиона',ids:[-2002759,-2003784,75629,-2003786,-2000031,-2000032],seriesIds:[-2000030,-1001925]},
  { key:'naruto', title:'Вселенная Наруто', ids:narutoMovieIds, seriesIds:[-2000020,-2001735,-2034566], imdbIds:narutoMovies.map(f=>String(f.imdb_id)) },
  { key: 'mcu', title: 'Кинематографическая вселенная Marvel', ids: [1726,1724,10138,10195,1771,24428,68721,76338,100402,118340,99861,102899,271110,284052,283995,315635,284053,284054,299536,363088,299537,299534,429617,497698,566525,524434,634649,453395,616037,505642,640146,447365,609681,533535,822119,986056,617126,969681], seriesIds: [...wandaVisionCatalogIds,1000084958], imdbIds: mcuSeriesImdbIds },
  // Shared literary setting, not a claim that every adaptation is in the same continuity.
  { key:'middle-earth', title:'Средиземье · Властелин колец и Хоббит', ids:[120,121,122,123,49051,57158,122917,839033], seriesIds:[-1033352], imdbIds:['tt7631058'] },
  { key: 'wizarding-world', title: 'Волшебный мир Гарри Поттера', ids: [671,672,673,674,675,767,12444,12445,259316,338952,338953] },
  { key: 'eastrail', title: 'Вселенная Неуязвимого', ids: [9741,381288,450465] },
  { key: 'conjuring-universe', title: 'Вселенная Заклятия', ids: [138843,259693,423108,1038392,250546,396422,521029,439079,968051] },
  { key: 'toy-story-world', title: 'Вселенная Истории игрушек', ids: [862,863,10193,301528,1084244,718789,256835,213121], imdbIds:['tt2446040','tt3473654'] },

  // Same story world across cinema and television; remakes/reboots are not merged by title.
  { key:'alien', title:'Вселенная Чужого', ids:[348,679,8077,8078,70981,126889,945961], imdbIds:['tt13623632'] },
  { key:'dune-villeneuve', title:'Вселенная Дюны · Дени Вильнёв', ids:[438631,693134], imdbIds:['tt10466872'] },
  { key:'it-muschietti', title:'Вселенная Оно', ids:[346364,474350], imdbIds:['tt19244304'] },
  { key:'batman-reeves', title:'Вселенная Бэтмена · Мэтт Ривз', ids:[414906], imdbIds:['tt15435876'] },
  { key:'dcu', title:'Киновселенная DC · DCU', ids:[1061474], imdbIds:['tt13146488','tt26545355'] },
  { key:'dceu', title:'Расширенная вселенная DC · DCEU', ids:[49521,209112,297761,297762,141052,791373,297802,287947,495764,464052,436969,220289,594767,298618,565770,572802] },
  { key:'arrowverse', title:'Вселенная Стрелы', ids:[], imdbIds:['tt2193021','tt3107288','tt4016454','tt4532368','tt8712204','tt6045840'] },
  { key:'star-trek', title:'Вселенная Звёздного пути', ids:[152,154,157,168,172,174,193,199,200,201,13475,54138,188927], imdbIds:['tt0060028','tt0069637','tt0092455','tt0106145','tt0112178','tt0244365','tt5171438','tt8806524','tt9184820','tt9795876','tt12327578'] },
  { key:'doctor-who', title:'Вселенная Доктора Кто', ids:[15691], imdbIds:['tt0056751','tt0436992','tt31433814','tt0485301','tt0862620','tt5079788','tt0116118','tt30645193'] },
  { key:'stargate', title:'Вселенная Звёздных врат', ids:[2164,13001,12914], imdbIds:['tt0118480','tt0374455','tt1286039','tt7161862'] },
  { key:'the-boys', title:'Вселенная Пацанов', ids:[], seriesIds:[1000076479], imdbIds:['tt1190634','tt13159924','tt16350094'] },
  { key:'dexter', title:'Вселенная Декстера', ids:[], seriesIds:[-1000161,-1058846,1000219937,1000259909,-1007001], imdbIds:['tt0773262','tt14164730','tt32252772','tt33043892','tt1595870'] },
  { key:'vikings', title:'Вселенная Викингов', ids:[], seriesIds:[-1000029,-1045121], imdbIds:['tt2306299','tt11311302'] },
  { key:'archieverse', title:'Вселенная Ривердейла · Archieverse', ids:[], seriesIds:[-1005262,-1032649,-1040541], imdbIds:['tt5420376','tt7569592','tt10312964'] },
  { key:'vampire-diaries', title:'Вселенная Дневников вампира', ids:[], seriesIds:[-1000063,-1000062,-1036708], imdbIds:['tt1405406','tt2632424','tt8103070'] },
  { key:'money-heist', title:'Вселенная Бумажного дома', ids:[], seriesIds:[-1027436,-1059241,1000308014], imdbIds:['tt6468322','tt16288804','tt42178219'] },
  { key:'narcos', title:'Вселенная Нарко', ids:[], seriesIds:[-1002705,-1037787], imdbIds:['tt2707408','tt8714904'] },
  { key:'buffy', title:'Вселенная Баффи', ids:[], seriesIds:[-1000427], imdbIds:['tt0118276','tt0162065'] },
  { key:'sons-of-anarchy', title:'Вселенная Сынов анархии', ids:[], imdbIds:['tt1124373','tt5715524'] },
  { key:'jurassic', title:'Мир Юрского периода', ids:[329,330,331,135397,351286,507086,1234821], imdbIds:['tt10436228','tt29899148'] },
  { key:'sonic-paramount', title:'Киновселенная Соника', ids:[454626,675353,939243], imdbIds:['tt18291136'] },
  { key:'witcher-netflix', title:'Вселенная Ведьмака · Netflix', ids:[666243,1203329], imdbIds:['tt5180504','tt12785720'] },
  { key:'karate-kid', title:'Вселенная Парня-каратиста', ids:[1885,8856,10495,11231,38575,1011477], imdbIds:['tt7221388'] },
  { key:'avatar-airbender', title:'Вселенная Аватара · маги стихий', ids:[980431,10196], seriesIds:[1000000246,1000033880,-1083073,-1038753], imdbIds:['tt0417299','tt1695360','tt35854736','tt9018736','tt18259538','tt0938283'] },
  { key:'ben-10', title:'Вселенная Бен 10', ids:[15403,16000,25642,96826,724475], seriesIds:[-1000951,-1001301,-1001263,-1001264,-1022084], imdbIds:['tt0760437','tt1192169','tt1622696','tt2293002','tt6148376','tt1146431','tt1037011','tt1327701','tt2290147','tt13186528'] },
  { key:'x-files', title:'Вселенная Секретных материалов', ids:[846,8836], imdbIds:['tt0106179','tt0243069','tt0115270'] },
  { key:'prison-break', title:'Вселенная Побега', ids:[176241], imdbIds:['tt0455275','tt1131748'] },
  { key:'power', title:'Вселенная Власть в ночном городе', ids:[], imdbIds:['tt3281796','tt10732104','tt11761194','tt11761176'] },
  { key:'ncis', title:'Вселенная Морской полиции', ids:[], imdbIds:['tt0364845','tt1378167','tt3560084','tt14218674','tt18258908','tt30796986'] },
  { key:'csi', title:'Вселенная CSI', ids:[], imdbIds:['tt0247082','tt0313043','tt0395843','tt3560060','tt12887536'] },
  { key:'criminal-minds', title:'Вселенная Мыслить как преступник', ids:[], imdbIds:['tt0452046','tt1703874','tt4364202'] },
  { key:'walking-dead', title:'Вселенная Ходячих мертвецов', ids:[], imdbIds:['tt1520211','tt3743822','tt18546730','tt13062500','tt9859436','tt15669534'] },
  { key:'zootopia', title:'Вселенная Зверополиса', ids:[269149,1084242], imdbIds:['tt13622956'] },
  { key:'cars', title:'Вселенная Тачек', ids:[920,49013,260514,151960,218836], imdbIds:['tt1384816','tt11981568'] },
  { key:'monsters-inc', title:'Вселенная Корпорации монстров', ids:[585,62211], imdbIds:['tt8610082'] },
  { key:'tangled', title:'Вселенная Рапунцель', ids:[38757,82881,438747], imdbIds:['tt4902964','tt5533228'] },
  { key:'big-hero-six', title:'Вселенная Города героев', ids:[177572], imdbIds:['tt5515212','tt13622958'] },
  { key:'lilo-stitch', title:'Вселенная Лило и Стича · анимация', ids:[11544,15567,20760,21316], imdbIds:['tt0364774'] },
  { key:'ghostbusters', title:'Вселенная Охотников за привидениями', ids:[620,2978,425909,967847] },
  { key:'planet-apes', title:'Планета обезьян · современная серия', ids:[61791,119450,281338,653346] },
  { key:'predator', title:'Вселенная Хищника', ids:[106,169,34851,346910,766507,1376434,1242898] },
]
// Promote the existing broad connected-story groups into the same universe registry.
// The Wanda/Vision trilogy is a narrower arc inside MCU, not a separate universe.
const allUniverseDefinitions: readonly Universe[] = [
  ...explicitUniverses,
  ...connectedStories.filter(group => group.key !== 'wandavision-trilogy' && group.key !== 'walking-dead' && group.key !== 'naruto-series').map(group => ({
    key: group.key,
    title: group.title,
    ids: group.members.flatMap(member => typeof member.id === 'number' && member.id > 0 && member.id < 1000000000 ? [member.id] : []),
    seriesIds: group.members.flatMap(member => typeof member.id === 'number' && (member.id < 0 || member.id >= 1000000000) ? [member.id] : []),
    imdbIds: group.members.flatMap(member => member.imdb ? [member.imdb] : []),
  })),
]
// Merge multiple definitions of the same world instead of silently replacing one.
const universeMap=new Map<string,Universe>()
for(const group of allUniverseDefinitions){
  const prior=universeMap.get(group.key)
  if(!prior){universeMap.set(group.key,group);continue}
  universeMap.set(group.key,{key:group.key,title:prior.title,ids:[...new Set([...prior.ids,...group.ids])],seriesIds:[...new Set([...(prior.seriesIds??[]),...(group.seriesIds??[])])],imdbIds:[...new Set([...(prior.imdbIds??[]),...(group.imdbIds??[])])]})
}
export const cinemaUniverses: readonly Universe[]=[...universeMap.values()]
export function matchesCinemaUniverse(group:Universe,id:number,imdbId?:unknown,mediaType?:unknown,tmdbId?:unknown,tvmazeId?:unknown){
  if(typeof imdbId==='string'&&group.imdbIds?.includes(imdbId))return true
  if(group.seriesIds?.includes(id))return true
  if(mediaType==='tv'&&Number(tvmazeId)>0&&group.seriesIds?.includes(-1000000-Number(tvmazeId)))return true
  return mediaType!=='tv'&&(group.ids.includes(id)||Number(tmdbId)>0&&group.ids.includes(Number(tmdbId)))
}
const universeOrder=new Map(cinemaUniverses.map((group,index)=>[group,index]))
const imdbWorld=new Map<string,Universe>()
const movieWorld=new Map<number,Universe>()
const seriesWorld=new Map<number,Universe>()
for(const group of cinemaUniverses){
  for(const imdb of group.imdbIds??[])if(!imdbWorld.has(imdb))imdbWorld.set(imdb,group)
  for(const id of group.ids)if(!movieWorld.has(id))movieWorld.set(id,group)
  for(const id of group.seriesIds??[])if(!seriesWorld.has(id))seriesWorld.set(id,group)
}
export const cinemaUniverseFor = (id:number,imdbId?:unknown,mediaType?:unknown,tmdbId?:unknown,tvmazeId?:unknown) => {
  const exact=typeof imdbId==='string'?imdbWorld.get(imdbId):undefined
  if(exact)return exact
  const candidates=[seriesWorld.get(id),mediaType==='tv'&&Number(tvmazeId)>0?seriesWorld.get(-1000000-Number(tvmazeId)):undefined,
    mediaType!=='tv'?movieWorld.get(id):undefined,mediaType!=='tv'&&Number(tmdbId)>0?movieWorld.get(Number(tmdbId)):undefined].filter((group):group is Universe=>!!group)
  return candidates.reduce<Universe|undefined>((best,group)=>!best||universeOrder.get(group)!<universeOrder.get(best)!?group:best,undefined)
}




const worldRelations: Record<string,string> = {
  tt7631058:'Вторая эпоха · отдельная экранизация Prime Video',tt0077869:'Отдельная анимационная экранизация',
  tt0417299:'Оригинальный мультсериал',tt18259538:'Продолжение истории Аанга',tt1695360:'Продолжение · Корра',tt35854736:'Продолжение · новый Аватар',
  tt0938283:'Игровая экранизация · отдельная версия',tt9018736:'Игровой сериал Netflix · отдельная версия',
  tt0760437:'Оригинальный мультсериал',tt1192169:'Продолжение',tt1622696:'Продолжение',tt2293002:'Продолжение',
  tt6148376:'Перезапуск 2016',tt1146431:'Анимационный фильм',tt1037011:'Игровой фильм',tt1327701:'Игровой фильм',tt2290147:'Анимационный фильм',tt13186528:'Фильм перезапуска',
}
export function cinemaWorldRelation(imdb:unknown){return typeof imdb==='string'?worldRelations[imdb]:undefined}

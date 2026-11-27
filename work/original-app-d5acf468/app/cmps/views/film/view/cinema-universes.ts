// Cross-series worlds, separate from sequential film collections.
// Movies use internal catalog IDs; imported series also match exact IMDb and known TVmaze-derived catalog IDs.
// Marvel Studios MCU projects, not every Marvel Comics adaptation. Alternate timelines are part of the broader MCU shelf.
export const mcuSeriesImdbIds = [
  'tt9140560', 'tt9208876', 'tt9140554', 'tt10168312', 'tt10160804', 'tt10234724',
  'tt10857164', 'tt10857160', 'tt13623146', 'tt13157618', 'tt13966962', 'tt15571732',
  'tt18923754', 'tt13623148', 'tt13968252', 'tt16027014', 'tt21066182', 'tt23112594', 'tt16027074',
  // Defenders Saga, included in Marvel's official MCU timeline.
  'tt3322312', 'tt2357547', 'tt3322314', 'tt3322310', 'tt4230076', 'tt5675620',
] as const
export const wandaVisionCatalogIds = [-1041748, -1058948, -1064950] as const
interface Universe { key: string; title: string; ids: readonly number[]; seriesIds?: readonly number[]; imdbIds?: readonly string[] }

export const cinemaUniverses: readonly Universe[] = [
  { key: 'mcu', title: 'Кинематографическая вселенная Marvel', ids: [1726,1724,10138,10195,1771,24428,68721,76338,100402,118340,99861,102899,271110,284052,283995,315635,284053,284054,299536,363088,299537,299534,429617,497698,566525,524434,634649,453395,616037,505642,640146,447365,609681,533535,822119,986056,617126,969681], seriesIds: wandaVisionCatalogIds, imdbIds: mcuSeriesImdbIds },
  { key: 'wizarding-world', title: 'Волшебный мир Гарри Поттера', ids: [671,672,673,674,675,767,12444,12445,259316,338952,338953] },
  { key: 'eastrail', title: 'Вселенная Неуязвимого', ids: [9741,381288,450465] },
  { key: 'conjuring-universe', title: 'Вселенная Заклятия', ids: [138843,259693,423108,1038392,250546,396422,521029,439079,968051] },
  { key: 'toy-story-world', title: 'Вселенная Истории игрушек', ids: [862,863,10193,301528,1084244,718789,256835,213121] },
]
export const cinemaUniverseFor = (id: number, imdbId?: unknown, mediaType?: unknown) => cinemaUniverses.find(group =>
  (mediaType !== 'tv' && group.ids.includes(id)) || group.seriesIds?.includes(id) || (typeof imdbId === 'string' && group.imdbIds?.includes(imdbId)))


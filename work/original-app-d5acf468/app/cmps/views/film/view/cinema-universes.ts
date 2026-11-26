// Cross-series worlds, separate from sequential film collections.
// IDs are internal catalog IDs (positive TMDB movie IDs here).
export const cinemaUniverses = [
  { key: 'mcu', title: 'Кинематографическая вселенная Marvel', ids: [1726,1724,10138,10195,1771,24428,68721,76338,100402,118340,99861,102899,271110,284052,283995,315635,284053,284054,299536,363088,299537,299534,429617,497698,566525,524434,634649,453395,616037,505642,640146,447365,609681,533535,822119,986056,617126,969681] },
  { key: 'wizarding-world', title: 'Волшебный мир Гарри Поттера', ids: [671,672,673,674,675,767,12444,12445,259316,338952,338953] },
  { key: 'eastrail', title: 'Вселенная Неуязвимого', ids: [9741,381288,450465] },
  { key: 'conjuring-universe', title: 'Вселенная Заклятия', ids: [138843,259693,423108,1038392,250546,396422,521029,439079,968051] },
  { key: 'toy-story-world', title: 'Вселенная Истории игрушек', ids: [862,863,10193,301528,1084244,718789,256835,213121] },
] as const
export const cinemaUniverseFor = (id: number) => cinemaUniverses.find(group => (group.ids as readonly number[]).includes(id))

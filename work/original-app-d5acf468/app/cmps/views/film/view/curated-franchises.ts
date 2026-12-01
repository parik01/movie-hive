import type { CatalogFilm } from './local-catalog'
// Exact catalog identities. The anime IDs use the existing Shikimori namespace.
// Release order, not story chronology. See Toei, Pokémon, TMS and franchise filmographies.
export const curatedFranchises: readonly {key:string;title:string;ids:readonly number[];seriesIds:readonly number[]}[] = [
  // Verified exact film continuities; cross-media specials remain separate.
  {"key":"inside-out","title":"Головоломка","ids":[150540,1022789],"seriesIds":[]},
  {"key":"incredibles","title":"Суперсемейка","ids":[9806,260513],"seriesIds":[]},
  {"key":"frozen","title":"Холодное сердце","ids":[109445,330457],"seriesIds":[]},
  {"key":"moana","title":"Моана · анимация","ids":[277834,1241982],"seriesIds":[]},
  {"key":"wreck-it-ralph","title":"Ральф","ids":[82690,404368],"seriesIds":[]},
  {"key":"hotel-transylvania","title":"Монстры на каникулах","ids":[76492,159824,400155,585083],"seriesIds":[]},
  {"key":"sing","title":"Зверопой","ids":[335797,438695],"seriesIds":[]},
  {"key":"secret-life-of-pets","title":"Тайная жизнь домашних животных","ids":[328111,412117],"seriesIds":[]},
  {"key":"croods","title":"Семейка Крудс","ids":[49519,529203],"seriesIds":[]},
  {"key":"trolls","title":"Тролли","ids":[136799,446893,901362],"seriesIds":[]},
  {"key":"boss-baby","title":"Босс-молокосос","ids":[295693,459151],"seriesIds":[]},
  {"key":"spongebob-films","title":"Губка Боб · полнометражные мультфильмы","ids":[11836,228165,400160,991494],"seriesIds":[]},
  {"key":"bad-guys","title":"Плохие парни","ids":[629542,1175942],"seriesIds":[]},
  {"key":"venom","title":"Веном","ids":[335983,580489,912649],"seriesIds":[]},
  {"key":"deadpool","title":"Дэдпул","ids":[293660,383498,533535],"seriesIds":[]},
  {"key":"now-you-see-me","title":"Иллюзия обмана","ids":[75656,291805,425274],"seriesIds":[]},
  {"key":"zombieland","title":"Zомбилэнд","ids":[19908,338967],"seriesIds":[]},
  {"key":"john-wick-films","title":"Джон Уик","ids":[245891,324552,458156,603692],"seriesIds":[]},
  {"key":"sonic-films","title":"Соник в кино","ids":[454626,675353,939243],"seriesIds":[]},
  {"key":"dune-films","title":"Дюна · Дени Вильнёв","ids":[438631,693134],"seriesIds":[]},
  {"key":"spider-verse-films","title":"Человек-паук · Через вселенные","ids":[324857,569094],"seriesIds":[]},
  {"key":"monsters-inc-films","title":"Корпорация монстров","ids":[585,62211],"seriesIds":[]},
  {"key":"jurassic-films","title":"Парк Юрского периода","ids":[329,330,331,135397,351286,507086,1234821],"seriesIds":[]},
  { key: "space-jam", title: "Космический джем", ids: [2300, 379686], seriesIds: [] },
  {
    "key": "hunger-games",
    "title": "Голодные игры",
    "ids": [
      70160,
      101299,
      131631,
      131634,
      695721,
      1300968
    ],
    "seriesIds": []
  },
  {
    "key": "apes-original",
    "title": "Планета обезьян · оригинальная серия",
    "ids": [
      871,
      1685,
      1687,
      1688,
      1705
    ],
    "seriesIds": []
  },
  {
    "key": "apes-reboot",
    "title": "Планета обезьян · современная серия",
    "ids": [
      61791,
      119450,
      281338,
      653346
    ],
    "seriesIds": []
  },
  {
    "key": "alien-films",
    "title": "Чужой · кинофильмы",
    "ids": [
      348,
      679,
      8077,
      8078,
      70981,
      126889,
      945961
    ],
    "seriesIds": []
  },
  {
    "key": "fast-furious",
    "title": "Форсаж",
    "ids": [
      9799,
      584,
      9615,
      13804,
      51497,
      82992,
      168259,
      337339,
      385128,
      385687
    ],
    "seriesIds": []
  },
  {
    "key": "pirates",
    "title": "Пираты Карибского моря",
    "ids": [
      22,
      58,
      285,
      1865,
      166426
    ],
    "seriesIds": []
  },
  {
    "key": "terminator",
    "title": "Терминатор",
    "ids": [
      218,
      280,
      296,
      534,
      87101,
      290859
    ],
    "seriesIds": []
  },
  {
    "key": "shrek",
    "title": "Шрек",
    "ids": [
      808,
      809,
      810,
      10192
    ],
    "seriesIds": []
  },
  {
    "key": "puss-in-boots",
    "title": "Кот в сапогах",
    "ids": [
      417859,
      315162
    ],
    "seriesIds": []
  },
  {
    "key": "ice-age",
    "title": "Ледниковый период",
    "ids": [
      425,
      950,
      8355,
      57800,
      278154
    ],
    "seriesIds": []
  },
  {
    "key": "madagascar",
    "title": "Мадагаскар",
    "ids": [
      953,
      10527,
      80321
    ],
    "seriesIds": []
  },
  {
    "key": "kung-fu-panda",
    "title": "Кунг-фу Панда",
    "ids": [
      9502,
      49444,
      140300,
      1011985
    ],
    "seriesIds": []
  },
  {
    "key": "dragon-training",
    "title": "Как приручить дракона · анимация",
    "ids": [
      10191,
      82702,
      166428
    ],
    "seriesIds": []
  },
  {
    "key": "despicable-me",
    "title": "Гадкий я",
    "ids": [
      20352,
      93456,
      324852,
      519182
    ],
    "seriesIds": []
  },
  {
    "key": "minions",
    "title": "Миньоны",
    "ids": [
      211672,
      438148
    ],
    "seriesIds": []
  },
  {
    "key": "cars-films",
    "title": "Тачки",
    "ids": [
      920,
      49013,
      260514
    ],
    "seriesIds": []
  },
  {
    "key": "lotr",
    "title": "Властелин колец",
    "ids": [
      120,
      121,
      122
    ],
    "seriesIds": []
  },
  {
    "key": "hobbit",
    "title": "Хоббит",
    "ids": [
      49051,
      57158,
      122917
    ],
    "seriesIds": []
  },
  {
    "key": "twilight",
    "title": "Сумерки",
    "ids": [
      8966,
      18239,
      24021,
      50619,
      50620
    ],
    "seriesIds": []
  },
  {
    "key": "bleach-movies",
    "title": "Блич · фильмы",
    "ids": [
      -2001686,
      -2002889,
      -2004835,
      -2008247
    ],
    "seriesIds": [
      -2000269,
      -2041467,
      -2053998,
      -2056784
    ]
  },
  {
    "key": "one-piece-movies",
    "title": "Ван-Пис · фильмы",
    "ids": [
      -2000459,
      -2000460,
      -2000461,
      -2000462,
      -2000463,
      -2000464,
      -2000465,
      -2002107,
      -2002385,
      -2004155,
      -2009999,
      -2012859,
      -2031490,
      -2038234,
      -2050410
    ],
    "seriesIds": [
      -1001505
    ]
  },
  {
    "key": "my-hero-movies",
    "title": "Моя геройская академия · фильмы",
    "ids": [
      -2036896,
      -2039565,
      -2044200,
      -2057503
    ],
    "seriesIds": [
      -2031964,
      -2033486,
      -2036456,
      -2038408,
      -2049918,
      -2054789,
      -2060098
    ]
  },
  {
    "key": "fullmetal-movies",
    "title": "Стальной алхимик · фильмы",
    "ids": [
      -2000430,
      -2009135
    ],
    "seriesIds": [
      -2000121,
      -2005114
    ]
  },
  {
    "key": "hunter-movies",
    "title": "Охотник × Охотник · фильмы",
    "ids": [
      -2013271,
      -2019951
    ],
    "seriesIds": [
      -2000136,
      -1001536
    ]
  },
  {
    "key": "evangelion-rebuild",
    "title": "Евангелион · Rebuild",
    "ids": [
      -2002759,
      -2003784,
      75629,
      -2003786
    ],
    "seriesIds": []
  },
  {
    "key": "evangelion-original",
    "title": "Евангелион · оригинальные фильмы",
    "ids": [
      -2000031,
      -2000032
    ],
    "seriesIds": [
      -2000030,
      -1001925
    ]
  },
  {
    "key": "dragon-ball-movies",
    "title": "Драконий жемчуг · фильмы",
    "ids": [
      -2000890,
      -2000891,
      -2000892,
      -2000894,
      -2000895,
      -2000896,
      -2000897,
      -2000898,
      -2000899,
      -2000900,
      -2000901,
      -2000902,
      -2000903,
      -2000904,
      -2000905,
      -2000906,
      -2000893,
      -2014837,
      -2025389,
      -2036946,
      -2048928
    ],
    "seriesIds": [
      -2000223,
      -2000813
    ]
  },
  {
    "key": "pokemon-movies",
    "title": "Покемон · фильмы",
    "ids": [
      10228,
      12599,
      -2001118,
      -2001119,
      33875,
      -2001121,
      -2001122,
      -2001526,
      16808,
      -2002847,
      -2004026,
      -2006178,
      -2007695,
      -2010740,
      -2013125,
      -2017115,
      -2021329,
      -2025919,
      -2031706,
      -2034540,
      -2036927,
      -2038406,
      -2040881
    ],
    "seriesIds": [
      -1000590,
      -2031592
    ]
  },
  {
    "key": "conan-movies",
    "title": "Детектив Конан · фильмы",
    "ids": [
      -2000779,
      -2000780,
      -2000781,
      -2001363,
      -2001364,
      -2001365,
      -2001366,
      -2001367,
      -2001505,
      -2001506,
      -2002171,
      -2004447,
      -2005460,
      -2006467,
      -2009963,
      -2012783,
      -2015949,
      -2021419,
      -2028479,
      -2032005,
      -2034175,
      -2035798,
      -2038770,
      -2039764,
      -2049320,
      -2053241,
      -2056785,
      -2060445,
      -2062387
    ],
    "seriesIds": [
      -1005429
    ]
  }
]
export const curatedFranchiseMovies: CatalogFilm[] = [
  // Fallback identities only; catalog imports retain their existing richer metadata.
  {"id":150540,"tmdb_id":150540,"tmdb_type":"movie","kind":"cartoon","title":"Головоломка","original_title":"Inside Out","release_year":2015,"imdb_id":"tt2096673","genres":"Animation, Family, Adventure","cast":"","search_aliases":"Головоломка|Inside Out"},
  {"id":1022789,"tmdb_id":1022789,"tmdb_type":"movie","kind":"cartoon","title":"Головоломка 2","original_title":"Inside Out 2","release_year":2024,"imdb_id":"tt22022452","genres":"Animation, Family, Adventure","cast":"","search_aliases":"Головоломка 2|Inside Out 2"},
  {"id":9806,"tmdb_id":9806,"tmdb_type":"movie","kind":"cartoon","title":"Суперсемейка","original_title":"The Incredibles","release_year":2004,"imdb_id":"tt0317705","genres":"Animation, Family, Adventure","cast":"","search_aliases":"Суперсемейка|The Incredibles"},
  {"id":260513,"tmdb_id":260513,"tmdb_type":"movie","kind":"cartoon","title":"Суперсемейка 2","original_title":"Incredibles 2","release_year":2018,"imdb_id":"tt3606756","genres":"Animation, Family, Adventure","cast":"","search_aliases":"Суперсемейка 2|Incredibles 2"},
  {"id":109445,"tmdb_id":109445,"tmdb_type":"movie","kind":"cartoon","title":"Холодное сердце","original_title":"Frozen","release_year":2013,"imdb_id":"tt2294629","genres":"Animation, Family, Adventure","cast":"","search_aliases":"Холодное сердце|Frozen"},
  {"id":330457,"tmdb_id":330457,"tmdb_type":"movie","kind":"cartoon","title":"Холодное сердце 2","original_title":"Frozen II","release_year":2019,"imdb_id":"tt4520988","genres":"Animation, Family, Adventure","cast":"","search_aliases":"Холодное сердце 2|Frozen II"},
  {"id":277834,"tmdb_id":277834,"tmdb_type":"movie","kind":"cartoon","title":"Моана","original_title":"Moana","release_year":2016,"imdb_id":"tt3521164","genres":"Animation, Family, Adventure","cast":"","search_aliases":"Моана|Moana"},
  {"id":1241982,"tmdb_id":1241982,"tmdb_type":"movie","kind":"cartoon","title":"Моана 2","original_title":"Moana 2","release_year":2024,"imdb_id":"tt13622970","genres":"Animation, Family, Adventure","cast":"","search_aliases":"Моана 2|Moana 2"},
  {"id":82690,"tmdb_id":82690,"tmdb_type":"movie","kind":"cartoon","title":"Ральф","original_title":"Wreck-It Ralph","release_year":2012,"imdb_id":"tt1772341","genres":"Animation, Family, Adventure","cast":"","search_aliases":"Ральф|Wreck-It Ralph"},
  {"id":404368,"tmdb_id":404368,"tmdb_type":"movie","kind":"cartoon","title":"Ральф против интернета","original_title":"Ralph Breaks the Internet","release_year":2018,"imdb_id":"tt5848272","genres":"Animation, Family, Adventure","cast":"","search_aliases":"Ральф против интернета|Ralph Breaks the Internet"},
  {"id":76492,"tmdb_id":76492,"tmdb_type":"movie","kind":"cartoon","title":"Монстры на каникулах","original_title":"Hotel Transylvania","release_year":2012,"imdb_id":"tt0837562","genres":"Animation, Family, Adventure","cast":"","search_aliases":"Монстры на каникулах|Hotel Transylvania"},
  {"id":159824,"tmdb_id":159824,"tmdb_type":"movie","kind":"cartoon","title":"Монстры на каникулах 2","original_title":"Hotel Transylvania 2","release_year":2015,"imdb_id":"tt2510894","genres":"Animation, Family, Adventure","cast":"","search_aliases":"Монстры на каникулах 2|Hotel Transylvania 2"},
  {"id":400155,"tmdb_id":400155,"tmdb_type":"movie","kind":"cartoon","title":"Монстры на каникулах 3: Море зовёт","original_title":"Hotel Transylvania 3: Summer Vacation","release_year":2018,"imdb_id":"tt5220122","genres":"Animation, Family, Adventure","cast":"","search_aliases":"Монстры на каникулах 3: Море зовёт|Hotel Transylvania 3: Summer Vacation"},
  {"id":585083,"tmdb_id":585083,"tmdb_type":"movie","kind":"cartoon","title":"Монстры на каникулах: Трансформания","original_title":"Hotel Transylvania: Transformania","release_year":2022,"imdb_id":"tt9848626","genres":"Animation, Family, Adventure","cast":"","search_aliases":"Монстры на каникулах: Трансформания|Hotel Transylvania: Transformania"},
  {"id":335797,"tmdb_id":335797,"tmdb_type":"movie","kind":"cartoon","title":"Зверопой","original_title":"Sing","release_year":2016,"imdb_id":"tt3470600","genres":"Animation, Family, Adventure","cast":"","search_aliases":"Зверопой|Sing"},
  {"id":438695,"tmdb_id":438695,"tmdb_type":"movie","kind":"cartoon","title":"Зверопой 2","original_title":"Sing 2","release_year":2021,"imdb_id":"tt6467266","genres":"Animation, Family, Adventure","cast":"","search_aliases":"Зверопой 2|Sing 2"},
  {"id":328111,"tmdb_id":328111,"tmdb_type":"movie","kind":"cartoon","title":"Тайная жизнь домашних животных","original_title":"The Secret Life of Pets","release_year":2016,"imdb_id":"tt2709768","genres":"Animation, Family, Adventure","cast":"","search_aliases":"Тайная жизнь домашних животных|The Secret Life of Pets"},
  {"id":412117,"tmdb_id":412117,"tmdb_type":"movie","kind":"cartoon","title":"Тайная жизнь домашних животных 2","original_title":"The Secret Life of Pets 2","release_year":2019,"imdb_id":"tt5113040","genres":"Animation, Family, Adventure","cast":"","search_aliases":"Тайная жизнь домашних животных 2|The Secret Life of Pets 2"},
  {"id":49519,"tmdb_id":49519,"tmdb_type":"movie","kind":"cartoon","title":"Семейка Крудс","original_title":"The Croods","release_year":2013,"imdb_id":"tt0481499","genres":"Animation, Family, Adventure","cast":"","search_aliases":"Семейка Крудс|The Croods"},
  {"id":529203,"tmdb_id":529203,"tmdb_type":"movie","kind":"cartoon","title":"Семейка Крудс: Новоселье","original_title":"The Croods: A New Age","release_year":2020,"imdb_id":"tt2850386","genres":"Animation, Family, Adventure","cast":"","search_aliases":"Семейка Крудс: Новоселье|The Croods: A New Age"},
  {"id":136799,"tmdb_id":136799,"tmdb_type":"movie","kind":"cartoon","title":"Тролли","original_title":"Trolls","release_year":2016,"imdb_id":"tt1679335","genres":"Animation, Family, Adventure","cast":"","search_aliases":"Тролли|Trolls"},
  {"id":446893,"tmdb_id":446893,"tmdb_type":"movie","kind":"cartoon","title":"Тролли. Мировой тур","original_title":"Trolls World Tour","release_year":2020,"imdb_id":"tt6587640","genres":"Animation, Family, Adventure","cast":"","search_aliases":"Тролли. Мировой тур|Trolls World Tour"},
  {"id":901362,"tmdb_id":901362,"tmdb_type":"movie","kind":"cartoon","title":"Тролли 3","original_title":"Trolls Band Together","release_year":2023,"imdb_id":"tt14362112","genres":"Animation, Family, Adventure","cast":"","search_aliases":"Тролли 3|Trolls Band Together"},
  {"id":295693,"tmdb_id":295693,"tmdb_type":"movie","kind":"cartoon","title":"Босс-молокосос","original_title":"The Boss Baby","release_year":2017,"imdb_id":"tt3874544","genres":"Animation, Family, Adventure","cast":"","search_aliases":"Босс-молокосос|The Boss Baby"},
  {"id":459151,"tmdb_id":459151,"tmdb_type":"movie","kind":"cartoon","title":"Босс-молокосос 2","original_title":"The Boss Baby: Family Business","release_year":2021,"imdb_id":"tt6932874","genres":"Animation, Family, Adventure","cast":"","search_aliases":"Босс-молокосос 2|The Boss Baby: Family Business"},
  {"id":11836,"tmdb_id":11836,"tmdb_type":"movie","kind":"cartoon","title":"Губка Боб Квадратные Штаны","original_title":"The SpongeBob SquarePants Movie","release_year":2004,"imdb_id":"tt0345950","genres":"Animation, Family, Adventure","cast":"","search_aliases":"Губка Боб Квадратные Штаны|The SpongeBob SquarePants Movie"},
  {"id":228165,"tmdb_id":228165,"tmdb_type":"movie","kind":"cartoon","title":"Губка Боб в 3D","original_title":"The SpongeBob Movie: Sponge Out of Water","release_year":2015,"imdb_id":"tt2279373","genres":"Animation, Family, Adventure","cast":"","search_aliases":"Губка Боб в 3D|The SpongeBob Movie: Sponge Out of Water"},
  {"id":400160,"tmdb_id":400160,"tmdb_type":"movie","kind":"cartoon","title":"Губка Боб в бегах","original_title":"The SpongeBob Movie: Sponge on the Run","release_year":2020,"imdb_id":"tt4823776","genres":"Animation, Family, Adventure","cast":"","search_aliases":"Губка Боб в бегах|The SpongeBob Movie: Sponge on the Run"},
  {"id":991494,"tmdb_id":991494,"tmdb_type":"movie","kind":"cartoon","title":"Губка Боб: В поисках квадратных штанов","original_title":"The SpongeBob Movie: Search for SquarePants","release_year":2025,"genres":"Animation, Family, Adventure","cast":"","search_aliases":"Губка Боб: В поисках квадратных штанов|The SpongeBob Movie: Search for SquarePants"},
  {"id":629542,"tmdb_id":629542,"tmdb_type":"movie","kind":"cartoon","title":"Плохие парни","original_title":"The Bad Guys","release_year":2022,"imdb_id":"tt8115900","genres":"Animation, Family, Adventure","cast":"","search_aliases":"Плохие парни|The Bad Guys"},
  {"id":1175942,"tmdb_id":1175942,"tmdb_type":"movie","kind":"cartoon","title":"Плохие парни 2","original_title":"The Bad Guys 2","release_year":2025,"genres":"Animation, Family, Adventure","cast":"","search_aliases":"Плохие парни 2|The Bad Guys 2"},
  {"id":335983,"tmdb_id":335983,"tmdb_type":"movie","kind":"movie","title":"Веном","original_title":"Venom","release_year":2018,"imdb_id":"tt1270797","genres":"Action, Science Fiction","cast":"","search_aliases":"Веном|Venom"},
  {"id":580489,"tmdb_id":580489,"tmdb_type":"movie","kind":"movie","title":"Веном 2","original_title":"Venom: Let There Be Carnage","release_year":2021,"imdb_id":"tt7097896","genres":"Action, Science Fiction","cast":"","search_aliases":"Веном 2|Venom: Let There Be Carnage"},
  {"id":912649,"tmdb_id":912649,"tmdb_type":"movie","kind":"movie","title":"Веном: Последний танец","original_title":"Venom: The Last Dance","release_year":2024,"imdb_id":"tt16366836","genres":"Action, Science Fiction","cast":"","search_aliases":"Веном: Последний танец|Venom: The Last Dance"},
  {"id":293660,"tmdb_id":293660,"tmdb_type":"movie","kind":"movie","title":"Дэдпул","original_title":"Deadpool","release_year":2016,"imdb_id":"tt1431045","genres":"Action, Comedy","cast":"","search_aliases":"Дэдпул|Deadpool"},
  {"id":383498,"tmdb_id":383498,"tmdb_type":"movie","kind":"movie","title":"Дэдпул 2","original_title":"Deadpool 2","release_year":2018,"imdb_id":"tt5463162","genres":"Action, Comedy","cast":"","search_aliases":"Дэдпул 2|Deadpool 2"},
  {"id":533535,"tmdb_id":533535,"tmdb_type":"movie","kind":"movie","title":"Дэдпул и Росомаха","original_title":"Deadpool & Wolverine","release_year":2024,"imdb_id":"tt6263850","genres":"Action, Comedy","cast":"","search_aliases":"Дэдпул и Росомаха|Deadpool & Wolverine"},
  {"id":75656,"tmdb_id":75656,"tmdb_type":"movie","kind":"movie","title":"Иллюзия обмана","original_title":"Now You See Me","release_year":2013,"imdb_id":"tt1670345","genres":"Crime, Thriller","cast":"","search_aliases":"Иллюзия обмана|Now You See Me"},
  {"id":291805,"tmdb_id":291805,"tmdb_type":"movie","kind":"movie","title":"Иллюзия обмана 2","original_title":"Now You See Me 2","release_year":2016,"imdb_id":"tt3110958","genres":"Crime, Thriller","cast":"","search_aliases":"Иллюзия обмана 2|Now You See Me 2"},
  {"id":425274,"tmdb_id":425274,"tmdb_type":"movie","kind":"movie","title":"Иллюзия обмана 3","original_title":"Now You See Me: Now You Don't","release_year":2025,"genres":"Crime, Thriller","cast":"","search_aliases":"Иллюзия обмана 3|Now You See Me: Now You Don't"},
  {"id":19908,"tmdb_id":19908,"tmdb_type":"movie","kind":"movie","title":"Добро пожаловать в Zомбилэнд","original_title":"Zombieland","release_year":2009,"imdb_id":"tt1156398","genres":"Comedy, Horror","cast":"","search_aliases":"Добро пожаловать в Zомбилэнд|Zombieland"},
  {"id":338967,"tmdb_id":338967,"tmdb_type":"movie","kind":"movie","title":"Zомбилэнд: Контрольный выстрел","original_title":"Zombieland: Double Tap","release_year":2019,"imdb_id":"tt1560220","genres":"Comedy, Horror","cast":"","search_aliases":"Zомбилэнд: Контрольный выстрел|Zombieland: Double Tap"},
  {"id":245891,"tmdb_id":245891,"tmdb_type":"movie","kind":"movie","title":"Джон Уик","original_title":"John Wick","release_year":2014,"imdb_id":"tt2911666","genres":"Action, Thriller","cast":"","search_aliases":"Джон Уик|John Wick"},
  {"id":324552,"tmdb_id":324552,"tmdb_type":"movie","kind":"movie","title":"Джон Уик 2","original_title":"John Wick: Chapter 2","release_year":2017,"imdb_id":"tt4425200","genres":"Action, Thriller","cast":"","search_aliases":"Джон Уик 2|John Wick: Chapter 2"},
  {"id":458156,"tmdb_id":458156,"tmdb_type":"movie","kind":"movie","title":"Джон Уик 3","original_title":"John Wick: Chapter 3 – Parabellum","release_year":2019,"imdb_id":"tt6146586","genres":"Action, Thriller","cast":"","search_aliases":"Джон Уик 3|John Wick: Chapter 3 – Parabellum"},
  {"id":603692,"tmdb_id":603692,"tmdb_type":"movie","kind":"movie","title":"Джон Уик 4","original_title":"John Wick: Chapter 4","release_year":2023,"imdb_id":"tt10366206","genres":"Action, Thriller","cast":"","search_aliases":"Джон Уик 4|John Wick: Chapter 4"},
  {"id":454626,"tmdb_id":454626,"tmdb_type":"movie","kind":"movie","title":"Соник в кино","original_title":"Sonic the Hedgehog","release_year":2020,"imdb_id":"tt3794354","genres":"Action, Adventure, Comedy, Family","cast":"","search_aliases":"Соник в кино|Sonic the Hedgehog"},
  {"id":675353,"tmdb_id":675353,"tmdb_type":"movie","kind":"movie","title":"Соник 2 в кино","original_title":"Sonic the Hedgehog 2","release_year":2022,"imdb_id":"tt12412888","genres":"Action, Adventure, Comedy, Family","cast":"","search_aliases":"Соник 2 в кино|Sonic the Hedgehog 2"},
  {"id":939243,"tmdb_id":939243,"tmdb_type":"movie","kind":"movie","title":"Соник 3 в кино","original_title":"Sonic the Hedgehog 3","release_year":2024,"imdb_id":"tt18259086","genres":"Action, Adventure, Comedy, Family","cast":"","search_aliases":"Соник 3 в кино|Sonic the Hedgehog 3"},
  {"id":438631,"tmdb_id":438631,"tmdb_type":"movie","kind":"movie","title":"Дюна","original_title":"Dune","release_year":2021,"imdb_id":"tt1160419","genres":"Science Fiction, Adventure","cast":"","search_aliases":"Дюна|Dune"},
  {"id":693134,"tmdb_id":693134,"tmdb_type":"movie","kind":"movie","title":"Дюна: Часть вторая","original_title":"Dune: Part Two","release_year":2024,"imdb_id":"tt15239678","genres":"Science Fiction, Adventure","cast":"","search_aliases":"Дюна: Часть вторая|Dune: Part Two"},
  {"id":324857,"tmdb_id":324857,"tmdb_type":"movie","kind":"cartoon","title":"Человек-паук: Через вселенные","original_title":"Spider-Man: Into the Spider-Verse","release_year":2018,"imdb_id":"tt4633694","genres":"Animation, Action, Adventure","cast":"","search_aliases":"Человек-паук: Через вселенные|Spider-Man: Into the Spider-Verse"},
  {"id":569094,"tmdb_id":569094,"tmdb_type":"movie","kind":"cartoon","title":"Человек-паук: Паутина вселенных","original_title":"Spider-Man: Across the Spider-Verse","release_year":2023,"imdb_id":"tt9362722","genres":"Animation, Action, Adventure","cast":"","search_aliases":"Человек-паук: Паутина вселенных|Spider-Man: Across the Spider-Verse"},
  {"id":585,"tmdb_id":585,"tmdb_type":"movie","kind":"cartoon","title":"Корпорация монстров","original_title":"Monsters, Inc.","release_year":2001,"imdb_id":"tt0198781","genres":"Animation, Family, Adventure","cast":"","search_aliases":"Корпорация монстров|Monsters, Inc."},
  {"id":62211,"tmdb_id":62211,"tmdb_type":"movie","kind":"cartoon","title":"Университет монстров","original_title":"Monsters University","release_year":2013,"imdb_id":"tt1453405","genres":"Animation, Family, Adventure","cast":"","search_aliases":"Университет монстров|Monsters University"},
  {"id":329,"tmdb_id":329,"tmdb_type":"movie","kind":"movie","title":"Парк Юрского периода","original_title":"Jurassic Park","release_year":1993,"imdb_id":"tt0107290","genres":"Adventure, Science Fiction, Action","cast":"","search_aliases":"Парк Юрского периода|Jurassic Park"},
  {"id":330,"tmdb_id":330,"tmdb_type":"movie","kind":"movie","title":"Парк Юрского периода 2: Затерянный мир","original_title":"The Lost World: Jurassic Park","release_year":1997,"imdb_id":"tt0119567","genres":"Adventure, Science Fiction, Action","cast":"","search_aliases":"Парк Юрского периода 2: Затерянный мир|The Lost World: Jurassic Park"},
  {"id":331,"tmdb_id":331,"tmdb_type":"movie","kind":"movie","title":"Парк Юрского периода 3","original_title":"Jurassic Park III","release_year":2001,"imdb_id":"tt0163025","genres":"Adventure, Science Fiction, Action","cast":"","search_aliases":"Парк Юрского периода 3|Jurassic Park III"},
  {"id":135397,"tmdb_id":135397,"tmdb_type":"movie","kind":"movie","title":"Мир Юрского периода","original_title":"Jurassic World","release_year":2015,"imdb_id":"tt0369610","genres":"Adventure, Science Fiction, Action","cast":"","search_aliases":"Мир Юрского периода|Jurassic World"},
  {"id":351286,"tmdb_id":351286,"tmdb_type":"movie","kind":"movie","title":"Мир Юрского периода 2","original_title":"Jurassic World: Fallen Kingdom","release_year":2018,"imdb_id":"tt4881806","genres":"Adventure, Science Fiction, Action","cast":"","search_aliases":"Мир Юрского периода 2|Jurassic World: Fallen Kingdom"},
  {"id":507086,"tmdb_id":507086,"tmdb_type":"movie","kind":"movie","title":"Мир Юрского периода: Господство","original_title":"Jurassic World Dominion","release_year":2022,"imdb_id":"tt8041270","genres":"Adventure, Science Fiction, Action","cast":"","search_aliases":"Мир Юрского периода: Господство|Jurassic World Dominion"},
  {"id":1234821,"tmdb_id":1234821,"tmdb_type":"movie","kind":"movie","title":"Мир Юрского периода: Возрождение","original_title":"Jurassic World Rebirth","release_year":2025,"genres":"Adventure, Science Fiction, Action","cast":"","search_aliases":"Мир Юрского периода: Возрождение|Jurassic World Rebirth"},
  {"id":774825,"tmdb_id":774825,"tmdb_type":"movie","kind":"cartoon","title":"Ледниковый период: Приключения Бака","original_title":"The Ice Age Adventures of Buck Wild","release_year":2022,"genres":"Animation, Adventure, Family","cast":""},
  {"id":638507,"tmdb_id":638507,"tmdb_type":"movie","kind":"cartoon","title":"Как приручить дракона: Возвращение домой","original_title":"How to Train Your Dragon: Homecoming","release_year":2019,"genres":"Animation, Adventure, Family","cast":""},
  {
    "id": 951491,
    "tmdb_id": 951491,
    "tmdb_type": "movie",
    "kind": "movie",
    "title": "Пила 10",
    "original_title": "Saw X",
    "release_year": 2023,
    "imdb_id": "tt21807222",
    "genres": "Horror, Thriller",
    "cast": "",
    "search_aliases": "Пила X|Пила 10|Saw 10",
    "source_wikipedia": "https://en.wikipedia.org/wiki/Saw_X"
  },
  {
    "id": 695721,
    "tmdb_id": 695721,
    "tmdb_type": "movie",
    "kind": "movie",
    "title": "Голодные игры: Баллада о змеях и певчих птицах",
    "original_title": "The Hunger Games: The Ballad of Songbirds & Snakes",
    "release_year": 2023,
    "imdb_id": "tt10545296",
    "genres": "Science Fiction, Adventure, Action",
    "cast": "",
    "search_aliases": "Голодные игры 5|Баллада о змеях и певчих птицах",
    "source_wikipedia": "https://en.wikipedia.org/wiki/The_Hunger_Games:_The_Ballad_of_Songbirds_%26_Snakes"
  },
  {
    "id": 1687,
    "tmdb_id": 1687,
    "tmdb_type": "movie",
    "kind": "movie",
    "title": "Бегство с планеты обезьян",
    "original_title": "Escape from the Planet of the Apes",
    "release_year": 1971,
    "imdb_id": "tt0067065",
    "genres": "Science Fiction, Action",
    "cast": "",
    "search_aliases": "Планета обезьян 3",
    "source_wikipedia": "https://en.wikipedia.org/wiki/Escape_from_the_Planet_of_the_Apes"
  },
  {
    "id": -2001686,
    "tmdb_type": "movie",
    "kind": "anime",
    "title": "Блич: Воспоминания ни о ком",
    "original_title": "Bleach: Memories of Nobody",
    "release_year": 2006,
    "genres": "Animation, Action, Adventure",
    "cast": "",
    "search_aliases": "Bleach: Memories of Nobody"
  },
  {
    "id": -2002889,
    "tmdb_type": "movie",
    "kind": "anime",
    "title": "Блич: Восстание алмазной пыли",
    "original_title": "Bleach: The DiamondDust Rebellion",
    "release_year": 2007,
    "genres": "Animation, Action, Adventure",
    "cast": "",
    "search_aliases": "Bleach: The DiamondDust Rebellion"
  },
  {
    "id": -2004835,
    "tmdb_type": "movie",
    "kind": "anime",
    "title": "Блич: Исчезая в темноте",
    "original_title": "Bleach: Fade to Black",
    "release_year": 2008,
    "genres": "Animation, Action, Adventure",
    "cast": "",
    "search_aliases": "Bleach: Fade to Black"
  },
  {
    "id": -2008247,
    "tmdb_type": "movie",
    "kind": "anime",
    "title": "Блич: Врата ада",
    "original_title": "Bleach: Hell Verse",
    "release_year": 2010,
    "genres": "Animation, Action, Adventure",
    "cast": "",
    "search_aliases": "Bleach: Hell Verse"
  },
  {
    "id": -2000459,
    "tmdb_type": "movie",
    "kind": "anime",
    "title": "Ван-Пис: Фильм первый",
    "original_title": "One Piece: The Movie",
    "release_year": 2000,
    "genres": "Animation, Action, Adventure",
    "cast": "",
    "search_aliases": "One Piece: The Movie"
  },
  {
    "id": -2000460,
    "tmdb_type": "movie",
    "kind": "anime",
    "title": "Ван-Пис: Приключение на Заводном острове",
    "original_title": "One Piece: Clockwork Island Adventure",
    "release_year": 2001,
    "genres": "Animation, Action, Adventure",
    "cast": "",
    "search_aliases": "One Piece: Clockwork Island Adventure"
  },
  {
    "id": -2000461,
    "tmdb_type": "movie",
    "kind": "anime",
    "title": "Ван-Пис: Королевство Чоппера на острове странных животных",
    "original_title": "One Piece: Chopper's Kingdom on the Island of Strange Animals",
    "release_year": 2002,
    "genres": "Animation, Action, Adventure",
    "cast": "",
    "search_aliases": "One Piece: Chopper's Kingdom on the Island of Strange Animals"
  },
  {
    "id": -2000462,
    "tmdb_type": "movie",
    "kind": "anime",
    "title": "Ван-Пис: Тупиковое приключение",
    "original_title": "One Piece: Dead End Adventure",
    "release_year": 2003,
    "genres": "Animation, Action, Adventure",
    "cast": "",
    "search_aliases": "One Piece: Dead End Adventure"
  },
  {
    "id": -2000463,
    "tmdb_type": "movie",
    "kind": "anime",
    "title": "Ван-Пис: Проклятый святой меч",
    "original_title": "One Piece: The Cursed Holy Sword",
    "release_year": 2004,
    "genres": "Animation, Action, Adventure",
    "cast": "",
    "search_aliases": "One Piece: The Cursed Holy Sword"
  },
  {
    "id": -2000464,
    "tmdb_type": "movie",
    "kind": "anime",
    "title": "Ван-Пис: Барон Омацури и секретный остров",
    "original_title": "One Piece: Baron Omatsuri and the Secret Island",
    "release_year": 2005,
    "genres": "Animation, Action, Adventure",
    "cast": "",
    "search_aliases": "One Piece: Baron Omatsuri and the Secret Island"
  },
  {
    "id": -2000465,
    "tmdb_type": "movie",
    "kind": "anime",
    "title": "Ван-Пис: Механический солдат замка Каракури",
    "original_title": "One Piece: The Giant Mechanical Soldier of Karakuri Castle",
    "release_year": 2006,
    "genres": "Animation, Action, Adventure",
    "cast": "",
    "search_aliases": "One Piece: The Giant Mechanical Soldier of Karakuri Castle"
  },
  {
    "id": -2002107,
    "tmdb_type": "movie",
    "kind": "anime",
    "title": "Ван-Пис: Эпизод Алабасты",
    "original_title": "One Piece: Episode of Alabasta",
    "release_year": 2007,
    "genres": "Animation, Action, Adventure",
    "cast": "",
    "search_aliases": "One Piece: Episode of Alabasta"
  },
  {
    "id": -2002385,
    "tmdb_type": "movie",
    "kind": "anime",
    "title": "Ван-Пис: Эпизод Чоппера плюс",
    "original_title": "One Piece: Episode of Chopper Plus",
    "release_year": 2008,
    "genres": "Animation, Action, Adventure",
    "cast": "",
    "search_aliases": "One Piece: Episode of Chopper Plus"
  },
  {
    "id": -2004155,
    "tmdb_type": "movie",
    "kind": "anime",
    "title": "Ван-Пис: Жестокий мир",
    "original_title": "One Piece Film: Strong World",
    "release_year": 2009,
    "genres": "Animation, Action, Adventure",
    "cast": "",
    "search_aliases": "One Piece Film: Strong World"
  },
  {
    "id": -2009999,
    "tmdb_type": "movie",
    "kind": "anime",
    "title": "Ван-Пис: Погоня за соломенной шляпой",
    "original_title": "One Piece 3D: Straw Hat Chase",
    "release_year": 2011,
    "genres": "Animation, Action, Adventure",
    "cast": "",
    "search_aliases": "One Piece 3D: Straw Hat Chase"
  },
  {
    "id": -2012859,
    "tmdb_type": "movie",
    "kind": "anime",
    "title": "Ван-Пис: Z",
    "original_title": "One Piece Film: Z",
    "release_year": 2012,
    "genres": "Animation, Action, Adventure",
    "cast": "",
    "search_aliases": "One Piece Film: Z"
  },
  {
    "id": -2031490,
    "tmdb_type": "movie",
    "kind": "anime",
    "title": "Ван-Пис: Золото",
    "original_title": "One Piece Film: Gold",
    "release_year": 2016,
    "genres": "Animation, Action, Adventure",
    "cast": "",
    "search_aliases": "One Piece Film: Gold"
  },
  {
    "id": -2038234,
    "tmdb_type": "movie",
    "kind": "anime",
    "title": "Ван-Пис: Бегство",
    "original_title": "One Piece: Stampede",
    "release_year": 2019,
    "genres": "Animation, Action, Adventure",
    "cast": "",
    "search_aliases": "One Piece: Stampede"
  },
  {
    "id": -2050410,
    "tmdb_type": "movie",
    "kind": "anime",
    "title": "Ван-Пис: Красный",
    "original_title": "One Piece Film: Red",
    "release_year": 2022,
    "genres": "Animation, Action, Adventure",
    "cast": "",
    "search_aliases": "One Piece Film: Red"
  },
  {
    "id": -2036896,
    "tmdb_type": "movie",
    "kind": "anime",
    "title": "Моя геройская академия: Два героя",
    "original_title": "My Hero Academia: Two Heroes",
    "release_year": 2018,
    "genres": "Animation, Action, Adventure",
    "cast": "",
    "search_aliases": "My Hero Academia: Two Heroes"
  },
  {
    "id": -2039565,
    "tmdb_type": "movie",
    "kind": "anime",
    "title": "Моя геройская академия: Восхождение героев",
    "original_title": "My Hero Academia: Heroes Rising",
    "release_year": 2019,
    "genres": "Animation, Action, Adventure",
    "cast": "",
    "search_aliases": "My Hero Academia: Heroes Rising"
  },
  {
    "id": -2044200,
    "tmdb_type": "movie",
    "kind": "anime",
    "title": "Моя геройская академия: Миссия мировых героев",
    "original_title": "My Hero Academia: World Heroes' Mission",
    "release_year": 2021,
    "genres": "Animation, Action, Adventure",
    "cast": "",
    "search_aliases": "My Hero Academia: World Heroes' Mission"
  },
  {
    "id": -2057503,
    "tmdb_type": "movie",
    "kind": "anime",
    "title": "Моя геройская академия: Ты следующий",
    "original_title": "My Hero Academia: You're Next",
    "release_year": 2024,
    "genres": "Animation, Action, Adventure",
    "cast": "",
    "search_aliases": "My Hero Academia: You're Next"
  },
  {
    "id": -2000430,
    "tmdb_type": "movie",
    "kind": "anime",
    "title": "Стальной алхимик: Завоеватель Шамбалы",
    "original_title": "Fullmetal Alchemist the Movie: Conqueror of Shamballa",
    "release_year": 2005,
    "genres": "Animation, Action, Adventure",
    "cast": "",
    "search_aliases": "Fullmetal Alchemist the Movie: Conqueror of Shamballa"
  },
  {
    "id": -2009135,
    "tmdb_type": "movie",
    "kind": "anime",
    "title": "Стальной алхимик: Священная звезда Милоса",
    "original_title": "Fullmetal Alchemist: The Sacred Star of Milos",
    "release_year": 2011,
    "genres": "Animation, Action, Adventure",
    "cast": "",
    "search_aliases": "Fullmetal Alchemist: The Sacred Star of Milos"
  },
  {
    "id": -2013271,
    "tmdb_type": "movie",
    "kind": "anime",
    "title": "Охотник × Охотник: Алая иллюзия",
    "original_title": "Hunter x Hunter: Phantom Rouge",
    "release_year": 2013,
    "genres": "Animation, Action, Adventure",
    "cast": "",
    "search_aliases": "Hunter x Hunter: Phantom Rouge"
  },
  {
    "id": -2019951,
    "tmdb_type": "movie",
    "kind": "anime",
    "title": "Охотник × Охотник: Последняя миссия",
    "original_title": "Hunter x Hunter: The Last Mission",
    "release_year": 2013,
    "genres": "Animation, Action, Adventure",
    "cast": "",
    "search_aliases": "Hunter x Hunter: The Last Mission"
  },
  {
    "id": -2000031,
    "tmdb_type": "movie",
    "kind": "anime",
    "title": "Евангелион: Смерть и перерождение",
    "original_title": "Neon Genesis Evangelion: Death & Rebirth",
    "release_year": 1997,
    "genres": "Animation, Action, Adventure",
    "cast": "",
    "search_aliases": "Neon Genesis Evangelion: Death & Rebirth"
  },
  {
    "id": -2000032,
    "tmdb_type": "movie",
    "kind": "anime",
    "title": "Конец Евангелиона",
    "original_title": "The End of Evangelion",
    "release_year": 1997,
    "genres": "Animation, Action, Adventure",
    "cast": "",
    "search_aliases": "The End of Evangelion"
  },
  {
    "id": -2000890,
    "tmdb_type": "movie",
    "kind": "anime",
    "title": "Драконий жемчуг: Проклятие кровавых рубинов",
    "original_title": "Dragon Ball: Curse of the Blood Rubies",
    "release_year": 1986,
    "genres": "Animation, Action, Adventure",
    "cast": "",
    "search_aliases": "Dragon Ball: Curse of the Blood Rubies"
  },
  {
    "id": -2000891,
    "tmdb_type": "movie",
    "kind": "anime",
    "title": "Драконий жемчуг: Спящая принцесса в замке дьявола",
    "original_title": "Dragon Ball: Sleeping Princess in Devil's Castle",
    "release_year": 1987,
    "genres": "Animation, Action, Adventure",
    "cast": "",
    "search_aliases": "Dragon Ball: Sleeping Princess in Devil's Castle"
  },
  {
    "id": -2000892,
    "tmdb_type": "movie",
    "kind": "anime",
    "title": "Драконий жемчуг: Мистическое приключение",
    "original_title": "Dragon Ball: Mystical Adventure",
    "release_year": 1988,
    "genres": "Animation, Action, Adventure",
    "cast": "",
    "search_aliases": "Dragon Ball: Mystical Adventure"
  },
  {
    "id": -2000894,
    "tmdb_type": "movie",
    "kind": "anime",
    "title": "Драконий жемчуг: Мёртвая зона",
    "original_title": "Dragon Ball Z: Dead Zone",
    "release_year": 1989,
    "genres": "Animation, Action, Adventure",
    "cast": "",
    "search_aliases": "Dragon Ball Z: Dead Zone"
  },
  {
    "id": -2000895,
    "tmdb_type": "movie",
    "kind": "anime",
    "title": "Драконий жемчуг: Сильнейший в мире",
    "original_title": "Dragon Ball Z: The World's Strongest",
    "release_year": 1990,
    "genres": "Animation, Action, Adventure",
    "cast": "",
    "search_aliases": "Dragon Ball Z: The World's Strongest"
  },
  {
    "id": -2000896,
    "tmdb_type": "movie",
    "kind": "anime",
    "title": "Драконий жемчуг: Древо могущества",
    "original_title": "Dragon Ball Z: The Tree of Might",
    "release_year": 1990,
    "genres": "Animation, Action, Adventure",
    "cast": "",
    "search_aliases": "Dragon Ball Z: The Tree of Might"
  },
  {
    "id": -2000897,
    "tmdb_type": "movie",
    "kind": "anime",
    "title": "Драконий жемчуг: Лорд Слаг",
    "original_title": "Dragon Ball Z: Lord Slug",
    "release_year": 1991,
    "genres": "Animation, Action, Adventure",
    "cast": "",
    "search_aliases": "Dragon Ball Z: Lord Slug"
  },
  {
    "id": -2000898,
    "tmdb_type": "movie",
    "kind": "anime",
    "title": "Драконий жемчуг: Месть Кулера",
    "original_title": "Dragon Ball Z: Cooler's Revenge",
    "release_year": 1991,
    "genres": "Animation, Action, Adventure",
    "cast": "",
    "search_aliases": "Dragon Ball Z: Cooler's Revenge"
  },
  {
    "id": -2000899,
    "tmdb_type": "movie",
    "kind": "anime",
    "title": "Драконий жемчуг: Возвращение Кулера",
    "original_title": "Dragon Ball Z: The Return of Cooler",
    "release_year": 1992,
    "genres": "Animation, Action, Adventure",
    "cast": "",
    "search_aliases": "Dragon Ball Z: The Return of Cooler"
  },
  {
    "id": -2000900,
    "tmdb_type": "movie",
    "kind": "anime",
    "title": "Драконий жемчуг: Супер Андроид 13",
    "original_title": "Dragon Ball Z: Super Android 13!",
    "release_year": 1992,
    "genres": "Animation, Action, Adventure",
    "cast": "",
    "search_aliases": "Dragon Ball Z: Super Android 13!"
  },
  {
    "id": -2000901,
    "tmdb_type": "movie",
    "kind": "anime",
    "title": "Драконий жемчуг: Броли — легендарный суперсайян",
    "original_title": "Dragon Ball Z: Broly – The Legendary Super Saiyan",
    "release_year": 1993,
    "genres": "Animation, Action, Adventure",
    "cast": "",
    "search_aliases": "Dragon Ball Z: Broly – The Legendary Super Saiyan"
  },
  {
    "id": -2000902,
    "tmdb_type": "movie",
    "kind": "anime",
    "title": "Драконий жемчуг: Боджак освобождён",
    "original_title": "Dragon Ball Z: Bojack Unbound",
    "release_year": 1993,
    "genres": "Animation, Action, Adventure",
    "cast": "",
    "search_aliases": "Dragon Ball Z: Bojack Unbound"
  },
  {
    "id": -2000903,
    "tmdb_type": "movie",
    "kind": "anime",
    "title": "Драконий жемчуг: Броли: Второе пришествие",
    "original_title": "Dragon Ball Z: Broly – Second Coming",
    "release_year": 1994,
    "genres": "Animation, Action, Adventure",
    "cast": "",
    "search_aliases": "Dragon Ball Z: Broly – Second Coming"
  },
  {
    "id": -2000904,
    "tmdb_type": "movie",
    "kind": "anime",
    "title": "Драконий жемчуг: Био-Броли",
    "original_title": "Dragon Ball Z: Bio-Broly",
    "release_year": 1994,
    "genres": "Animation, Action, Adventure",
    "cast": "",
    "search_aliases": "Dragon Ball Z: Bio-Broly"
  },
  {
    "id": -2000905,
    "tmdb_type": "movie",
    "kind": "anime",
    "title": "Драконий жемчуг: Возрождение слияния",
    "original_title": "Dragon Ball Z: Fusion Reborn",
    "release_year": 1995,
    "genres": "Animation, Action, Adventure",
    "cast": "",
    "search_aliases": "Dragon Ball Z: Fusion Reborn"
  },
  {
    "id": -2000906,
    "tmdb_type": "movie",
    "kind": "anime",
    "title": "Драконий жемчуг: Гнев дракона",
    "original_title": "Dragon Ball Z: Wrath of the Dragon",
    "release_year": 1995,
    "genres": "Animation, Action, Adventure",
    "cast": "",
    "search_aliases": "Dragon Ball Z: Wrath of the Dragon"
  },
  {
    "id": -2000893,
    "tmdb_type": "movie",
    "kind": "anime",
    "title": "Драконий жемчуг: Путь к силе",
    "original_title": "Dragon Ball: The Path to Power",
    "release_year": 1996,
    "genres": "Animation, Action, Adventure",
    "cast": "",
    "search_aliases": "Dragon Ball: The Path to Power"
  },
  {
    "id": -2014837,
    "tmdb_type": "movie",
    "kind": "anime",
    "title": "Драконий жемчуг: Битва богов",
    "original_title": "Dragon Ball Z: Battle of Gods",
    "release_year": 2013,
    "genres": "Animation, Action, Adventure",
    "cast": "",
    "search_aliases": "Dragon Ball Z: Battle of Gods"
  },
  {
    "id": -2025389,
    "tmdb_type": "movie",
    "kind": "anime",
    "title": "Драконий жемчуг: Воскрешение Фризы",
    "original_title": "Dragon Ball Z: Resurrection 'F'",
    "release_year": 2015,
    "genres": "Animation, Action, Adventure",
    "cast": "",
    "search_aliases": "Dragon Ball Z: Resurrection 'F'"
  },
  {
    "id": -2036946,
    "tmdb_type": "movie",
    "kind": "anime",
    "title": "Драконий жемчуг: Супер: Броли",
    "original_title": "Dragon Ball Super: Broly",
    "release_year": 2018,
    "genres": "Animation, Action, Adventure",
    "cast": "",
    "search_aliases": "Dragon Ball Super: Broly"
  },
  {
    "id": -2048928,
    "tmdb_type": "movie",
    "kind": "anime",
    "title": "Драконий жемчуг: Супер: Супергерой",
    "original_title": "Dragon Ball Super: Super Hero",
    "release_year": 2022,
    "genres": "Animation, Action, Adventure",
    "cast": "",
    "search_aliases": "Dragon Ball Super: Super Hero"
  },
  {
    "id": 10228,
    "tmdb_type": "movie",
    "kind": "anime",
    "title": "Покемон: Мьюту против Мью",
    "original_title": "Pokémon: The First Movie",
    "release_year": 1998,
    "genres": "Animation, Action, Adventure",
    "cast": "",
    "search_aliases": "Pokémon: The First Movie",
    "tmdb_id": 10228
  },
  {
    "id": 12599,
    "tmdb_type": "movie",
    "kind": "anime",
    "title": "Покемон: Сила избранного",
    "original_title": "Pokémon the Movie 2000",
    "release_year": 1999,
    "genres": "Animation, Action, Adventure",
    "cast": "",
    "search_aliases": "Pokémon the Movie 2000",
    "tmdb_id": 12599
  },
  {
    "id": -2001118,
    "tmdb_type": "movie",
    "kind": "anime",
    "title": "Покемон: Заклятие Аноунов",
    "original_title": "Pokémon 3: The Movie",
    "release_year": 2000,
    "genres": "Animation, Action, Adventure",
    "cast": "",
    "search_aliases": "Pokémon 3: The Movie"
  },
  {
    "id": -2001119,
    "tmdb_type": "movie",
    "kind": "anime",
    "title": "Покемон: Селеби — голос леса",
    "original_title": "Pokémon 4Ever",
    "release_year": 2001,
    "genres": "Animation, Action, Adventure",
    "cast": "",
    "search_aliases": "Pokémon 4Ever"
  },
  {
    "id": 33875,
    "tmdb_type": "movie",
    "kind": "anime",
    "title": "Покемон: Герои: Латиос и Латиас",
    "original_title": "Pokémon Heroes: Latios and Latias",
    "release_year": 2002,
    "genres": "Animation, Action, Adventure",
    "cast": "",
    "search_aliases": "Pokémon Heroes: Latios and Latias",
    "tmdb_id": 33875
  },
  {
    "id": -2001121,
    "tmdb_type": "movie",
    "kind": "anime",
    "title": "Покемон: Джирачи — исполнитель желаний",
    "original_title": "Pokémon: Jirachi Wish Maker",
    "release_year": 2003,
    "genres": "Animation, Action, Adventure",
    "cast": "",
    "search_aliases": "Pokémon: Jirachi Wish Maker"
  },
  {
    "id": -2001122,
    "tmdb_type": "movie",
    "kind": "anime",
    "title": "Покемон: Судьба Деоксиса",
    "original_title": "Pokémon: Destiny Deoxys",
    "release_year": 2004,
    "genres": "Animation, Action, Adventure",
    "cast": "",
    "search_aliases": "Pokémon: Destiny Deoxys"
  },
  {
    "id": -2001526,
    "tmdb_type": "movie",
    "kind": "anime",
    "title": "Покемон: Лукарио и тайна Мью",
    "original_title": "Pokémon: Lucario and the Mystery of Mew",
    "release_year": 2005,
    "genres": "Animation, Action, Adventure",
    "cast": "",
    "search_aliases": "Pokémon: Lucario and the Mystery of Mew"
  },
  {
    "id": 16808,
    "tmdb_type": "movie",
    "kind": "anime",
    "title": "Покемон: Рейнджер и храм моря",
    "original_title": "Pokémon Ranger and the Temple of the Sea",
    "release_year": 2006,
    "genres": "Animation, Action, Adventure",
    "cast": "",
    "search_aliases": "Pokémon Ranger and the Temple of the Sea",
    "tmdb_id": 16808
  },
  {
    "id": -2002847,
    "tmdb_type": "movie",
    "kind": "anime",
    "title": "Покемон: Восстание Даркрая",
    "original_title": "Pokémon: The Rise of Darkrai",
    "release_year": 2007,
    "genres": "Animation, Action, Adventure",
    "cast": "",
    "search_aliases": "Pokémon: The Rise of Darkrai"
  },
  {
    "id": -2004026,
    "tmdb_type": "movie",
    "kind": "anime",
    "title": "Покемон: Гиратина и небесный воин",
    "original_title": "Pokémon: Giratina and the Sky Warrior",
    "release_year": 2008,
    "genres": "Animation, Action, Adventure",
    "cast": "",
    "search_aliases": "Pokémon: Giratina and the Sky Warrior"
  },
  {
    "id": -2006178,
    "tmdb_type": "movie",
    "kind": "anime",
    "title": "Покемон: Арсеус и драгоценность жизни",
    "original_title": "Pokémon: Arceus and the Jewel of Life",
    "release_year": 2009,
    "genres": "Animation, Action, Adventure",
    "cast": "",
    "search_aliases": "Pokémon: Arceus and the Jewel of Life"
  },
  {
    "id": -2007695,
    "tmdb_type": "movie",
    "kind": "anime",
    "title": "Покемон: Зороарк — мастер иллюзий",
    "original_title": "Pokémon: Zoroark – Master of Illusions",
    "release_year": 2010,
    "genres": "Animation, Action, Adventure",
    "cast": "",
    "search_aliases": "Pokémon: Zoroark – Master of Illusions"
  },
  {
    "id": -2010740,
    "tmdb_type": "movie",
    "kind": "anime",
    "title": "Покемон: Виктини и Зекром",
    "original_title": "Pokémon the Movie: White – Victini and Zekrom",
    "release_year": 2011,
    "genres": "Animation, Action, Adventure",
    "cast": "",
    "search_aliases": "Pokémon the Movie: White – Victini and Zekrom"
  },
  {
    "id": -2013125,
    "tmdb_type": "movie",
    "kind": "anime",
    "title": "Покемон: Кюрем против меча справедливости",
    "original_title": "Pokémon the Movie: Kyurem vs. the Sword of Justice",
    "release_year": 2012,
    "genres": "Animation, Action, Adventure",
    "cast": "",
    "search_aliases": "Pokémon the Movie: Kyurem vs. the Sword of Justice"
  },
  {
    "id": -2017115,
    "tmdb_type": "movie",
    "kind": "anime",
    "title": "Покемон: Генесект и пробуждение легенды",
    "original_title": "Pokémon the Movie: Genesect and the Legend Awakened",
    "release_year": 2013,
    "genres": "Animation, Action, Adventure",
    "cast": "",
    "search_aliases": "Pokémon the Movie: Genesect and the Legend Awakened"
  },
  {
    "id": -2021329,
    "tmdb_type": "movie",
    "kind": "anime",
    "title": "Покемон: Дианси и кокон разрушения",
    "original_title": "Pokémon the Movie: Diancie and the Cocoon of Destruction",
    "release_year": 2014,
    "genres": "Animation, Action, Adventure",
    "cast": "",
    "search_aliases": "Pokémon the Movie: Diancie and the Cocoon of Destruction"
  },
  {
    "id": -2025919,
    "tmdb_type": "movie",
    "kind": "anime",
    "title": "Покемон: Хупа и битва веков",
    "original_title": "Pokémon the Movie: Hoopa and the Clash of Ages",
    "release_year": 2015,
    "genres": "Animation, Action, Adventure",
    "cast": "",
    "search_aliases": "Pokémon the Movie: Hoopa and the Clash of Ages"
  },
  {
    "id": -2031706,
    "tmdb_type": "movie",
    "kind": "anime",
    "title": "Покемон: Волканион и механическое чудо",
    "original_title": "Pokémon the Movie: Volcanion and the Mechanical Marvel",
    "release_year": 2016,
    "genres": "Animation, Action, Adventure",
    "cast": "",
    "search_aliases": "Pokémon the Movie: Volcanion and the Mechanical Marvel"
  },
  {
    "id": -2034540,
    "tmdb_type": "movie",
    "kind": "anime",
    "title": "Покемон: Я выбираю тебя!",
    "original_title": "Pokémon the Movie: I Choose You!",
    "release_year": 2017,
    "genres": "Animation, Action, Adventure",
    "cast": "",
    "search_aliases": "Pokémon the Movie: I Choose You!"
  },
  {
    "id": -2036927,
    "tmdb_type": "movie",
    "kind": "anime",
    "title": "Покемон: Сила каждого",
    "original_title": "Pokémon the Movie: The Power of Us",
    "release_year": 2018,
    "genres": "Animation, Action, Adventure",
    "cast": "",
    "search_aliases": "Pokémon the Movie: The Power of Us"
  },
  {
    "id": -2038406,
    "tmdb_type": "movie",
    "kind": "anime",
    "title": "Покемон: Мьюту наносит ответный удар — Эволюция",
    "original_title": "Pokémon: Mewtwo Strikes Back – Evolution",
    "release_year": 2019,
    "genres": "Animation, Action, Adventure",
    "cast": "",
    "search_aliases": "Pokémon: Mewtwo Strikes Back – Evolution"
  },
  {
    "id": -2040881,
    "tmdb_type": "movie",
    "kind": "anime",
    "title": "Покемон: Тайны джунглей",
    "original_title": "Pokémon the Movie: Secrets of the Jungle",
    "release_year": 2020,
    "genres": "Animation, Action, Adventure",
    "cast": "",
    "search_aliases": "Pokémon the Movie: Secrets of the Jungle"
  },
  {
    "id": -2000779,
    "tmdb_type": "movie",
    "kind": "anime",
    "title": "Детектив Конан: Заминированный небоскрёб",
    "original_title": "Detective Conan: The Time-Bombed Skyscraper",
    "release_year": 1997,
    "genres": "Animation, Action, Adventure",
    "cast": "",
    "search_aliases": "Detective Conan: The Time-Bombed Skyscraper"
  },
  {
    "id": -2000780,
    "tmdb_type": "movie",
    "kind": "anime",
    "title": "Детектив Конан: Четырнадцатая жертва",
    "original_title": "Detective Conan: The Fourteenth Target",
    "release_year": 1998,
    "genres": "Animation, Action, Adventure",
    "cast": "",
    "search_aliases": "Detective Conan: The Fourteenth Target"
  },
  {
    "id": -2000781,
    "tmdb_type": "movie",
    "kind": "anime",
    "title": "Детектив Конан: Последний волшебник века",
    "original_title": "Detective Conan: The Last Wizard of the Century",
    "release_year": 1999,
    "genres": "Animation, Action, Adventure",
    "cast": "",
    "search_aliases": "Detective Conan: The Last Wizard of the Century"
  },
  {
    "id": -2001363,
    "tmdb_type": "movie",
    "kind": "anime",
    "title": "Детектив Конан: Потерянное в памяти",
    "original_title": "Detective Conan: Captured in Her Eyes",
    "release_year": 2000,
    "genres": "Animation, Action, Adventure",
    "cast": "",
    "search_aliases": "Detective Conan: Captured in Her Eyes"
  },
  {
    "id": -2001364,
    "tmdb_type": "movie",
    "kind": "anime",
    "title": "Детектив Конан: Отсчёт до небес",
    "original_title": "Detective Conan: Countdown to Heaven",
    "release_year": 2001,
    "genres": "Animation, Action, Adventure",
    "cast": "",
    "search_aliases": "Detective Conan: Countdown to Heaven"
  },
  {
    "id": -2001365,
    "tmdb_type": "movie",
    "kind": "anime",
    "title": "Детектив Конан: Призрак с Бейкер-Стрит",
    "original_title": "Detective Conan: The Phantom of Baker Street",
    "release_year": 2002,
    "genres": "Animation, Action, Adventure",
    "cast": "",
    "search_aliases": "Detective Conan: The Phantom of Baker Street"
  },
  {
    "id": -2001366,
    "tmdb_type": "movie",
    "kind": "anime",
    "title": "Детектив Конан: Перекрёсток в древней столице",
    "original_title": "Detective Conan: Crossroad in the Ancient Capital",
    "release_year": 2003,
    "genres": "Animation, Action, Adventure",
    "cast": "",
    "search_aliases": "Detective Conan: Crossroad in the Ancient Capital"
  },
  {
    "id": -2001367,
    "tmdb_type": "movie",
    "kind": "anime",
    "title": "Детектив Конан: Волшебник серебряного неба",
    "original_title": "Detective Conan: Magician of the Silver Sky",
    "release_year": 2004,
    "genres": "Animation, Action, Adventure",
    "cast": "",
    "search_aliases": "Detective Conan: Magician of the Silver Sky"
  },
  {
    "id": -2001505,
    "tmdb_type": "movie",
    "kind": "anime",
    "title": "Детектив Конан: Стратегия над глубинами",
    "original_title": "Detective Conan: Strategy Above the Depths",
    "release_year": 2005,
    "genres": "Animation, Action, Adventure",
    "cast": "",
    "search_aliases": "Detective Conan: Strategy Above the Depths"
  },
  {
    "id": -2001506,
    "tmdb_type": "movie",
    "kind": "anime",
    "title": "Детектив Конан: Реквием детективов",
    "original_title": "Detective Conan: The Private Eyes' Requiem",
    "release_year": 2006,
    "genres": "Animation, Action, Adventure",
    "cast": "",
    "search_aliases": "Detective Conan: The Private Eyes' Requiem"
  },
  {
    "id": -2002171,
    "tmdb_type": "movie",
    "kind": "anime",
    "title": "Детектив Конан: Весёлый Роджер в лазурной бездне",
    "original_title": "Detective Conan: Jolly Roger in the Deep Azure",
    "release_year": 2007,
    "genres": "Animation, Action, Adventure",
    "cast": "",
    "search_aliases": "Detective Conan: Jolly Roger in the Deep Azure"
  },
  {
    "id": -2004447,
    "tmdb_type": "movie",
    "kind": "anime",
    "title": "Детектив Конан: Полная партитура страха",
    "original_title": "Detective Conan: Full Score of Fear",
    "release_year": 2008,
    "genres": "Animation, Action, Adventure",
    "cast": "",
    "search_aliases": "Detective Conan: Full Score of Fear"
  },
  {
    "id": -2005460,
    "tmdb_type": "movie",
    "kind": "anime",
    "title": "Детектив Конан: Охота на ворона",
    "original_title": "Detective Conan: The Raven Chaser",
    "release_year": 2009,
    "genres": "Animation, Action, Adventure",
    "cast": "",
    "search_aliases": "Detective Conan: The Raven Chaser"
  },
  {
    "id": -2006467,
    "tmdb_type": "movie",
    "kind": "anime",
    "title": "Детектив Конан: Потерянный корабль в небе",
    "original_title": "Detective Conan: The Lost Ship in the Sky",
    "release_year": 2010,
    "genres": "Animation, Action, Adventure",
    "cast": "",
    "search_aliases": "Detective Conan: The Lost Ship in the Sky"
  },
  {
    "id": -2009963,
    "tmdb_type": "movie",
    "kind": "anime",
    "title": "Детектив Конан: Квартал молчания",
    "original_title": "Detective Conan: Quarter of Silence",
    "release_year": 2011,
    "genres": "Animation, Action, Adventure",
    "cast": "",
    "search_aliases": "Detective Conan: Quarter of Silence"
  },
  {
    "id": -2012783,
    "tmdb_type": "movie",
    "kind": "anime",
    "title": "Детектив Конан: Одиннадцатый нападающий",
    "original_title": "Detective Conan: The Eleventh Striker",
    "release_year": 2012,
    "genres": "Animation, Action, Adventure",
    "cast": "",
    "search_aliases": "Detective Conan: The Eleventh Striker"
  },
  {
    "id": -2015949,
    "tmdb_type": "movie",
    "kind": "anime",
    "title": "Детектив Конан: Детектив в далёком море",
    "original_title": "Detective Conan: Private Eye in the Distant Sea",
    "release_year": 2013,
    "genres": "Animation, Action, Adventure",
    "cast": "",
    "search_aliases": "Detective Conan: Private Eye in the Distant Sea"
  },
  {
    "id": -2021419,
    "tmdb_type": "movie",
    "kind": "anime",
    "title": "Детектив Конан: Снайпер из другого измерения",
    "original_title": "Detective Conan: Dimensional Sniper",
    "release_year": 2014,
    "genres": "Animation, Action, Adventure",
    "cast": "",
    "search_aliases": "Detective Conan: Dimensional Sniper"
  },
  {
    "id": -2028479,
    "tmdb_type": "movie",
    "kind": "anime",
    "title": "Детектив Конан: Подсолнухи из адского пламени",
    "original_title": "Detective Conan: Sunflowers of Inferno",
    "release_year": 2015,
    "genres": "Animation, Action, Adventure",
    "cast": "",
    "search_aliases": "Detective Conan: Sunflowers of Inferno"
  },
  {
    "id": -2032005,
    "tmdb_type": "movie",
    "kind": "anime",
    "title": "Детектив Конан: Худший из кошмаров",
    "original_title": "Detective Conan: The Darkest Nightmare",
    "release_year": 2016,
    "genres": "Animation, Action, Adventure",
    "cast": "",
    "search_aliases": "Detective Conan: The Darkest Nightmare"
  },
  {
    "id": -2034175,
    "tmdb_type": "movie",
    "kind": "anime",
    "title": "Детектив Конан: Багровое любовное письмо",
    "original_title": "Detective Conan: The Crimson Love Letter",
    "release_year": 2017,
    "genres": "Animation, Action, Adventure",
    "cast": "",
    "search_aliases": "Detective Conan: The Crimson Love Letter"
  },
  {
    "id": -2035798,
    "tmdb_type": "movie",
    "kind": "anime",
    "title": "Детектив Конан: Палач Зеро",
    "original_title": "Detective Conan: Zero the Enforcer",
    "release_year": 2018,
    "genres": "Animation, Action, Adventure",
    "cast": "",
    "search_aliases": "Detective Conan: Zero the Enforcer"
  },
  {
    "id": -2038770,
    "tmdb_type": "movie",
    "kind": "anime",
    "title": "Детектив Конан: Кулак голубого сапфира",
    "original_title": "Detective Conan: The Fist of Blue Sapphire",
    "release_year": 2019,
    "genres": "Animation, Action, Adventure",
    "cast": "",
    "search_aliases": "Detective Conan: The Fist of Blue Sapphire"
  },
  {
    "id": -2039764,
    "tmdb_type": "movie",
    "kind": "anime",
    "title": "Детектив Конан: Алая пуля",
    "original_title": "Detective Conan: The Scarlet Bullet",
    "release_year": 2021,
    "genres": "Animation, Action, Adventure",
    "cast": "",
    "search_aliases": "Detective Conan: The Scarlet Bullet"
  },
  {
    "id": -2049320,
    "tmdb_type": "movie",
    "kind": "anime",
    "title": "Детектив Конан: Хэллоуинская невеста",
    "original_title": "Detective Conan: The Bride of Halloween",
    "release_year": 2022,
    "genres": "Animation, Action, Adventure",
    "cast": "",
    "search_aliases": "Detective Conan: The Bride of Halloween"
  },
  {
    "id": -2053241,
    "tmdb_type": "movie",
    "kind": "anime",
    "title": "Детектив Конан: Чёрная железная подводная лодка",
    "original_title": "Detective Conan: Black Iron Submarine",
    "release_year": 2023,
    "genres": "Animation, Action, Adventure",
    "cast": "",
    "search_aliases": "Detective Conan: Black Iron Submarine"
  },
  {
    "id": -2056785,
    "tmdb_type": "movie",
    "kind": "anime",
    "title": "Детектив Конан: Пентаграмма на миллион долларов",
    "original_title": "Detective Conan: The Million-dollar Pentagram",
    "release_year": 2024,
    "genres": "Animation, Action, Adventure",
    "cast": "",
    "search_aliases": "Detective Conan: The Million-dollar Pentagram"
  },
  {
    "id": -2060445,
    "tmdb_type": "movie",
    "kind": "anime",
    "title": "Детектив Конан: Воспоминания одноглазого",
    "original_title": "Detective Conan: One-eyed Flashback",
    "release_year": 2025,
    "genres": "Animation, Action, Adventure",
    "cast": "",
    "search_aliases": "Detective Conan: One-eyed Flashback"
  },
  {
    "id": -2062387,
    "tmdb_type": "movie",
    "kind": "anime",
    "title": "Детектив Конан: Падший ангел шоссе",
    "original_title": "Detective Conan: Fallen Angel of the Highway",
    "release_year": 2026,
    "genres": "Animation, Action, Adventure",
    "cast": "",
    "search_aliases": "Detective Conan: Fallen Angel of the Highway"
  }
]
export const franchiseSearchAliases: Record<number,string> = {"2300":"Космический джем|Космический джэм|Space Jam","379686":"Космический джем|Космический джэм|Space Jam|Space Jam: A New Legacy","679":"Чужие","871":"Планета обезьян","1685":"Под планетой обезьян","1688":"Завоевание планеты обезьян","1705":"Битва за планету обезьян","49018":"Астрал","61791":"Восстание планеты обезьян"}
export const curatedFranchiseIds = new Set<number>([...curatedFranchises.flatMap(group=>group.ids),176,215,214,663,11917,22804,41439,298250,602734,951491,49018,91586,280092,406563,614479,1291595])

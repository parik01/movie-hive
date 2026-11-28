// Read-only regression audit for prominent completed series.
// Usage: node scripts/audit-popular-series.mjs https://your-preview.vercel.app
// Counts are the observed provider baseline, not a claim that every distributor
// uses identical episode numbering. Money Heist uses the original Spanish cut.
const fixtures = [
  [
    "Декстер",
    -1000161,
    8,
    96
  ],
  [
    "Во все тяжкие",
    -100042,
    5,
    62
  ],
  [
    "Игра престолов",
    -1000082,
    8,
    73
  ],
  [
    "Сверхъестественное",
    -1000019,
    15,
    327
  ],
  [
    "Доктор Хаус",
    -1000118,
    8,
    176
  ],
  [
    "Друзья",
    -1000431,
    10,
    236
  ],
  [
    "Остаться в живых",
    -1000123,
    6,
    121
  ],
  [
    "Ходячие мертвецы",
    -1000073,
    11,
    177
  ],
  [
    "Офис",
    -1000526,
    9,
    202
  ],
  [
    "Лучше звоните Солу",
    -1000618,
    6,
    63
  ],
  [
    "Теория большого взрыва",
    -1000066,
    12,
    279
  ],
  [
    "Клан Сопрано",
    -1000527,
    6,
    86
  ],
  [
    "Звёздные врата SG-1",
    -1000204,
    10,
    213
  ],
  [
    "Галактика",
    -1000166,
    4,
    73
  ],
  [
    "Шерлок",
    -1000335,
    4,
    12
  ],
  [
    "Менталист",
    -1000116,
    7,
    151
  ],
  [
    "Касл",
    -1000068,
    8,
    173
  ],
  [
    "Клиника",
    -1000532,
    9,
    182
  ],
  [
    "Как я встретил вашу маму",
    -1000171,
    9,
    208
  ],
  [
    "Два с половиной человека",
    -1000130,
    12,
    262
  ],
  [
    "Отчаянные домохозяйки",
    -1000550,
    8,
    180
  ],
  [
    "Побег",
    -1000541,
    5,
    88
  ],
  [
    "24 часа",
    -1000167,
    9,
    204
  ],
  [
    "Секретные материалы",
    -1000430,
    11,
    218
  ],
  [
    "Дневники вампира",
    -1000063,
    8,
    171
  ],
  [
    "Волчонок",
    -1000176,
    6,
    100
  ],
  [
    "Гримм",
    -1000010,
    6,
    123
  ],
  [
    "Баффи",
    -1000427,
    7,
    144
  ],
  [
    "Зачарованные",
    -1000506,
    8,
    178
  ],
  [
    "Первородные",
    -1000062,
    5,
    92
  ],
  [
    "Наследие",
    -1036708,
    4,
    68
  ],
  [
    "Сыны анархии",
    -1000076,
    7,
    92
  ],
  [
    "Викинги",
    -1000029,
    6,
    89
  ],
  [
    "Викинги: Вальхалла",
    -1045121,
    3,
    24
  ],
  [
    "Последнее королевство",
    -1002759,
    5,
    46
  ],
  [
    "Острые козырьки",
    -1000269,
    6,
    36
  ],
  [
    "Мистер Робот",
    -1001871,
    4,
    45
  ],
  [
    "Тьма",
    -100044,
    3,
    26
  ],
  [
    "Бумажный дом",
    -1027436,
    [
      1,
      3,
      4,
      5
    ],
    41
  ],
  [
    "Нарко",
    -1002705,
    3,
    30
  ],
  [
    "Нарко: Мексика",
    -1037787,
    3,
    30
  ],
  [
    "Подпольная империя",
    -1000102,
    5,
    56
  ],
  [
    "Прослушка",
    -1000179,
    5,
    60
  ],
  [
    "Безумцы",
    -1000385,
    7,
    92
  ],
  [
    "Карточный домик",
    -1000175,
    6,
    73
  ],
  [
    "Миллиарды",
    -1003606,
    7,
    84
  ],
  [
    "Наследники",
    1000076331,
    4,
    39
  ],
  [
    "Форс-мажоры",
    -1000172,
    9,
    134
  ],
  [
    "Белый воротничок",
    -1000323,
    6,
    81
  ],
  [
    "Светлячок",
    -1000180,
    1,
    14
  ],
  [
    "Доктор Кто (2005)",
    -1000210,
    13,
    153
  ],
  [
    "Звёздные врата: Атлантида",
    -1000206,
    5,
    100
  ],
  [
    "Грань",
    -1000158,
    5,
    100
  ],
  [
    "Сотня",
    -1000006,
    7,
    100
  ],
  [
    "Пространство",
    -1001825,
    6,
    62
  ],
  [
    "Мир Дикого Запада",
    -1001371,
    4,
    36
  ],
  [
    "Настоящая кровь",
    -1000022,
    7,
    80
  ],
  [
    "Люцифер",
    -1001859,
    6,
    93
  ],
  [
    "Ганнибал",
    -1000194,
    3,
    39
  ],
  [
    "Охотник за разумом",
    -1010822,
    2,
    19
  ],
  [
    "Убивая Еву",
    -1022904,
    4,
    32
  ],
  [
    "Родина",
    -1000007,
    8,
    96
  ],
  [
    "Американцы",
    -1000157,
    6,
    75
  ],
  [
    "Чёрные паруса",
    -1000182,
    4,
    38
  ],
  [
    "Рим",
    -1000677,
    2,
    22
  ],
  [
    "Спартак",
    -1000716,
    3,
    33
  ],
  [
    "Корона",
    -1003594,
    6,
    60
  ]
]
const origin = process.argv[2]
if (!origin || !/^https?:\/\//.test(origin)) throw new Error('Pass a preview URL')
const report = []
for (let start=0;start<fixtures.length;start+=5) {
  const batch = fixtures.slice(start,start+5)
  await Promise.all(batch.map(async ([title,id,expected,baseline])=>{
    try {
      const response=await fetch(new URL('/api/catalog/episodes?id='+id,origin),{signal:AbortSignal.timeout(20000)})
      if (!response.ok) throw new Error('HTTP '+response.status)
      const episodes=await response.json()
      if (!Array.isArray(episodes)) throw new Error('Invalid episodes')
      const seasons=[...new Set(episodes.map(e=>e.season))].sort((a,b)=>a-b)
      const wanted=Array.isArray(expected)?expected:Array.from({length:expected},(_,i)=>i+1)
      const keys=episodes.map(e=>e.season+':'+e.episode)
      const valid=episodes.every(e=>Number.isSafeInteger(e.season)&&e.season>0&&Number.isSafeInteger(e.episode)&&e.episode>0)
      const complete=valid&&new Set(keys).size===keys.length&&JSON.stringify(seasons)===JSON.stringify(wanted)&&episodes.length>=baseline
      report.push({title,id,seasons:seasons.join(','),episodes:episodes.length,baseline,ok:complete})
    } catch(error) {report.push({title,id,ok:false,error:String(error.message).slice(0,100)})}
  }))
}
console.table(report)
console.log('Passed '+report.filter(r=>r.ok).length+'/'+fixtures.length)
if(report.some(r=>!r.ok))process.exitCode=1

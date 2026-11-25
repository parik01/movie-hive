export enum VOROFORCE_MODE {
  preview = 0,
  select = 1,
  intro = 2,
}

export const DEFAULT_VOROFORCE_MODE: VOROFORCE_MODE = VOROFORCE_MODE.preview

export enum VOROFORCE_PRESET {
  mobile = 'mobile',
  minimal = 'minimal',
  contours = 'contours',
  depth = 'depth',
  chaos = 'chaos',
}

export const DEFAULT_VOROFORCE_PRESET: VOROFORCE_PRESET =
  VOROFORCE_PRESET.minimal

export enum DEVICE_CLASS {
  mobile = 0,
  low = 1,
  mid = 2,
  high = 3,
}

export type PresetItem = {
  id: VOROFORCE_PRESET
  name: string
  videoSrc?: string
  imgSrc?: string
  recommendedDeviceClass?: DEVICE_CLASS
  wip?: boolean
  disabled?: boolean
}

export type PresetItems = Array<PresetItem | Array<PresetItem>>

export const PRESET_ITEMS: PresetItems = [
  {
    id: VOROFORCE_PRESET.mobile,
    name: 'Мобильный',
  },
  {
    id: VOROFORCE_PRESET.minimal,
    name: 'Минимальный',
    // videoSrc: '/tmp.webm',
    recommendedDeviceClass: DEVICE_CLASS.low,
  },
  {
    id: VOROFORCE_PRESET.depth,
    name: 'Глубина',
    // videoSrc: '/tmp.webm',
    recommendedDeviceClass: DEVICE_CLASS.high,
  },
  [
    {
      id: VOROFORCE_PRESET.chaos,
      name: 'Хаос',
      recommendedDeviceClass: DEVICE_CLASS.mid,
      wip: true,
    },
    {
      id: VOROFORCE_PRESET.contours,
      name: 'Контуры',
      recommendedDeviceClass: DEVICE_CLASS.mid,
      wip: true,
      disabled: true,
    },
  ],
]

export enum CELL_LIMIT {
  xxs = 5000,
  xs = 10000,
  sm = 25000,
  md = 50000,
  lg = 100000,
}

export const CELL_LIMIT_ITEMS = [
  {
    value: CELL_LIMIT.xxs,
    label: '5,000',
  },
  {
    value: CELL_LIMIT.xs,
    label: '10,000',
    recommendedDeviceClass: DEVICE_CLASS.low,
  },
  {
    value: CELL_LIMIT.sm,
    label: '25,000',
    recommendedDeviceClass: DEVICE_CLASS.low,
  },
  {
    value: CELL_LIMIT.md,
    label: '50,000',
    recommendedDeviceClass: DEVICE_CLASS.mid,
  },
  {
    value: CELL_LIMIT.lg,
    label: '100,000',
    recommendedDeviceClass: DEVICE_CLASS.high,
    doNotRecommend: true,
  },
]

export const DEVICE_CLASS_ITEMS = [
  {
    id: DEVICE_CLASS.mobile,
    name: 'Мобильное устройство',
  },
  {
    id: DEVICE_CLASS.low,
    name: 'Лёгкая графика',
  },
  {
    id: DEVICE_CLASS.mid,
    name: 'Средняя графика',
  },
  {
    id: DEVICE_CLASS.high,
    name: 'Высокая графика',
  },
]

export const OBSCURE_VISUAL_DEFECTS = true

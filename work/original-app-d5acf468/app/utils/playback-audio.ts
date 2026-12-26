const dubbedAudio = /дубляж|дублирован|\b(?:dub(?:bed)?|dubbing)\b/iu
// Russian voice-over labels are useful when the master omits LANGUAGE.
const russianVoiceOver=/многоголос\p{L}*|двухголос\p{L}*|одноголос\p{L}*|закадров\p{L}*|\b(?:rus|ru)\b/iu
const foreignAudio = /\b(?:aze|azj|azb|az|ukr|eng)\b|азербайджанск|азербайджан|українськ|украинск|английск|azerbaijani|azeri|azərbaycan|azәrbaycan|azerbaycan|ukrainian|english/iu
const poorRelease = /\b(?:camrip|hdcam|cam|hdts|hdtc|telesync|telecine|ts|tc|cinema[ -]?audio|theatr(?:e|ical)[ -]?audio|mic[ -]?audio|line[ -]?audio)\b|звук\s+(?:с\s+(?:ts|экрана|зала)|(?:из|с)\s+кинотеатр\p{L}*)|кинотеатр\p{L}*\s+звук|записан\p{L}*\s+(?:в|из)\s+кинотеатр\p{L}*/iu
export function normalizedAudioLanguage(value?:string){
  const language=value?.trim()??''
  return /^(?:und|mul|zxx|unknown)$/i.test(language)?'':language
}
export function isTheaterAudio(label: string) { return poorRelease.test(label) }

export function isRussianDub(label: string, language = '') {
  return dubbedAudio.test(label) && !isTheaterAudio(label) && !foreignAudio.test(label) &&
    (!language || /^(?:ru|rus|russian)(?:[-_]|$)/iu.test(language))
}

export function isRejectedRelease(label: string) {
  return foreignAudio.test(label) || poorRelease.test(label)
}

export function isForeignAudio(label: string, language = '') {
  return foreignAudio.test(label) || /^(?:az|aze|azj|azb|uk|ukr|en|eng)(?:[-_]|$)/iu.test(language)
}

export function isRussianAudio(label: string, language = '') {
  return !isForeignAudio(label, language) &&
    (/^(?:ru|rus|russian)(?:[-_]|$)/iu.test(language) || /русск|по-русски|\brussian\b|^рус$/iu.test(label) || (!language && russianVoiceOver.test(label)) || isRussianDub(label, language))
}

type AudioTrack = { index: number; label: string; language: string; dubbed: boolean; theaterAudio: boolean }
export function selectAudioTrack<T extends AudioTrack>(options: T[], activeIndex: number, preference: string, remembered?: { label: string; language: string }) {
  const clean = options.filter(option => !option.theaterAudio)
  const candidates = clean.length ? clean : options
  const preferred = candidates.find(option => option.label === remembered?.label && option.language === remembered?.language)
  const active = candidates.find(option => option.index === activeIndex)
  if (preference !== 'dub') return preferred ?? active ?? candidates[0]
  const russian = candidates.filter(option => isRussianAudio(option.label, option.language))
  return (preferred && russian.includes(preferred) ? preferred : undefined) ??
    russian.find(option => option.dubbed) ?? russian[0] ??
    preferred ?? active ?? candidates[0]
}

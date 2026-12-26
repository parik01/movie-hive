const dubbedAudio = /дубляж|дублирован|\b(?:dub(?:bed)?|dubbing)\b/iu
// Russian voice-over labels are useful when the master omits LANGUAGE.
const russianVoiceOver=/многоголос\p{L}*|двухголос\p{L}*|одноголос\p{L}*|закадров\p{L}*|\b(?:rus|ru)\b/iu
const foreignAudio = /\b(?:aze|azj|azb|az|ukr|eng)\b|азербайджанск|азербайджан|українськ|украинск|английск|azerbaijani|azeri|azərbaycan|azәrbaycan|azerbaycan|ukrainian|english/iu
// An inventory may list separate language tracks; an individual track must never be treated as an inventory.
const explicitRussian = /(?:^|[^\p{L}\p{N}])(?:русск\p{L}*|рус\.?|ru|rus|russian)(?=$|[^\p{L}\p{N}])/iu
const foreignTrackMarker = /(?:^|[^\p{L}\p{N}])(?:укр|англ|азерб|uk|en|de|fra|fre|fr|spa|es|ita|it|jpn|ja|kor|ko|chi|zho|zh|tur|tr)(?=$|[^\p{L}\p{N}])|французск|немецк|испанск|итальянск|японск|корейск|китайск|турецк|french|german|spanish|italian|japanese|korean|chinese|turkish/iu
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

// A provider's explicit list can contain a clean Russian dub independently
// from English or other translations. Do not accept a generic or single
// ambiguous mixed-language label. Parenthetical qualifiers stay attached.
export function hasListedRussianDub(inventory:unknown){
  if(typeof inventory!=='string'||inventory.length>4096||inventory.includes('://')||isTheaterAudio(inventory))return false
  const entries:string[]=[];let current='',depth=0
  for(const char of inventory){
    if(char==='('||char==='[')depth++
    if(char===')'||char===']')depth--
    if(depth<0)return false
    if(depth===0&&/[,;|\/\n]/.test(char)){if(current.trim())entries.push(current.trim());current=''}
    else current+=char
  }
  if(depth!==0)return false
  if(current.trim())entries.push(current.trim())
  return entries.length>1&&entries.some(label=>explicitRussian.test(label)&&!foreignTrackMarker.test(label)&&isRussianDub(label))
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

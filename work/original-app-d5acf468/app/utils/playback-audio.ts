const dubbedAudio = /дубляж|дублирован|\b(?:dub(?:bed)?|dubbing)\b/iu
const foreignAudio = /\b(?:aze|az|ukr|eng)\b|азербайджанск|українськ|украинск|английск|azerbaijani|ukrainian|english/iu
const poorRelease = /\b(?:camrip|hdcam|cam|hdts|hdtc|telesync|telecine|ts|tc|cinema[ -]?audio|theatr(?:e|ical)[ -]?audio|mic[ -]?audio|line[ -]?audio)\b|звук\s+(?:с\s+(?:ts|экрана|зала)|(?:из|с)\s+кинотеатр\p{L}*)|кинотеатр\p{L}*\s+звук|записан\p{L}*\s+(?:в|из)\s+кинотеатр\p{L}*/iu
export function isTheaterAudio(label: string) { return poorRelease.test(label) }

export function isRussianDub(label: string, language = '') {
  return dubbedAudio.test(label) && !isTheaterAudio(label) && !foreignAudio.test(label) &&
    (!language || /^(?:ru|rus|russian)(?:[-_]|$)/iu.test(language))
}

export function isRejectedRelease(label: string) {
  return foreignAudio.test(label) || poorRelease.test(label)
}

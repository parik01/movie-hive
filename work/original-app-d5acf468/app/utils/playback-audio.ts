const dubbedAudio = /дубляж|дублирован|\b(?:dub(?:bed)?|dubbing)\b/iu
const foreignAudio = /\b(?:aze|az|ukr|eng)\b|азербайджанск|українськ|украинск|английск|azerbaijani|ukrainian|english/iu
const poorRelease = /\b(?:camrip|hdcam|telesync|telecine|ts)\b|звук с (?:ts|экрана)/iu

export function isRussianDub(label: string, language = '') {
  return dubbedAudio.test(label) && !foreignAudio.test(label) &&
    (!language || /^(?:ru|rus|russian)(?:[-_]|$)/iu.test(language))
}

export function isRejectedRelease(label: string) {
  return foreignAudio.test(label) || poorRelease.test(label)
}

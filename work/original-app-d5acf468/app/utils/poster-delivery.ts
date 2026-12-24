// Fixed CDN and artwork path only; never proxy arbitrary URLs or credentials.
const tmdbArtwork = /^https:\/\/(?:image|media)\.tmdb\.org\/t\/p\/(w92|w154|w185|w342|w500|w780|w1280|w300_and_h450_bestv2|original)\/[A-Za-z0-9_-]+\.(?:jpg|jpeg|png|webp)$/i
const siteArtwork = /^\/poster-image\/(w92|w154|w185|w342|w500|w780|w1280|w300_and_h450_bestv2)\/[A-Za-z0-9_-]+\.(?:jpg|jpeg|png|webp)$/i
export function sitePosterUrl(value:string){
  if(!tmdbArtwork.test(value))return value
  return value.replace(/^https:\/\/(?:image|media)\.tmdb\.org\/t\/p\//i,'/poster-image/').replace(/^\/poster-image\/original\//i,'/poster-image/w780/')
}
export function directPosterUrl(value:string){
  return siteArtwork.test(value)?'https://image.tmdb.org/t/p/'+value.slice('/poster-image/'.length):undefined
}

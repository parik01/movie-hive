import { destinations, type WorkspacePage } from '../store/workspace'

export const siteName = 'Что смотреть будем?'
const siteUrl = 'https://movie-hive-gamma.vercel.app'

export const withSiteName = (title: string) => `${title} · ${siteName}`
export const sectionTitle = (page: WorkspacePage) => withSiteName(destinations.find(item => item.id === page)?.label ?? 'Каталог')

/** Personal and shared pages stay out of search; public ones name their own address. */
export function canonicalPath(pathname: string) {
  const path = pathname.replace(/\/+$/, '') || '/'
  if (path === '/' || path === '/index.html') return '/'
  return /^\/(?:hive|catalog|together|film\/-?\d+|franchise\/-?\d+\/(?:series|world|story))$/.test(path) ? path : undefined
}

function headTag(selector: string, create: () => HTMLElement) {
  return document.head.querySelector<HTMLElement>(selector) ?? document.head.appendChild(create())
}

/** The canonical address is set here, not in index.html: one shared tag declared every film a copy of the home page. */
export function updatePageAddress(pathname = location.pathname) {
  const path = canonicalPath(pathname)
  const robots = headTag('meta[name="robots"]', () => Object.assign(document.createElement('meta'), { name: 'robots' })) as HTMLMetaElement
  robots.content = path ? 'index, follow, max-snippet:-1, max-image-preview:large, max-video-preview:-1' : 'noindex'
  if (!path) return document.head.querySelector('link[rel="canonical"]')?.remove()
  const canonical = headTag('link[rel="canonical"]', () => Object.assign(document.createElement('link'), { rel: 'canonical' })) as HTMLLinkElement
  canonical.href = siteUrl + path
}

import { expect, it } from 'vitest'
import { canonicalPath, sectionTitle, updatePageAddress } from './page-meta'

it('names the section in the tab title', () => {
  expect(sectionTitle('together')).toBe('Вместе · Что смотреть будем?')
})
it('gives public pages their own address and hides personal ones from search', () => {
  expect(canonicalPath('/film/27205/')).toBe('/film/27205')
  expect(canonicalPath('/profile')).toBeUndefined()
  updatePageAddress('/film/27205')
  expect(document.querySelector<HTMLLinkElement>('link[rel="canonical"]')?.href).toBe('https://movie-hive-gamma.vercel.app/film/27205')
  updatePageAddress('/profile')
  expect(document.querySelector('link[rel="canonical"]')).toBeNull()
  expect(document.querySelector<HTMLMetaElement>('meta[name="robots"]')?.content).toBe('noindex')
})

import { expect, test } from '@playwright/test'

const fixtures = {
  movie: { id: 101, title: 'Проверочный фильм', kind: 'movie', genres: 'Drama', vote_average: 8, release_year: 2020 },
  tv: { id: 102, title: 'Проверочный сериал', kind: 'tv', genres: 'Drama', vote_average: 8, release_year: 2021 },
  anime: { id: 103, title: 'Проверочное аниме', kind: 'anime', genres: 'Animation', vote_average: 8, release_year: 2022 },
  cartoon: { id: 104, title: 'Проверочный мультфильм', kind: 'cartoon', genres: 'Animation', vote_average: 8, release_year: 2023 },
}
test.beforeEach(async ({ page }) => {
  await page.route('**/api/catalog?*', route => {
    const url = new URL(route.request().url())
    const kind = url.searchParams.get('kind') as keyof typeof fixtures
    const query = url.searchParams.get('q') ?? ''
    const item = fixtures[kind] ?? fixtures.movie
    const items = !query || item.title.toLowerCase().includes(query.toLowerCase()) ? [item] : []
    return route.fulfill({ json: { items, total: items.length, allTotal: 4, page: 1, genres: ['Drama', 'Animation'], decades: [2020] } })
  })
  await page.route('**/api/catalog/item?*', route => route.fulfill({ json: {
    film: { ...fixtures.movie, cast: '', overview: 'Тестовое описание' }, related: [],
  } }))
  await page.goto('/catalog')
  await expect(page.getByRole('heading', { name: fixtures.movie.title, exact: true })).toBeVisible()
})

test('switches categories and restores cached movies', async ({ page }) => {
  await expect(page).toHaveTitle('Что смотреть будем?')
  await page.getByRole('button', { name: 'Сериалы', exact: true }).click()
  await expect(page.getByRole('heading', { name: fixtures.tv.title })).toBeVisible()
  await page.getByRole('button', { name: 'Аниме', exact: true }).click()
  await expect(page.getByRole('heading', { name: fixtures.anime.title })).toBeVisible()
  await page.getByRole('button', { name: 'Фильмы', exact: true }).click()
  await expect(page.getByRole('heading', { name: fixtures.movie.title })).toBeVisible()
})
test('search, no matches and clearing search', async ({ page }) => {
  const search = page.getByRole('textbox', { name: 'Поиск по названию, актёру или режиссёру' })
  await search.fill('несуществующий')
  await expect(page.getByRole('heading', { name: 'Ничего не нашлось' })).toBeVisible()
  await page.getByRole('button', { name: 'Очистить поиск' }).click()
  await expect(page.getByRole('heading', { name: fixtures.movie.title })).toBeVisible()
})
test('opens film details and returns to catalog', async ({ page }) => {
  await page.getByRole('button', { name: 'Открыть: ' + fixtures.movie.title }).click()
  await expect(page).toHaveURL(/\/film\/101/)
  await expect(page.getByRole('heading', { name: fixtures.movie.title, exact: true })).toBeVisible()
  await page.goBack()
  await expect(page.getByRole('heading', { name: fixtures.movie.title, exact: true })).toBeVisible()
})
test('mobile catalog remains usable', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.getByRole('button', { name: 'Мультфильмы', exact: true }).click()
  await expect(page.getByRole('heading', { name: fixtures.cartoon.title })).toBeVisible()
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 2)
  expect(overflow).toBe(false)
})


test('guest watchlist survives a reload', async ({ page }) => {
  const flag = page.getByRole('button', { name: 'Хочу посмотреть', exact: true })
  await expect(flag).toHaveAttribute('aria-pressed', 'false')
  await flag.click()
  await expect(flag).toHaveAttribute('aria-pressed', 'true')
  await page.reload()
  await expect(page.getByRole('button', { name: 'Хочу посмотреть', exact: true })).toHaveAttribute('aria-pressed', 'true')
})

test('navigates to Together and back without losing catalog state', async ({ page }) => {
  await page.getByRole('button', { name: 'Сериалы', exact: true }).click()
  await expect(page.getByRole('heading', { name: fixtures.tv.title })).toBeVisible()
  await page.getByRole('link', { name: 'Вместе', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Вместе', exact: true })).toBeVisible()
  await page.getByRole('link', { name: 'Каталог', exact: true }).click()
  await expect(page.getByRole('heading', { name: fixtures.tv.title })).toBeVisible()
})

import { expect, test, type Page } from '@playwright/test'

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
    const personalSelection = url.searchParams.get('selection') === 'personal'
    const included = personalSelection ? route.request().postDataJSON() as number[] : undefined
    const items = (!query || item.title.toLowerCase().includes(query.toLowerCase())) && (!included || included.includes(item.id)) ? [item] : []
    return route.fulfill({ json: { personalSelection, items, total: items.length, allTotal: 4, eraPolicy: '1950-classics-v1', page: 1, genres: ['Drama', 'Animation'], decades: [2020] } })
  })
  await page.route('**/api/catalog/item?*', route => route.fulfill({ json: {
    film: { ...fixtures.movie, cast: '', overview: 'Тестовое описание' }, related: [],
  } }))
  await page.goto('/catalog')
  await expect(page.getByRole('heading', { name: fixtures.movie.title, exact: true })).toBeVisible()
})

// Phones keep every catalogue filter behind one button.
async function openFilters(page: Page) {
  const button = page.locator('.workspace-phone-filters')
  if (await button.isVisible() && await button.getAttribute('aria-expanded') === 'false') await button.click()
}

test('switches categories and restores cached movies', async ({ page }) => {
  await expect(page).toHaveTitle('Каталог · Что смотреть будем?')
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
  const flag = page.locator('.workspace-film-tile').getByRole('button', { name: 'Хочу посмотреть', exact: true })
  await expect(flag).toHaveAttribute('aria-pressed', 'false')
  await page.locator('.workspace-film-tile').first().hover()
  await flag.click()
  await expect(flag).toHaveAttribute('aria-pressed', 'true')
  await page.reload()
  await expect(page.locator('.workspace-film-tile').getByRole('button', { name: 'Хочу посмотреть', exact: true })).toHaveAttribute('aria-pressed', 'true')
})

test('navigates to Together and back without losing catalog state', async ({ page }) => {
  await page.getByRole('button', { name: 'Сериалы', exact: true }).click()
  await expect(page.getByRole('heading', { name: fixtures.tv.title })).toBeVisible()
  await page.getByRole('link', { name: 'Вместе', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Вместе', exact: true })).toBeVisible()
  await page.getByRole('link', { name: 'Каталог', exact: true }).click()
  await expect(page.getByRole('heading', { name: fixtures.tv.title })).toBeVisible()
})


test('reveals decoded posters and preserves their layout', async ({ page }) => {
  await page.route('**/api/catalog?*', route => route.fulfill({ json: {
    items: [{ ...fixtures.movie, poster_url: 'https://poster.test/fixture.svg' }],
    total: 1, allTotal: 1, eraPolicy: '1950-classics-v1', page: 1, genres: ['Drama'],
  } }))
  await page.route('https://poster.test/fixture.svg', route => route.fulfill({
    contentType: 'image/svg+xml',
    body: '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="450"><rect width="300" height="450" fill="#c7a574"/></svg>',
  }))
  await page.reload()
  const poster = page.locator('.workspace-poster-image')
  await expect(poster).toHaveAttribute('data-poster-ready', /true|cached/)
  await expect(poster).toHaveCSS('opacity', '1')
  const bounds = await page.locator('.workspace-tile-poster').boundingBox()
  expect(bounds).not.toBeNull()
  expect(Math.abs(bounds!.width / bounds!.height - 2 / 3)).toBeLessThan(.03)
  await page.locator('.workspace-film-tile').first().hover()
  await page.locator('.workspace-film-tile').getByRole('button', { name: 'Хочу посмотреть', exact: true }).click()
  await expect(page.locator('.workspace-watch-status')).toHaveCount(0)
  await expect(page.locator('.workspace-film-tile').getByRole('button', { name: 'Хочу посмотреть', exact: true })).toHaveAttribute('aria-pressed', 'true')
})

test('uses real collection parts before similar films and expands the video surface', async ({ page }) => {
  const sequel = { ...fixtures.movie, id: 201, title: 'Проверочный фильм 2', release_year: 2022 }
  await page.route('**/api/catalog/item?*', route => {
    const id = new URL(route.request().url()).searchParams.get('id')
    return route.fulfill({ json: { film: { ...(id === '201' ? sequel : fixtures.movie), cast: '', overview: 'Тест' }, related: [id === '201' ? fixtures.movie : sequel] } })
  })
  await page.route('**/api/playback?*', route => route.fulfill({ json: { provider: 'test', sources: [{ label: '720p', url: '/fixture.mp4' }] } }))
  // No external stream: a controlled unavailable media file still exercises the
  // player surface and the navigation independently of a third-party provider.
  await page.route('**/fixture.mp4', route => route.fulfill({ status: 404, body: '' }))
  await page.getByRole('button', { name: 'Открыть: ' + fixtures.movie.title }).click()
  const collection = page.locator('.film-card-universe').first()
  await expect(collection).toContainText(sequel.title)
  await expect(collection.locator('ul')).toBeVisible()
  const order = await page.locator('.film-card-universe h3').allTextContents()
  expect(order[0]).toBe('Другие части серии')
  await page.getByRole('button', { name: 'Смотреть', exact: true }).first().click()
  const surface = page.locator('.hive-player-surface')
  await expect(surface.locator('video')).toBeVisible()
  await expect(surface.getByRole('button', { name: /Следующая часть|Предыдущая часть/ })).toHaveCount(0)
  await page.evaluate(() => {
    HTMLElement.prototype.requestFullscreen = () => Promise.reject(new Error('Blocked for fallback test'))
  })
  await surface.getByRole('button', { name: 'Полноэкранный режим', exact: true }).click()
  await expect(surface).toHaveAttribute('data-expanded', 'true')
  const coversViewport = await surface.evaluate(element => {
    const box = element.getBoundingClientRect()
    const video = element.querySelector('video')!.getBoundingClientRect()
    return box.width >= innerWidth - 2 && box.height >= innerHeight - 2 && video.width >= innerWidth - 2 && video.height >= innerHeight - 2
  })
  expect(coversViewport).toBe(true)
  const videoArea = surface.locator('.hive-player-video')
  await videoArea.focus()
  await expect(videoArea).toBeFocused()
  await page.keyboard.press('Space')
  await expect(videoArea).toBeFocused()
  await expect(videoArea).toHaveCSS('outline-style', 'none')
  await page.keyboard.press('Space')
  await expect(videoArea).toHaveCSS('outline-style', 'none')
  // Nothing from the page below may show or take clicks above the picture.
  await expect(page.locator('.film-card-similar-shelf')).not.toContainText('Подбираем')
  expect(await surface.evaluate(element => [.1, .3, .5, .7, .9].every(x => [.1, .3, .5, .7, .95].every(y => element.contains(document.elementFromPoint(innerWidth * x, innerHeight * y)))))).toBe(true)
  await surface.getByRole('button', { name: 'Выйти из полноэкранного режима' }).click()
  await expect(surface).not.toHaveAttribute('data-expanded', 'true')
  await expect(surface.getByRole('button', { name: /Следующая часть|Предыдущая часть/ })).toHaveCount(0)
  await expect(collection).toContainText(sequel.title)
})

test('recovers missing horror franchise from older server and displays release order', async ({ page }) => {
  const films = [
    { ...fixtures.movie, id: 9532, title: 'Пункт назначения', release_year: 2000 },
    { ...fixtures.movie, id: 9358, title: 'Пункт назначения 2', release_year: 2003 },
    { ...fixtures.movie, id: 9286, title: 'Пункт назначения 3', release_year: 2006 },
    { ...fixtures.movie, id: 19912, title: 'Пункт назначения 4', release_year: 2009 },
    { ...fixtures.movie, id: 55779, title: 'Пункт назначения 5', release_year: 2011 },
    { ...fixtures.movie, id: 574475, title: 'Пункт назначения: Узы крови', release_year: 2025 },
  ]
  await page.route('**/api/catalog/item?*', route => route.fulfill({ json: { film: { ...films[5], cast: '' }, related: [] } }))
  await page.route('**/api/catalog/lookup?*', route => {
    const ids = new URL(route.request().url()).searchParams.get('ids')?.split(',').map(Number) ?? []
    return route.fulfill({ json: films.filter(f => ids.includes(f.id)).reverse() })
  })
  await page.goto('/film/574475')
  const rail = page.locator('.film-card-franchise')
  await expect(rail).toBeVisible()
  await expect(rail.locator('li')).toHaveCount(6)
  const labels = await rail.locator('li button > span:not(.film-card-universe-poster)').allTextContents()
  expect(labels).toEqual(films.map(f => f.title))
  await expect(rail.locator('li[data-current]')).toContainText('Узы крови')
})

test('catalog filter popovers dismiss on outside click', async ({ page }) => {
  await openFilters(page)
  const genres = page.locator('.workspace-genre-picker')
  await genres.locator('summary').click()
  await expect(genres).toHaveAttribute('open', '')
  await page.getByRole('heading', { name: 'Каталог', exact: true }).click()
  await expect(genres).not.toHaveAttribute('open', '')
  const filters = page.locator('.workspace-catalog-extra')
  await filters.locator('summary').click()
  await expect(filters).toHaveAttribute('open', '')
  await page.getByRole('heading', { name: 'Каталог', exact: true }).click()
  await expect(filters).not.toHaveAttribute('open', '')
  await expect(page.getByRole('button', { name: 'Рейтинг 8+', exact: true })).toHaveCount(0)
})


test('library action displays a non-blocking confirmation', async ({page}) => {
  await page.locator('.workspace-film-tile').first().hover()
  await page.locator('.workspace-film-tile').getByRole('button',{name:'Хочу посмотреть',exact:true}).click()
  await expect(page.locator('.workspace-toast')).toContainText('Добавлено')
  await expect(page.locator('.workspace-film-tile').getByRole('button',{name:'Хочу посмотреть',exact:true})).toHaveAttribute('aria-pressed','true')
})


test('catalog search and dropdown use the same cinema control colors',async({page})=>{
  await openFilters(page)
  const search=page.locator('.workspace-search').first(),sort=page.getByRole('combobox',{name:'Сортировка',exact:true})
  const bg=await search.evaluate(el=>getComputedStyle(el).backgroundColor)
  await expect(sort).toHaveCSS('background-color',bg)
  await sort.click()
  await expect(page.getByRole('option',{name:'Актуальное',exact:true})).toBeVisible()
  await expect(page.locator('.cinema-select-menu')).toHaveCSS('background-color',await page.evaluate(()=>{const el=document.createElement('span');el.style.backgroundColor='var(--cinema-surface)';document.body.append(el);const color=getComputedStyle(el).backgroundColor;el.remove();return color}))
  await page.keyboard.press('Escape')
})


test('catalog hides quick filter shortcuts and desktop poster status overlays at rest', async ({page}) => {
  await openFilters(page)
  const panel = page.locator('.catalog-control-panel')
  await expect(panel.getByRole('button',{name:'Новинки',exact:true})).toHaveCount(0)
  await expect(panel.getByRole('button',{name:'Не смотрел',exact:true})).toHaveCount(0)
  await expect(panel.getByRole('button',{name:'Хочу посмотреть',exact:true})).toHaveCount(1)
  await expect(panel.getByRole('button',{name:'Любимое',exact:true})).toHaveCount(1)
  const tile = page.locator('.workspace-film-tile').first()
  const actions = tile.locator('.workspace-tile-actions')
  const desktop = await page.evaluate(()=>matchMedia('(hover:hover) and (pointer:fine)').matches)
  if (!desktop) { await expect(actions).toHaveCSS('opacity','1'); return }
  await page.getByRole('heading',{name:'Каталог',exact:true}).hover()
  await expect(actions).toHaveCSS('opacity','0')
  await tile.hover()
  await expect(actions).toHaveCSS('opacity','1')
  const watchlist = tile.getByRole('button',{name:'Хочу посмотреть',exact:true})
  const watched = tile.getByRole('button',{name:'Просмотрено',exact:true})
  await watchlist.click()
  await expect(watchlist).toHaveAttribute('aria-pressed','true')
  await page.getByRole('heading',{name:'Каталог',exact:true}).hover()
  await expect(actions).toHaveCSS('opacity','0')
  await tile.hover()
  await expect(actions).toHaveCSS('opacity','1')
  await watched.click()
  await expect(watched).toHaveAttribute('aria-pressed','true')
  await page.getByRole('heading',{name:'Каталог',exact:true}).hover()
  await expect(actions).toHaveCSS('opacity','0')
})


test('personal catalog shortcuts toggle saved works and preserve category',async({page})=>{
  await openFilters(page)
  const panel=page.locator('.catalog-control-panel')
  const watchlist=panel.getByRole('button',{name:'Хочу посмотреть',exact:true})
  const favorite=panel.getByRole('button',{name:'Любимое',exact:true})
  await watchlist.click()
  await expect(watchlist).toHaveAttribute('aria-pressed','true')
  await expect(page.getByRole('heading',{name:'Ничего не нашлось'})).toBeVisible()
  await watchlist.click()
  const tile=page.locator('.workspace-film-tile').first()
  await tile.hover()
  await tile.getByRole('button',{name:'Хочу посмотреть',exact:true}).click()
  await watchlist.click()
  await expect(tile).toBeVisible()
  await expect(watchlist).toHaveAttribute('aria-pressed','true')
  await favorite.click()
  await expect(watchlist).toHaveAttribute('aria-pressed','false')
  await expect(favorite).toHaveAttribute('aria-pressed','true')
  await expect(page.getByRole('heading',{name:'Ничего не нашлось'})).toBeVisible()
  await favorite.click()
  await expect(tile).toBeVisible()
})


test('animation-only genres, childhood and studio filters stay in the cartoon category',async({page})=>{
  await openFilters(page)
  await page.getByRole('button',{name:'Мультфильмы',exact:true}).click()
  await expect(page.getByRole('heading',{name:fixtures.cartoon.title})).toBeVisible()
  const panel=page.locator('.catalog-control-panel')
  await panel.locator('.workspace-genre-picker summary').click()
  const childhood=panel.getByRole('button',{name:'Мультфильмы детства',exact:true})
  await expect(childhood).toBeVisible()
  await childhood.click()
  await expect(childhood).toHaveAttribute('aria-pressed','true')
  await expect(page).toHaveURL(/genres=cg-childhood/)
  await panel.getByRole('combobox',{name:'Студии мультфильмов'}).click()
  await page.getByRole('option',{name:'Pixar',exact:true}).click()
  await expect(page).toHaveURL(/cartoonStudio=pixar/)
  await page.getByRole('button',{name:'Фильмы',exact:true}).click()
  await expect(childhood).toHaveCount(0)
  await expect(page).not.toHaveURL(/cartoonStudio|cartoonChildhood|cg-childhood/)
})

test('small phone layouts keep filters and pages inside the viewport', async ({page})=>{
  for(const width of [320,360,430]){
    await page.setViewportSize({width,height:740})
    await page.goto('/catalog')
    await page.getByRole('button',{name:'Мультфильмы',exact:true}).click()
    await expect(page.getByRole('heading',{name:fixtures.cartoon.title})).toBeVisible()
    const panel=page.locator('.catalog-control-panel')
    await openFilters(page)
    for(const selector of ['.workspace-kind-tabs','.workspace-search','.workspace-quick-filters']){
      const rect=await panel.locator(selector).boundingBox()
      expect(rect).not.toBeNull()
      expect(rect!.x).toBeGreaterThanOrEqual(-1)
      expect(rect!.x+rect!.width).toBeLessThanOrEqual(width+1)
    }
    await panel.locator('.workspace-genre-picker summary').click()
    await expect(panel.getByRole('button',{name:'Мультфильмы детства',exact:true})).toBeVisible()
    const genreRect=await panel.locator('.workspace-genre-options').boundingBox()
    expect(genreRect!.x).toBeGreaterThanOrEqual(-1)
    expect(genreRect!.x+genreRect!.width).toBeLessThanOrEqual(width+1)
    await panel.getByRole('button',{name:'Мультфильмы детства',exact:true}).click()
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2)).toBe(true)
    await page.goto('/film/101')
    await expect(page.getByRole('heading',{name:fixtures.movie.title,exact:true})).toBeVisible()
    expect(await page.locator('.film-card-scroll').evaluate(el=>el.scrollWidth<=el.clientWidth+2)).toBe(true)
    await page.goto('/together')
    await expect(page.getByRole('heading',{name:'Вместе',exact:true})).toBeVisible()
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2)).toBe(true)
  }
})

test('shares the episode list and makes the viewing area usable without starting video',async({page})=>{
  let requests=0
  await page.route('https://**',route=>route.abort())
  await page.route('**/api/playback**',route=>route.abort())
  await page.route('**/api/catalog/item?*',route=>route.fulfill({json:{film:{...fixtures.tv,tmdb_type:'tv',cast:'',overview:'Проверочное описание',tmdb_seasons:'[[1,3],[2,2]]'},related:[]}}))
  await page.route('**/api/catalog/episodes?*',route=>{requests++;return route.fulfill({json:[{season:1,episode:1,airdate:'2021-01-01'},{season:1,episode:2,airdate:'2021-01-08'},{season:1,episode:3,airdate:'2021-01-15'},{season:2,episode:1,airdate:'2022-01-01'},{season:2,episode:2,airdate:'2022-01-08'}]})})
  await page.goto('/film/102')
  await expect(page.getByRole('heading',{name:fixtures.tv.title,exact:true})).toBeVisible()
  await expect(page.getByText('Отметить последнюю просмотренную серию')).toBeVisible()
  await expect(page.getByRole('button',{name:'Смотреть серию',exact:true})).toBeVisible()
  await expect.poll(()=>requests).toBe(1)
  await page.getByText('Отметить последнюю просмотренную серию').click()
  await expect(page.getByRole('button',{name:'Сохранить прогресс'})).toBeVisible()
  const geometry=await page.evaluate(()=>({viewport:innerWidth,overflow:document.documentElement.scrollWidth>innerWidth+2,player:document.querySelector('.film-card-page-player')!.getBoundingClientRect().width,heading:document.querySelector('.film-card-heading')!.getBoundingClientRect().width}))
  expect(geometry.overflow).toBe(false)
  if(geometry.viewport>=1000)expect(geometry.player).toBeGreaterThan(geometry.heading+100)
  expect(requests).toBe(1)
})

test('settings use compact tabs and preserve the original options',async({page})=>{
  await page.getByRole('button',{name:'Настройки',exact:true}).click()
  const dialog=page.getByRole('dialog',{name:'Настройки'})
  await expect(dialog.getByRole('combobox',{name:'Качество по умолчанию'})).toBeVisible()
  await expect(dialog.getByRole('combobox',{name:'Качество по умолчанию'}).locator('option[value="2160"]')).toBeAttached()
  await dialog.getByRole('button',{name:'Оформление',exact:true}).click()
  await expect(dialog.getByRole('combobox',{name:'Тема'})).toBeVisible()
  await expect(dialog.getByRole('combobox',{name:'Качество по умолчанию'})).not.toBeVisible()
  await dialog.getByRole('button',{name:'Диагностика',exact:true}).click()
  await expect(dialog.getByRole('button',{name:'Обновить диагностику плеера'})).toBeVisible()
  await dialog.getByRole('button',{name:'Улей',exact:true}).click()
  await expect(dialog.getByRole('combobox',{name:'Качество графики'})).toBeVisible()
})

// Regression for the compact series player: the controls must win actual hit
// testing over episode arrows, and native fullscreen must not hide framing.
test('mobile framing stays available with an adjacent episode and native fullscreen fallback',async({page})=>{
  await page.setViewportSize({width:320,height:568})
  await page.evaluate(()=>{const s=JSON.parse(localStorage.getItem('settings')??'{}');localStorage.setItem('settings',JSON.stringify({...s,version:1,playbackFill:true}))})
  await page.route('**/api/catalog/item?*',route=>route.fulfill({json:{film:{...fixtures.tv,tmdb_type:'tv',tmdb_seasons:'[[1,4]]'},related:[]}}))
  await page.route('**/api/catalog/episodes?*',route=>route.fulfill({json:[1,2,3,4].map(episode=>({season:1,episode,name:'Fixture'}))}))
  await page.route('**/api/playback?*',route=>route.fulfill({json:{provider:'test',sources:[{label:'720p',url:'/framing-fixture.mp4'}]}}))
  await page.route('**/framing-fixture.mp4',route=>route.fulfill({status:404,body:''}))
  await page.goto('/film/102')
  await page.locator('.film-card-playback-controls button[type=submit]').click()
  const surface=page.locator('.hive-player-surface'),video=surface.locator('video'),framing=surface.getByRole('button',{name:'Кадрирование'})
  await expect(video).toBeVisible();await expect(video).toHaveCSS('object-fit','contain');await expect(framing).toHaveAttribute('aria-pressed','false')
  await expect(surface.getByRole('button',{name:/Следующая серия/})).toBeVisible()
  await surface.scrollIntoViewIfNeeded();await framing.click();await expect(video).toHaveCSS('object-fit','cover');await framing.click();await expect(video).toHaveCSS('object-fit','contain')
  await page.evaluate(()=>{HTMLElement.prototype.requestFullscreen=()=>Promise.reject(new Error('Fixture'));Object.defineProperty(HTMLVideoElement.prototype,'webkitEnterFullscreen',{configurable:true,value:()=>{throw Error('Custom mobile controls should remain available')}})})
  await surface.getByRole('button',{name:'Полноэкранный режим',exact:true}).click();await expect(surface).toHaveAttribute('data-expanded','true');await framing.click();await expect(video).toHaveCSS('object-fit','cover');await framing.click();await expect(video).toHaveCSS('object-fit','contain')
  const box=await surface.boundingBox();expect(box?.width).toBeCloseTo(320,0);expect(box?.height).toBeCloseTo(568,0)
  await surface.getByRole('button',{name:'Выйти из полноэкранного режима'}).click();await expect(surface).not.toHaveAttribute('data-expanded','true')
})

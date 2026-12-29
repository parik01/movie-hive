import { expect,test,type Page } from '@playwright/test'
import { defaultRoomSettings,type ChoiceState } from '../choice-games'

const day='2026-12-24'
const fixtureFilms=Array.from({length:12},(_,i)=>({id:9000000+i,title:'Тестовый тайтл '+i,kind:i>=8?'tv':'movie',tmdb_type:i>=8?'tv':'movie',release_year:2020,genres:'Drama',overview:'Тестовая история',vote_average:8,runtime:110,poster_url:'/test-poster.svg',...(i>=8&&{tmdb_seasons:'[[1,12],[2,12]]'})}))
const library={version:1,films:Object.fromEntries(fixtureFilms.map((f,i)=>[f.id,{details:f,favorite:i<8,watched:i<6,watchedAt:i<6?Date.now()-i*86400000:undefined,watchlist:i>=6,rating:i<6?4:undefined,review:i===0?'Тестовая рецензия':undefined,...(i>=8?{progress:{season:2,episode:10},progressUpdatedAt:Date.now(),playback:{'2:11':{time:310,duration:1200,completed:false,updatedAt:Date.now()}}}:i===7?{playback:{movie:{time:420,duration:2400,completed:false,updatedAt:Date.now()}}}:{})}])),
  collections:[{id:'one',name:'Кино на вечер',films:[9000000,9000001]}],earnedTickets:['first-session'],ticketDates:{'first-session':1234},featuredTicket:'first-session',togetherResults:{}}
const episodes=Array.from({length:24},(_,i)=>({season:i<12?1:2,episode:i%12+1,airdate:'2020-01-01'}))
const state:ChoiceState={code:'AB12CD34',practice:false,local:false,seat:1,settings:defaultRoomSettings,mode:'vote',players:2,revision:1,phase:'vote',mine:true,submitted:false,step:0,voteRound:1,filters:[],options:[{key:0,film:fixtureFilms[0]}],readyAgain:0,requestedAgain:false,canVeto:false}
async function routes(page:Page){
  await page.route('https://**',r=>r.abort())
  await page.route('**/test-poster.svg',r=>r.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="160" height="240"><rect width="160" height="240" fill="#655246"/><circle cx="80" cy="85" r="52" fill="#cba879"/></svg>'}))
  await page.route('**/api/catalog?*',r=>r.fulfill({json:{items:fixtureFilms,total:fixtureFilms.length,allTotal:fixtureFilms.length,page:1,genres:['Drama'],decades:[2020]}}))
  await page.route('**/api/catalog/lookup?*',r=>r.fulfill({json:fixtureFilms}))
  await page.route('**/api/catalog/episodes?*',r=>r.fulfill({json:episodes}))
  await page.route('**/api/catalog/series?*',r=>r.fulfill({json:[]}))
  await page.route('**/api/catalog/game-pool?*',r=>r.fulfill({json:fixtureFilms}))
  await page.route('**/api/playback?*',r=>r.abort())
}
async function syntheticProfile(page:Page){
  await routes(page);await page.goto('/profile')
  await page.evaluate(async data=>{
    const accountPath='/app/store/account-state.ts',libraryPath='/app/store/library.ts'
    localStorage.setItem('movie-hive-library-v1:fixture-user',JSON.stringify(data))
    const {useLibrary}=await import(libraryPath),{useAccount}=await import(accountPath)
    useLibrary.getState().selectOwner('fixture-user');useAccount.setState({userId:'fixture-user',ready:true})
  },library)
  await expect(page.getByRole('heading',{name:'Мой профиль',exact:true})).toBeVisible()
}
async function noOverflow(page:Page){
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2)).toBe(true)
  expect(await page.evaluate(()=>{const e=document.querySelector('.workspace-content');return !e|| e.scrollWidth<=e.clientWidth+2})).toBe(true)
}

test('profile has five top-level sections, preserves the header and puts continuation first',async({page},testInfo)=>{
  await syntheticProfile(page)
  const nav=page.getByRole('group',{name:'Разделы профиля',exact:true})
  await expect(nav.getByRole('button')).toHaveCount(5)
  // Phones keep the header short: the ticket lives in "Достижения".
  await expect(page.locator('.profile-header-ticket')).toBeVisible({visible:page.viewportSize()!.width>700})
  await expect(page.locator('.profile-recent')).toBeVisible()
  await expect(page.locator('.profile-favorite-shelf')).toBeVisible()
  await expect(page.getByRole('heading',{name:'Продолжить просмотр',exact:true})).toBeVisible()
  expect(await page.evaluate(()=>document.querySelector('.profile-continue')!.compareDocumentPosition(document.querySelector('.profile-favorite-shelf')!) & Node.DOCUMENT_POSITION_FOLLOWING)).toBeTruthy()
  await noOverflow(page)
  if(process.env.MH_CAPTURE_REVIEW)await page.screenshot({path:testInfo.outputPath('profile.png')})
  const header=page.locator('.profile-diary-header')
  await nav.getByRole('button',{name:'Библиотека'}).click()
  const sub=page.getByRole('group',{name:'Разделы библиотеки',exact:true})
  await expect(sub.getByRole('button')).toHaveCount(6)
  await sub.getByRole('button',{name:'Любимое',exact:true}).click()
  await expect(sub.getByRole('button',{name:'Любимое',exact:true})).toHaveAttribute('aria-pressed','true')
  await sub.getByRole('button',{name:'Прогресс',exact:true}).click()
  await expect(page.getByRole('heading',{name:'Прогресс просмотра'})).toBeVisible()
  await expect(nav.getByRole('button',{name:'Библиотека'})).toHaveAttribute('aria-pressed','true')
  await nav.getByRole('button',{name:'Коллекции'}).click()
  await expect(page.getByRole('button',{name:/Открыть коллекцию «Кино на вечер»/})).toBeVisible()
  await nav.getByRole('button',{name:/Достижения/}).click()
  const album=page.getByRole('region',{name:'Общий прогресс билетов'})
  await expect(album).toContainText('1 из 40')
  await expect(page.locator('.first-session-display')).toHaveCount(40)
  if(process.env.MH_CAPTURE_REVIEW)await page.screenshot({path:testInfo.outputPath('achievements.png')})
  await album.getByRole('button',{name:/Получено ·/}).click()
  await expect(page.locator('.first-session-display')).toHaveCount(1)
  await noOverflow(page)
  await nav.getByRole('button',{name:'Статистика'}).click()
  await expect(page.getByRole('heading',{name:'Статистика вкуса'})).toBeVisible()
  await expect(header).toBeVisible()
  await noOverflow(page)
})

test('games have nine choices, select format before settings and recover a room using its code',async({page},testInfo)=>{
  await routes(page)
  let joined=false,offline=false,polls=0
  await page.route('**/api/choice-room?*',async r=>{
    const q=new URL(r.request().url()).searchParams
    if(q.get('info')==='1')return r.fulfill({json:{mode:'vote',settings:defaultRoomSettings}})
    if(q.get('action')==='join'){joined=true;return r.fulfill({json:state})}
    if(!joined)return r.fulfill({status:404,json:{error:'Не в комнате'}})
    polls++
    if(offline)return r.fulfill({status:503,json:{error:'Временно недоступно'}})
    return r.fulfill({json:state})
  })
  await page.goto('/together')
  await expect(page.locator('.together-card')).toHaveCount(9)
  await expect(page.locator('.together-card-featured')).toHaveCount(1)
  if(process.env.MH_CAPTURE_REVIEW)await page.screenshot({path:testInfo.outputPath('games.png')})
  await noOverflow(page)
  await page.getByRole('button',{name:/Кино на двоих/}).click()
  await expect(page.getByRole('group',{name:'Как будем играть?'})).toBeVisible()
  await expect(page.getByRole('combobox',{name:'Тайтлы'})).toHaveCount(0)
  await page.getByRole('button',{name:/На одном экране/}).click()
  await expect(page.getByRole('combobox',{name:'Игроки'})).toHaveCount(0)
  await expect(page.getByRole('combobox',{name:'Просмотры'})).toBeVisible()
  await expect(page.getByRole('button',{name:'Начать игру',exact:true})).toBeVisible()
  if(process.env.MH_CAPTURE_REVIEW)await page.screenshot({path:testInfo.outputPath('lobby.png')})
  await noOverflow(page)
  await page.getByRole('button',{name:'К списку игр'}).click()
  await page.getByRole('textbox',{name:'Код комнаты'}).fill('ab12cd34')
  await page.getByRole('button',{name:'Найти комнату'}).click()
  await page.getByRole('button',{name:'Войти в комнату'}).click()
  await expect(page.locator('.choice-room-code')).toContainText('AB12CD34')
  offline=true
  await expect(page.getByRole('button',{name:'Подключиться сейчас'})).toBeVisible({timeout:15000})
  offline=false
  await page.getByRole('button',{name:'Подключиться сейчас'}).click()
  await expect(page.getByRole('button',{name:'Подключиться сейчас'})).toHaveCount(0,{timeout:10000})
  expect(polls).toBeGreaterThan(1)
  await page.getByRole('button',{name:'К списку игр'}).click()
  await expect(page.getByRole('button',{name:/Продолжить игру · Кино на двоих/})).toBeVisible()
  await page.getByRole('button',{name:/Продолжить игру · Кино на двоих/}).click()
  await expect(page.locator('.choice-room-code')).toContainText('AB12CD34')
  await noOverflow(page)
})

test('catalog and film card stay within the screen without starting playback',async({page})=>{
  await routes(page)
  await page.route('**/api/catalog/item?*',r=>r.fulfill({json:{film:{...fixtureFilms[0],cast:'Актёр',overview:'Тестовое описание'},related:[]}}))
  await page.goto('/catalog')
  await expect(page.getByRole('button',{name:'Открыть: Тестовый тайтл 0',exact:true})).toBeVisible()
  await noOverflow(page)
  await page.getByRole('button',{name:'Открыть: Тестовый тайтл 0',exact:true}).click()
  await expect(page.getByRole('heading',{name:'Тестовый тайтл 0',exact:true})).toBeVisible()
  await noOverflow(page)
  await page.getByRole('link',{name:/Открыть каталог/}).click()
  await page.getByRole('button',{name:'Настройки',exact:true}).click()
  await expect(page.getByRole('dialog',{name:'Настройки'})).toBeVisible()
  await noOverflow(page)
})

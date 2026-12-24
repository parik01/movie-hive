import { defineConfig,devices } from '@playwright/test'
// The device's physical screen is 1080 x 2340. Android screen-density and
// browser chrome change the CSS viewport; cover both 384 and 360 widths.
export default defineConfig({
  testDir:'./playwright-tests',testMatch:'profile-games.spec.ts',reporter:'list',workers:2,retries:0,
  use:{baseURL:'http://127.0.0.1:4180',trace:'retain-on-failure'},
  projects:[
    {name:'desktop',use:{...devices['Desktop Chrome'],viewport:{width:1440,height:1000}}},
    {name:'galaxy-a35-384',use:{...devices['Pixel 5'],viewport:{width:384,height:832},screen:{width:384,height:832},deviceScaleFactor:2.8125}},
    {name:'galaxy-a35-360',use:{...devices['Pixel 5'],viewport:{width:360,height:780},screen:{width:360,height:780},deviceScaleFactor:3}},
    {name:'galaxy-a35-landscape',use:{...devices['Pixel 5'],viewport:{width:832,height:384},screen:{width:832,height:384},deviceScaleFactor:2.8125}},
  ],
  webServer:{command:'npm run dev -- --host 127.0.0.1 --port 4180 --strictPort',url:'http://127.0.0.1:4180',reuseExistingServer:false,timeout:60000}
})

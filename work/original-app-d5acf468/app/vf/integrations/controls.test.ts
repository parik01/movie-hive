import { beforeEach, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({ getState: vi.fn(), getCellFilm: vi.fn() }))
vi.mock('../../store', () => ({ store: { getState: mocks.getState } }))
vi.mock('../utils', () => ({ getCellFilm: mocks.getCellFilm }))
import { handleControls } from './controls'

beforeEach(() => vi.clearAllMocks())

it('keeps the latest focused film when earlier metadata arrives last', async () => {
  const listeners = new Map<string, (event: unknown) => Promise<void>>()
  const setFilm = vi.fn()
  mocks.getState.mockReturnValue({
    setFilm, filmBatches: new Map(), mode: 0,
    configUniforms: { main: new Map(), transitioning: new Map() },
    voroforce: { controls: { listen: (name: string, listener: (event: unknown) => Promise<void>) => listeners.set(name, listener) } },
  })
  let resolveOld!: (film: unknown) => void
  const oldFilm = { title: 'Previous neighbour' }
  const currentFilm = { title: 'Current poster' }
  mocks.getCellFilm.mockReturnValueOnce(new Promise(resolve => { resolveOld = resolve }))
    .mockResolvedValueOnce(currentFilm)
  handleControls()
  const oldRequest = listeners.get('focused')!({ cell: { index: 1 } })
  expect(setFilm).toHaveBeenLastCalledWith(undefined)
  await listeners.get('focused')!({ cell: { index: 2 } })
  expect(setFilm).toHaveBeenLastCalledWith(currentFilm)
  resolveOld(oldFilm)
  await oldRequest
  expect(setFilm).toHaveBeenLastCalledWith(currentFilm)
  expect(setFilm).not.toHaveBeenCalledWith(oldFilm)
})

it('does not replace a selected film with a later neighbour focus', async () => {
  const listeners = new Map<string, (event: unknown) => Promise<void>>()
  const setFilm = vi.fn()
  mocks.getState.mockReturnValue({
    setFilm, filmBatches:new Map(), mode:0, configUniforms:{main:new Map(),transitioning:new Map()},
    voroforce:{controls:{listen:(name:string, listener:(event:unknown)=>Promise<void>)=>listeners.set(name,listener)}},
  })
  let finish!: (film: unknown)=>void
  const selected={index:1,subgrid:0,subgridIndex:1}
  const neighbour={index:2,subgrid:0,subgridIndex:2}
  const film={title:'Selected'}
  mocks.getCellFilm.mockReturnValueOnce(new Promise(resolve=>{finish=resolve}))
  handleControls()
  const focus=listeners.get('focused')!({cell:selected})
  const click=listeners.get('selected')!({cell:selected})
  await listeners.get('focused')!({cell:neighbour})
  expect(mocks.getCellFilm).toHaveBeenCalledTimes(1)
  finish(film)
  await Promise.all([focus,click])
  expect(setFilm).toHaveBeenLastCalledWith(film)
  mocks.getCellFilm.mockResolvedValueOnce({title:'Neighbour'})
  await listeners.get('selected')!({cell:undefined})
  expect(setFilm).toHaveBeenLastCalledWith({title:'Neighbour'})
})

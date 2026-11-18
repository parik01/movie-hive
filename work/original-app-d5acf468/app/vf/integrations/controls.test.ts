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

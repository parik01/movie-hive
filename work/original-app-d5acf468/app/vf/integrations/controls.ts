import { mergeConfigs } from '√'
import { store } from '../../store'
import { VOROFORCE_MODE } from '../consts'
import type { VoroforceCell, VoroforceInstance } from '../types'
import { getCellFilm } from '../utils'
import { warmHiveMetadata } from '../utils/films'

export const handleControls = () => {
  const {
    setFilm,
    setFilmLoadState,
    voroforce,
    filmBatches,
    configUniforms: {
      main: mainUniforms,
      transitioning: transitioningUniforms,
    },
    mode,
  } = store.getState()

  if (!voroforce?.controls) return

  const { controls } = voroforce
  warmHiveMetadata(filmBatches)
  let filmRequest = 0
  let selectedCell: VoroforceCell | undefined
  let focusedCell: VoroforceCell | undefined
  let currentKey: string | undefined
  let pending: Promise<void> | undefined
  let loaded = false
  const keyOf = (cell: VoroforceCell) => cell.subgrid + ':' + cell.subgridIndex + ':' + cell.index
  const updateFilm = (cell?: VoroforceCell, selected = false): Promise<void> => {
    const key = cell && keyOf(cell)
    if (key !== undefined && key === currentKey && (pending || loaded)) return pending ?? Promise.resolve()
    const request = ++filmRequest
    currentKey = key
    loaded = false
    pending = undefined
    setFilmLoadState(false)
    // A cached focus is retained when it becomes selected, rather than flashing an empty card.
    const cached = cell && filmBatches.get(cell.subgrid)?.[cell.subgridIndex]
    if (!cached) setFilm(undefined)
    if (!cell) return Promise.resolve()
    const task = getCellFilm(cell, filmBatches, selected).then(film => {
      if (request === filmRequest) {
        loaded = !!film; setFilm(film)
        if (!film) setFilmLoadState(true, () => { void updateFilm(selectedCell ?? focusedCell, !!selectedCell) })
      }
    }).finally(() => { if (request === filmRequest) pending = undefined })
    pending = task
    return task
  }

  controls.listen('focused', (async ({ cell }: { cell: VoroforceCell }) => {
    focusedCell = cell
    if (!selectedCell) await updateFilm(cell)
  }) as unknown as EventListener)

  controls.listen('selected', (async ({ cell }: { cell?: VoroforceCell }) => {
    selectedCell = cell
    await updateFilm(cell ?? focusedCell, !!cell)
  }) as unknown as EventListener)

  controls.listen('pointerFrozenChange', (async ({
    frozen,
  }: { frozen: boolean }) => {
    const uniformKey = 'fUnweightedEffectMod'
    const uniform = mainUniforms.get(uniformKey)
    if (!uniform) return
    const value =
      [VOROFORCE_MODE.preview, VOROFORCE_MODE.select].includes(mode) && frozen
        ? 1
        : 0
    if (transitioningUniforms && uniform.transition) {
      if (uniform.value !== value) {
        uniform.targetValue = value
        if (!transitioningUniforms.has(uniformKey)) {
          transitioningUniforms.set(uniformKey, uniform)
        }
      }
    } else {
      uniform.value = value
    }
  }) as unknown as EventListener)
}

export const updateControlsByMode = (
  controls: VoroforceInstance['controls'],
  mode: VOROFORCE_MODE,
  controlsConfig: VoroforceInstance['config']['controls'],
) => {
  controls.updateConfig(
    mergeConfigs(controlsConfig.default, controlsConfig.modes?.[mode]),
  )
}

import type { VisibilityChangeEvent } from '√'
import { store } from '../../store'
import { useWorkspace } from '../../store/workspace'
import { getPersistentSettings, reduceMotionEnabled } from '../../utils/settings'
import { VOROFORCE_MODE } from '../consts'
import { createAdaptiveResolution } from '../utils/adaptive-resolution'
import { handleTransitioningUniforms, initPerformanceMonitor } from '../utils'

export const handleTicker = () => {
  const {
    voroforce,
    configUniforms: { transitioning: transitioningUniforms },
  } = store.getState()

  if (!voroforce) return

  const performanceMonitor = initPerformanceMonitor()
  const automatic = getPersistentSettings().hiveGraphics === 'auto' && !reduceMotionEnabled()
  const maxRatio = voroforce.display.renderer.getPixelRatio()
  const adaptive = automatic && maxRatio > 1 ? createAdaptiveResolution(maxRatio) : undefined
  let pendingRatio: number | undefined
  store.setState({
    performanceMonitor,
  })

  voroforce.ticker.listen('tick', (() => {
    handleTransitioningUniforms(transitioningUniforms)
    const averages = performanceMonitor.averages
    performanceMonitor.onTick()
    if (!adaptive) return
    const active = store.getState()
    if (!active.voroforceMediaPreloaded || active.mode !== VOROFORCE_MODE.preview
      || useWorkspace.getState().page !== 'hive' || document.hidden) {
      adaptive.reset()
      return
    }
    if (averages !== performanceMonitor.averages && averages.length === 10) {
      const fps = averages.reduce((sum, value) => sum + value, 0) / averages.length
      pendingRatio = adaptive.sample(fps, performance.now()) ?? pendingRatio
    }
    if (pendingRatio !== undefined && voroforce.setRenderPixelRatio(pendingRatio)) pendingRatio = undefined
  }) as unknown as EventListener)

  voroforce.listen('visibilityChange', ((e: VisibilityChangeEvent) => {
    performanceMonitor.onVisibilityChange(e.visible)
    if (!e.visible) adaptive?.reset()
  }) as unknown as EventListener)
}

import { CustomEventTarget } from '../../../utils/custom-event-target'
import { TickEvent } from './utils'

export class AutoTicker extends CustomEventTarget {
  constructor(fpsGraph, fpsCap = 60) {
    super()
    this.fpsGraph = fpsGraph
    this.elapsed = 0
    this.delta = 16
    this.tick = this.tick.bind(this)

    this.fpsCap = fpsCap
    this.frameInterval = 1000 / this.fpsCap // milliseconds per frame
    this.current = this.initialFrameTime = this.lastFrameTime = 0
  }

  init() {
    this.current =
      this.initialFrameTime =
      this.lastFrameTime =
        performance.now()
  }

  start() {
    if (this.killed || this.frozen) return
    if (this.running) return
    this.running = true
    this.init()
    this.frameId = requestAnimationFrame(this.tick)
  }

  stop() {
    this.running = false
    if (this.frameId !== undefined) cancelAnimationFrame(this.frameId)
    this.frameId = undefined
  }

  kill() {
    this.stop()
    this.killed = true
  }

  tick() {
    this.frameId = undefined
    if (!this.running) return
    this.fpsGraph?.end()
    this.fpsGraph?.begin()

    this.frameId = requestAnimationFrame(this.tick)

    // update metrics
    const currentTime = performance.now()
    this.delta = currentTime - this.current

    // Only execute if enough time has passed for our target FPS
    // if (elapsedSinceLastFrame >= this.frameInterval) {
    if (this.delta >= this.frameInterval) {
      // this.fpsGraph?.begin()

      this.current = currentTime - (this.delta % this.frameInterval)
      this.elapsed = this.current - this.initialFrameTime

      // Adjust lastFrameTime to maintain consistent timing
      // This prevents time drift by accounting for actual elapsed time
      // this.lastFrameTime =
      //   currentTime - (elapsedSinceLastFrame % this.frameInterval)

      // trigger event
      this.dispatchEvent(
        new TickEvent({
          delta: this.delta,
          current: this.current,
          elapsed: this.elapsed,
        }),
      )

      // this.fpsGraph?.end()
    }
  }

  freeze() {
    this.frozen = true
    this.stop()
  }

  unfreeze(resume = true) {
    this.frozen = false
    if (resume) this.start()
  }

  dispose() {
    this.kill()
  }
}

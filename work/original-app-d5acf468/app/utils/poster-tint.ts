import { useEffect, useState } from 'react'

const tints = new Map<string, string>()

/** Main colour of a picture: averages the pixels, giving vivid ones more weight. */
export function tintOfPixels(data: ArrayLike<number>) {
  let red = 0, green = 0, blue = 0, weight = 0
  for (let index = 0; index + 3 < data.length; index += 4) {
    const [r, g, b] = [data[index], data[index + 1], data[index + 2]]
    const high = Math.max(r, g, b), low = Math.min(r, g, b)
    if (high < 28 || low > 235) continue
    const share = ((high - low) / high) ** 2 + .02
    red += r * share; green += g * share; blue += b * share; weight += share
  }
  if (!weight) return ''
  return `rgb(${Math.round(red / weight)} ${Math.round(green / weight)} ${Math.round(blue / weight)})`
}

export function usePosterTint(source: string) {
  const [tint, setTint] = useState(() => tints.get(source) ?? '')
  useEffect(() => {
    const known = tints.get(source)
    setTint(known ?? '')
    if (known !== undefined || !source) return
    let stopped = false
    const image = new Image()
    image.crossOrigin = 'anonymous'
    image.onload = () => {
      try {
        const canvas = document.createElement('canvas')
        canvas.width = 24; canvas.height = 36
        const context = canvas.getContext('2d', { willReadFrequently: true })
        if (!context) return
        context.drawImage(image, 0, 0, 24, 36)
        const value = tintOfPixels(context.getImageData(0, 0, 24, 36).data)
        if (tints.size > 200) tints.clear()
        tints.set(source, value)
        if (!stopped) setTint(value)
      } catch { /* The picture does not allow reading: keep the plain background. */ }
    }
    image.src = source
    return () => { stopped = true; image.onload = null }
  }, [source])
  return tint
}

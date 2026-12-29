import * as Dialog from '@radix-ui/react-dialog'
import { useEffect, useRef, useState } from 'react'
import { Download, Link2, Share2, X } from 'lucide-react'
import { siteName } from '@/utils/page-meta'

export interface ShareCardFilm { id: number; title: string; year?: number | string; kind: string; poster: string; tint: string; rating?: number; review?: string }
const WIDTH = 1080
const HEIGHT = 1350

/** Splits text into lines of the canvas width; the last allowed line ends with an ellipsis. */
export function wrapLines(text: string, limit: number, lines: number, measure: (value: string) => number) {
  const result: string[] = []
  const words = text.trim().split(/\s+/)
  while (words.length && result.length < lines) {
    let line = words.shift()!
    while (words.length && measure(`${line} ${words[0]}`) <= limit) line += ` ${words.shift()}`
    result.push(line)
  }
  if (words.length) {
    let last = result.pop()!
    while (last && measure(last + '…') > limit) last = last.slice(0, -1)
    result.push(last.replace(/[\s.,;:—-]+$/u, '') + '…')
  }
  return result
}

function drawStar(context: CanvasRenderingContext2D, x: number, y: number, size: number) {
  context.beginPath()
  for (let point = 0; point < 10; point++) {
    const angle = Math.PI / 5 * point - Math.PI / 2
    const radius = point % 2 ? size * .42 : size
    context.lineTo(x + Math.cos(angle) * radius, y + Math.sin(angle) * radius)
  }
  context.closePath()
}

async function drawShareCard(canvas: HTMLCanvasElement, film: ShareCardFilm) {
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Canvas unavailable')
  const heading = 'Lora, Georgia, serif'
  const body = 'Onest, system-ui, sans-serif'
  await Promise.all([document.fonts.load(`600 72px ${heading}`, film.title), document.fonts.load(`500 34px ${body}`, film.title)]).catch(() => {})
  const poster = film.poster ? await new Promise<HTMLImageElement | undefined>(resolve => {
    const image = new Image()
    image.crossOrigin = 'anonymous'
    image.onload = () => resolve(image)
    image.onerror = () => resolve(undefined)
    image.src = film.poster
  }) : undefined
  canvas.width = WIDTH
  canvas.height = HEIGHT
  context.fillStyle = '#141210'
  context.fillRect(0, 0, WIDTH, HEIGHT)
  if (film.tint) {
    const glow = context.createRadialGradient(WIDTH / 2, 420, 60, WIDTH / 2, 420, 900)
    glow.addColorStop(0, film.tint)
    glow.addColorStop(1, 'transparent')
    context.globalAlpha = .55
    context.fillStyle = glow
    context.fillRect(0, 0, WIDTH, HEIGHT)
    context.globalAlpha = 1
  }
  const review = film.review?.trim()
  const height = review ? 640 : 760
  const width = height / 1.5
  const left = (WIDTH - width) / 2
  context.save()
  context.shadowColor = '#000a'
  context.shadowBlur = 60
  context.shadowOffsetY = 24
  context.fillStyle = '#26211c'
  context.beginPath()
  context.roundRect(left, 90, width, height, 24)
  context.fill()
  context.restore()
  if (poster) {
    context.save()
    context.beginPath()
    context.roundRect(left, 90, width, height, 24)
    context.clip()
    const scale = Math.max(width / poster.naturalWidth, height / poster.naturalHeight)
    const [w, h] = [poster.naturalWidth * scale, poster.naturalHeight * scale]
    context.drawImage(poster, left + (width - w) / 2, 90 + (height - h) / 2, w, h)
    context.restore()
  }
  context.textAlign = 'center'
  context.fillStyle = '#f3ede2'
  let y = 90 + height + 96
  context.font = `600 68px ${heading}`
  for (const line of wrapLines(film.title, WIDTH - 160, 2, value => context.measureText(value).width)) {
    context.fillText(line, WIDTH / 2, y)
    y += 78
  }
  context.font = `500 32px ${body}`
  context.fillStyle = '#c9beae'
  context.fillText([film.kind, film.year].filter(Boolean).join(' · '), WIDTH / 2, y - 14)
  y += 56
  if (film.rating) {
    for (let star = 0; star < 5; star++) {
      const x = WIDTH / 2 + (star - 2) * 76
      context.fillStyle = '#4a4036'
      drawStar(context, x, y, 30); context.fill()
      const part = Math.min(1, Math.max(0, film.rating - star))
      if (!part) continue
      context.save()
      context.beginPath()
      context.rect(x - 30, y - 34, 60 * part, 68)
      context.clip()
      context.fillStyle = '#e6c58e'
      drawStar(context, x, y, 30); context.fill()
      context.restore()
    }
    y += 88
  }
  if (review) {
    context.font = `italic 500 36px ${heading}`
    context.fillStyle = '#f3ede2'
    for (const line of wrapLines(`«${review.replace(/\s+/g, ' ')}»`, WIDTH - 200, film.rating ? 3 : 4, value => context.measureText(value).width)) {
      context.fillText(line, WIDTH / 2, y)
      y += 50
    }
  }
  context.font = `500 28px ${body}`
  context.fillStyle = '#a3988a'
  context.fillText(siteName, WIDTH / 2, HEIGHT - 48)
}

export default function ShareCard({ film, onClose, onStatus }: { film: ShareCardFilm; onClose: () => void; onStatus: (text: string) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [withReview, setWithReview] = useState(true)
  const [ready, setReady] = useState(false)
  const [failed, setFailed] = useState(false)
  const link = new URL(`/film/${film.id}`, location.origin).href
  useEffect(() => {
    let stopped = false
    const target = document.createElement('canvas')
    drawShareCard(target, withReview ? film : { ...film, review: undefined }).then(() => {
      const visible = canvas.current
      if (stopped || !visible) return
      visible.width = target.width; visible.height = target.height
      visible.getContext('2d')?.drawImage(target, 0, 0)
      setReady(true)
    }).catch(() => { if (!stopped) setFailed(true) })
    return () => { stopped = true }
  }, [film.id, film.poster, film.tint, film.rating, film.review, withReview])
  const file = async () => {
    const blob = await new Promise<Blob | null>(resolve => canvas.current?.toBlob(resolve, 'image/png'))
    if (!blob) throw new Error('Image unavailable')
    return new File([blob], `movie-hive-${film.id}.png`, { type: 'image/png' })
  }
  const canSend = typeof navigator.canShare === 'function' && navigator.canShare({ files: [new File([''], 'card.png', { type: 'image/png' })] })
  const send = async () => {
    try { await navigator.share({ files: [await file()], title: film.title, text: link }) }
    catch (error) { if (!(error instanceof DOMException && error.name === 'AbortError')) onStatus('Не удалось поделиться') }
  }
  const save = async () => {
    try {
      const url = URL.createObjectURL(await file())
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = `movie-hive-${film.id}.png`
      anchor.click()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
      onStatus('Картинка сохранена')
    } catch { onStatus('Не удалось сохранить картинку') }
  }
  const copy = async () => {
    try { await navigator.clipboard.writeText(link); onStatus('Ссылка скопирована') } catch { onStatus('Не удалось скопировать ссылку') }
  }
  return <Dialog.Root open onOpenChange={open => { if (!open) onClose() }}>
    <Dialog.Portal>
      <Dialog.Overlay className='share-card-overlay' />
      <Dialog.Content className='share-card' aria-describedby={undefined}>
        <header><Dialog.Title>Поделиться</Dialog.Title><Dialog.Close type='button' aria-label='Закрыть'><X size={20} aria-hidden='true' /></Dialog.Close></header>
        {failed ? <p>Картинку сделать не получилось, но ссылка работает.</p>
          : <canvas ref={canvas} role='img' aria-label={`Карточка: ${film.title}`} width={WIDTH} height={HEIGHT} data-ready={ready || undefined} />}
        {film.review && !failed && <label><input type='checkbox' checked={withReview} onChange={event => setWithReview(event.target.checked)} />Добавить моё мнение</label>}
        <div className='share-card-actions'>
          {canSend && <button type='button' className='share-card-main' disabled={!ready} onClick={() => void send()}><Share2 size={17} aria-hidden='true' />Отправить</button>}
          <button type='button' className={canSend ? undefined : 'share-card-main'} disabled={!ready} onClick={() => void save()}><Download size={17} aria-hidden='true' />Скачать картинку</button>
          <button type='button' onClick={() => void copy()}><Link2 size={17} aria-hidden='true' />Скопировать ссылку</button>
        </div>
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>
}

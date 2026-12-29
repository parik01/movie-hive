import { usePersonName } from '@/utils/person-name'
import * as Dialog from '@radix-ui/react-dialog'
import { Lock, X } from 'lucide-react'
import { useId, useRef, useState, type CSSProperties } from 'react'
import { useLibrary } from '@/store/library'
import { achievementTickets, ticketIds, ticketRarities, type AchievementTicketId, type achievementLeaders } from '@/store/achievement-tickets'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/cmps/ui/select'
import { ProgressPill } from '../views/film/view/episode-count'
import './first-session-ticket.css'

const artwork = import.meta.glob<string>('./ticket-art/*.webp', { eager: true, query: '?url', import: 'default' })
const rarityNames = ['Обычное', 'Редкое', 'Легендарное'] as const
const rarityStyles = ['regular', 'rare', 'legendary'] as const
// Source rectangles exclude the borders and gutters of the shared artwork sheets.
const ticketArtCrops: Partial<Record<AchievementTicketId, { x: number; width: number; height: number; sheetWidth: number }>> = {
  'to-the-credits': { x: 70, width: 194, height: 276, sheetWidth: 580 },
  'time-machine': { x: 314, width: 196, height: 276, sheetWidth: 580 },
  'six-doors': { x: 859, width: 220, height: 312, sheetWidth: 1160 },
}
const ticketDate = (date?: number) => date ? new Date(date).toLocaleDateString('ru-RU') : '—'
const ticketFields = (ticket: AchievementTicketId, date?: number) => {
  const { rarity, category, condition } = achievementTickets[ticket]
  return [['Архив', 'Киноальбом'], ['Категория', category], ['Условие', condition], ['Редкость', rarityNames[rarity]], ['Выпуск', ticketDate(date)]]
}

async function downloadTicket(ticket: AchievementTicketId, date?: number) {
  const { title, rarity, code, sheet, column, columns } = achievementTickets[ticket]
  const source = new Image()
  source.src = artwork[`./ticket-art/${sheet}.webp`]
  await source.decode()
  const font = '"PT Sans Narrow", "Arial Narrow", sans-serif'
  await document.fonts.load('700 27px "PT Sans Narrow"', 'КИНОАЛЬБОМ').catch(() => {})
  const canvas = document.createElement('canvas')
  canvas.width = 720
  canvas.height = 1700
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas unavailable')
  const ink = ['#23190f', '#243d60', '#f0cc83'][rarity]
  const colors = [['#e7be8b', '#f6d6a2', '#bf895b'], ['#e8ded0', '#dbe6ea', '#efe0e8'], ['#321d15', '#171313', '#100f11']][rarity]
  const paper = ctx.createLinearGradient(0, 0, 720, 1700)
  colors.forEach((color, index) => paper.addColorStop(index / 2, color))
  ctx.fillStyle = paper
  ctx.fillRect(0, 0, 720, 1700)
  ctx.fillStyle = ctx.strokeStyle = ink
  ctx.font = `700 27px ${font}`
  ctx.fillText('КИНОАЛЬБОМ', 44, 83)
  ctx.textAlign = 'right'
  ctx.fillText(code, 676, 83)
  ctx.textAlign = 'left'
  ctx.fillRect(44, 112, 632, 2)
  const bottom = rarity === 2 ? 1540 : 1635
  const artHeight = bottom - 444
  const artWidth = 632
  const pan = sheet === 'foil' ? (column ? -0.09 : 0.12) : 0
  ctx.save()
  ctx.beginPath()
  ctx.rect(44, 133, artWidth, artHeight)
  ctx.clip()
  const crop = ticketArtCrops[ticket]
  if (crop) {
    const scale = Math.max(artWidth / crop.width, artHeight / crop.height)
    const width = artWidth / scale
    const height = artHeight / scale
    ctx.drawImage(source, crop.x + (crop.width - width) / 2, (crop.height - height) / 2, width, height, 44, 133, artWidth, artHeight)
  } else {
    ctx.drawImage(source, 44 + (-column * 1.12 - 0.06 + pan) * artWidth, 133, columns * artWidth * 1.12, artHeight)
  }
  ctx.restore()
  ctx.strokeRect(44, 133, artWidth, artHeight)

  ctx.font = `700 49px ${font}`
  ctx.textAlign = 'center'
  ctx.fillText(title.toLocaleUpperCase('ru'), 360, artHeight + 185, artWidth)
  ctx.textAlign = 'left'
  ctx.font = `700 23px ${font}`
  const fields = ticketFields(ticket, date)
  const rowHeight = 50
  const top = bottom - fields.length * rowHeight
  ctx.fillRect(44, top, artWidth, 2)
  ctx.fillRect(236, top, 1, fields.length * rowHeight)
  for (const [index, [label, value]] of fields.entries()) {
    const y = top + index * rowHeight
    ctx.fillText(label.toLocaleUpperCase('ru'), 50, y + 32, 182)
    const words = value.toLocaleUpperCase('ru').split(' ')
    const lines: string[] = []
    for (const word of words) {
      const previous = lines.at(-1)
      if (!previous || ctx.measureText(previous + ' ' + word).width > 416 && lines.length < 2) lines.push(word)
      else lines[lines.length - 1] = previous + ' ' + word
    }
    lines.forEach((line, index) => ctx.fillText(line, 250, y + (lines.length > 1 ? 21 + index * 23 : 32), 420))
    ctx.fillRect(44, y + rowHeight, artWidth, 1)
  }
  if (rarity === 2) {
    const foil = ctx.createLinearGradient(44, 0, 676, 0)
    for (const [offset, color] of [[0, '#a45f3a'], [0.45, '#f9d68a'], [1, '#a85b39']] as const) foil.addColorStop(offset, color)
    ctx.fillStyle = foil
    ctx.fillRect(44, 1564, 632, 62)
    ctx.fillStyle = '#26150e'
    ctx.textAlign = 'center'
    ctx.fillText('ЛЕГЕНДАРНОЕ', 360, 1603)
  }
  ctx.globalCompositeOperation = 'destination-out'
  for (let x = 42; x < 720; x += 86) for (const y of [0, 1700]) {
    ctx.beginPath()
    ctx.arc(x, y, 17, 0, Math.PI * 2)
    ctx.fill()
  }
  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(value => value ? resolve(value) : reject(new Error('PNG unavailable')), 'image/png'))
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `movie-hive-${ticket}.png`
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function TicketPicture({ ticket }: { ticket: AchievementTicketId }) {
  const { sheet, column, columns } = achievementTickets[ticket]
  const crop = ticketArtCrops[ticket]
  const source = artwork[`./ticket-art/${sheet}.webp`]
  const style = { '--art-columns': columns, '--art-column': column, '--art-pan': sheet === 'foil' ? (column ? '-9%' : '12%') : '0%' } as CSSProperties
  return <span className='ticket-edition-art' style={style}>
    {crop ? <svg viewBox={`${crop.x} 0 ${crop.width} ${crop.height}`} preserveAspectRatio='xMidYMid slice' aria-hidden='true'>
      <image href={source} width={crop.sheetWidth} height={crop.height} />
    </svg> : <img alt='' src={source} loading='lazy' decoding='async' />}
  </span>
}

export function TicketArt({ ticket, date, decorative = false }: { ticket: AchievementTicketId; date?: number; decorative?: boolean }) {
  const { title, rarity, code, condition } = achievementTickets[ticket]
  const fields = ticketFields(ticket, date)
  return <span className='first-session-ticket ticket-edition' data-rarity={rarityStyles[rarity]}
    role={decorative ? undefined : 'img'} aria-label={decorative ? undefined : `${title} · ${rarityNames[rarity]} · ${condition} · ${ticketDate(date)}`}
    aria-hidden={decorative || undefined}>
    <span className='ticket-edition-paper'>
      <span className='ticket-edition-header'><span>Киноальбом</span><span>{code}</span></span>
      <TicketPicture ticket={ticket} />
      <strong>{title}</strong>
      <span className='ticket-edition-fields'>
        {fields.map(([label, value]) => <span className='ticket-edition-field' key={label}><span>{label}</span><span>{value}</span></span>)}
      </span>
      {rarity === 2 && <span className='ticket-edition-footer'>{rarityNames[rarity]}</span>}
    </span>
  </span>
}

export function AchievementAlbum({ progress, leaders }: { progress: Record<AchievementTicketId, number>; leaders: ReturnType<typeof achievementLeaders> }) {
  const earned = useLibrary(state => state.earnedTickets)
  const dates = useLibrary(state => state.ticketDates)
  const claimTicket = useLibrary(state => state.claimTicket)
  const featured = useLibrary(state => state.featuredTicket)
  const setFeaturedTicket = useLibrary(state => state.setFeaturedTicket)
  const [dialog, setDialog] = useState(false)
  const [printing, setPrinting] = useState(false)
  const [sample, setSample] = useState<AchievementTicketId>('first-session')
  const [filter, setFilter] = useState('all')
  const [fresh, setFresh] = useState<AchievementTicketId[]>([])
  const [exporting, setExporting] = useState(false)
  const [exportStatus, setExportStatus] = useState('')
  const [print, setPrint] = useState<{ ticket: AchievementTicketId; demo: boolean } | null>(null)
  const focusTargets = useRef<Partial<Record<AchievementTicketId, HTMLElement | null>>>({})
  const previewButton = useRef<HTMLButtonElement>(null)
  const previewLabel = useId()
  const ready = (ticket: AchievementTicketId) => !earned.includes(ticket) && progress[ticket] >= achievementTickets[ticket].target
  const near = ticketIds.filter(id => !earned.includes(id) && !ready(id) && progress[id] > 0)
    .sort((a, b) => progress[b] / achievementTickets[b].target - progress[a] / achievementTickets[a].target).slice(0, 3)
  const filtered = ticketIds.filter(id => filter === 'all' || (filter === 'ready' ? ready(id) : filter === 'owned' ? earned.includes(id) : !earned.includes(id) && !ready(id)))
  const personName = usePersonName()
  const leader = (ticket: AchievementTicketId) => {
    const metric = achievementTickets[ticket].metric
    return metric === 'director' ? leaders.director && personName(leaders.director) : metric === 'actor' ? leaders.actor && personName(leaders.actor) : metric === 'genres' ? leaders.genres.join(' · ') : undefined
  }

  function startPrinting(ticket: AchievementTicketId, demo: boolean) {
    setPrint({ ticket, demo })
    setExportStatus('')
    setPrinting(!window.matchMedia('(prefers-reduced-motion: reduce)').matches)
    setDialog(true)
  }

  const readyShown = filtered.filter(ready)
  const renderTicket = (ticket: AchievementTicketId) => {
    const { title, condition, target } = achievementTickets[ticket]
    const opened = earned.includes(ticket)
    const date = dates?.[ticket]
    return <article className='first-session-display' key={ticket} tabIndex={-1} data-fresh={fresh.includes(ticket) || undefined} style={fresh.includes(ticket) ? { '--reveal-order': fresh.indexOf(ticket) } as CSSProperties : undefined}
      ref={element => { focusTargets.current[ticket] = element }}>
      {opened ? <TicketArt ticket={ticket} date={date} decorative /> : <div className='first-session-locked' data-ready={ready(ticket) || undefined}>
        <span className='ticket-silhouette' aria-hidden='true'><TicketPicture ticket={ticket} /></span>
        {!ready(ticket) && <Lock size={18} aria-hidden='true' />}
        {progress[ticket] >= target ? <button type='button' onClick={() => {
          if (claimTicket(ticket)) startPrinting(ticket, false)
        }}>Получить билет</button> : <ProgressPill label={title} count={progress[ticket]} total={target} />}
      </div>}
      <h3>{title}</h3>
      <p>{condition}</p>
      {!opened && leader(ticket) && <small>{leader(ticket)} · {Math.min(progress[ticket], target)} из {target}</small>}
      {opened && <div className='first-session-preview'>
        <span>{date ? `Выдан ${new Date(date).toLocaleDateString('ru-RU')}` : 'В альбоме'}</span>
        <button type='button' aria-pressed={featured === ticket} onClick={() => setFeaturedTicket(featured === ticket ? null : ticket)}>
          {featured === ticket ? 'Открепить' : 'На витрину'}
        </button>
        <button type='button' onClick={() => startPrinting(ticket, false)}>Открыть билет</button>
      </div>}
    </article>
  }
  const earnedCount=ticketIds.filter(id=>earned.includes(id)).length
  const readyCount=ticketIds.filter(ready).length
  return <div className='first-session-album'>
    <section className='ticket-album-summary' aria-label='Общий прогресс билетов'>
      <div><h3>Мой киноальбом</h3><strong>{earnedCount} из {ticketIds.length}</strong><p>Билетов получено</p></div>
      <progress className='ticket-album-progress' aria-label='Получено билетов' value={earnedCount} max={ticketIds.length} />
      <div className='ticket-album-summary-actions'>
        <button type='button' aria-pressed={filter==='owned'} onClick={()=>setFilter('owned')}>Получено · {earnedCount}</button>
        <button type='button' aria-pressed={filter==='ready'} onClick={()=>setFilter('ready')}>Готово к печати · {readyCount}</button>
        <button type='button' aria-pressed={filter==='locked'} onClick={()=>setFilter('locked')}>В процессе · {ticketIds.length-earnedCount-readyCount}</button>
        <button type='button' aria-pressed={filter==='all'} onClick={()=>setFilter('all')}>Все билеты</button>
      </div>
    </section>
    {!!near.length && <section className='profile-near-tickets'>
      <h3>Почти готово</h3>
      <ul>{near.map(id => <li key={id}><strong>{achievementTickets[id].title}</strong>
        <ProgressPill label={achievementTickets[id].title} count={progress[id]} total={achievementTickets[id].target} />
        {leader(id) && <small>{leader(id)}</small>}</li>)}</ul>
    </section>}
    {!filtered.length && <p>В этом разделе пока нет билетов</p>}
    {!!readyShown.length && <section className='ticket-rarity-section ticket-ready-section'>
      <div className='ticket-ready-heading'><h3>Готовы к печати</h3>
        {readyShown.length > 1 && <button type='button' onClick={() => { const claimed = readyShown.filter(id => claimTicket(id)); setFresh(claimed); if (claimed.length) setFilter('owned') }}>Получить все ({readyShown.length})</button>}</div>
      <div className='ticket-album-grid'>{readyShown.map(renderTicket)}</div>
    </section>}
    {ticketRarities.map((rarity, index) => {
      const items = filtered.filter(id => achievementTickets[id].rarity === index && !ready(id))
      return items.length > 0 && <section className='ticket-rarity-section' key={rarity}>
        <h3>{rarity}</h3>
        <div className='ticket-album-grid'>{items.map(renderTicket)}</div>
      </section>
    })}
    <div className='first-session-preview'>
      <div className='first-session-rarity'>
        <span id={previewLabel}>Билет для пробы</span>
        <Select value={sample} onValueChange={value => {
          const ticket = ticketIds.find(id => id === value)
          if (ticket) setSample(ticket)
        }}>
          <SelectTrigger aria-labelledby={previewLabel}><SelectValue /></SelectTrigger>
          <SelectContent className='workspace-genre-menu'>
            {ticketIds.map(id => <SelectItem key={id} value={id} className='workspace-genre-option'>
              {achievementTickets[id].title}
            </SelectItem>)}
          </SelectContent>
        </Select>
      </div>
      <button type='button' ref={previewButton} onClick={() => startPrinting(sample, true)}>Пробная печать</button>
    </div>
    <Dialog.Root open={dialog} onOpenChange={setDialog}>
      <Dialog.Portal>
        <Dialog.Overlay className='first-session-overlay' />
        <Dialog.Content className='first-session-dialog' aria-describedby={undefined} onCloseAutoFocus={event => {
          event.preventDefault()
          if (print?.demo) previewButton.current?.focus({ preventScroll: true })
          else if (print) focusTargets.current[print.ticket]?.focus({ preventScroll: true })
        }}>
          <Dialog.Title>{print?.demo ? 'Пробная печать' : 'Печать билета'}</Dialog.Title>
          <Dialog.Close className='first-session-close' aria-label='Закрыть'><X size={19} /></Dialog.Close>
          <div className='first-session-slot' aria-hidden='true' />
          <div className='first-session-paper' data-printing={printing} onAnimationEnd={event => {
            if (event.animationName === 'first-session-feed') setPrinting(false)
          }}>
            {print && <TicketArt ticket={print.ticket} date={print.demo ? undefined : dates?.[print.ticket]} />}
          </div>
          <div className='first-session-actions'>
            <button type='button' onClick={() => {
              if (printing) setPrinting(false)
              else setDialog(false)
            }}>{printing ? 'Пропустить' : print?.demo ? 'Готово' : 'В альбом'}</button>
            {!printing && print && !print.demo && <button type='button' disabled={exporting} onClick={async () => {
              setExporting(true)
              setExportStatus('')
              try { await downloadTicket(print.ticket, dates?.[print.ticket]) }
              catch { setExportStatus('Не удалось сохранить билет') }
              finally { setExporting(false) }
            }}>Скачать PNG</button>}
          </div>
          {exportStatus && <p role='status'>{exportStatus}</p>}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  </div>
}

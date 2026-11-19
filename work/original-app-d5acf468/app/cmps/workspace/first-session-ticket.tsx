import * as Dialog from '@radix-ui/react-dialog'
import { Lock, X } from 'lucide-react'
import { useId, useRef, useState } from 'react'
import { useLibrary } from '@/store/library'
import './first-session-ticket.css'

type TicketRarity = 'regular' | 'rare'
const ticketArtwork = {
  regular: {
    viewBox: '3 21 259 612',
    label: 'Первый сеанс. Киноальбом, серия К-01. Награда за первый просмотр.',
    outline: `M27 24 H40 Q47 42 55 24 H74 Q81 42 89 24 H107 Q115 42 123 24
      H141 Q149 42 157 24 H175 Q183 42 191 24 H209 Q217 42 225 24 H239
      Q247 38 259 43 V613 Q246 620 242 630 H225 Q216 613 208 630
      H191 Q183 612 174 630 H157 Q149 612 140 630 H122 Q114 612 105 630
      H88 Q79 612 71 630 H54 Q45 612 37 630 H24 Q15 615 5 612 V63
      Q7 44 14 39 Q24 33 27 24 Z`,
  },
  rare: {
    viewBox: '544 21 258 612',
    label: 'Редкий билет «100 фильмов». Награда за сто просмотренных фильмов.',
    outline: `M568 24 H580 Q588 42 596 24 H614 Q622 42 630 24 H648 Q656 42 664 24
      H682 Q690 42 698 24 H716 Q724 42 732 24 H750 Q758 42 766 24 H780
      Q787 37 799 43 V612 Q788 619 781 630 H765 Q757 613 748 630
      H731 Q723 613 714 630 H698 Q688 613 680 630 H664 Q655 613 646 630
      H630 Q621 613 612 630 H597 Q588 613 579 630 H565 Q560 617 546 611
      V44 Q557 39 568 24 Z`,
  },
} satisfies Record<TicketRarity, { viewBox: string; label: string; outline: string }>

export const FIRST_SESSION_TITLE = 'Первый сеанс'

export function FirstSessionTicketArt({ rarity = 'regular', decorative = false }: { rarity?: TicketRarity; decorative?: boolean }) {
  const { viewBox, label, outline } = ticketArtwork[rarity]
  const clipId = useId()
  return <span className='first-session-ticket' data-rarity={rarity}>
    <svg viewBox={viewBox} role={decorative ? undefined : 'img'} aria-label={decorative ? undefined : label} aria-hidden={decorative || undefined}>
      <defs><clipPath id={clipId}><path d={outline} /></clipPath></defs>
      <image href={`${import.meta.env.BASE_URL}assets/first-session-art.png?v=2`} width='1350' height='647' clipPath={`url(#${clipId})`} />
    </svg>
  </span>
}

export function FirstSessionTicket({ eligible }: { eligible: boolean }) {
  const opened = useLibrary(state => state.earnedTickets.includes('first-session'))
  const openTicket = useLibrary(state => state.openFirstTicket)
  const featured = useLibrary(state => state.featuredTicket === 'first-session')
  const setFeaturedTicket = useLibrary(state => state.setFeaturedTicket)
  const [dialog, setDialog] = useState(false)
  const [printing, setPrinting] = useState(false)
  const [rarity, setRarity] = useState<TicketRarity>('regular')
  const [preview, setPreview] = useState<TicketRarity | null>(null)
  const focusTarget = useRef<HTMLDivElement>(null)
  const previewButton = useRef<HTMLButtonElement>(null)

  function startPrinting(demo: TicketRarity | null) {
    setPreview(demo)
    setPrinting(!window.matchMedia('(prefers-reduced-motion: reduce)').matches)
    setDialog(true)
  }

  return <div className='first-session-album'>
    <div className='first-session-preview'>
      <label>Редкость для пробы
        <select value={rarity} onChange={event => setRarity(event.target.value === 'rare' ? 'rare' : 'regular')}>
          <option value='regular'>Обычный билет</option>
          <option value='rare'>Редкий билет</option>
        </select>
      </label>
      <button type='button' ref={previewButton} onClick={() => startPrinting(rarity)}>Пробная печать</button>
    </div>
    <div className='first-session-display' tabIndex={-1} ref={focusTarget}>
      {opened ? <FirstSessionTicketArt /> : <div className='first-session-locked'>
        <Lock size={24} aria-hidden='true' />
        {eligible ? <button type='button' onClick={() => {
          if (!openTicket()) return
          startPrinting(null)
        }}>Открыть</button> : <span>Билет закрыт</span>}
      </div>}
    </div>
    {opened && <div className='first-session-preview'>
      <button type='button' onClick={() => setFeaturedTicket(featured ? null : 'first-session')}>
        {featured ? 'Показывать последний билет' : 'Закрепить на витрине'}
      </button>
    </div>}
    <Dialog.Root open={dialog} onOpenChange={setDialog}>
      <Dialog.Portal>
        <Dialog.Overlay className='first-session-overlay' />
        <Dialog.Content className='first-session-dialog' aria-describedby={undefined} onCloseAutoFocus={event => {
          event.preventDefault()
          if (preview) previewButton.current?.focus()
          else focusTarget.current?.focus()
        }}>
          <Dialog.Title>{preview ? 'Пробная печать' : 'Печать билета'}</Dialog.Title>
          <Dialog.Close className='first-session-close' aria-label='Закрыть'><X size={19} /></Dialog.Close>
          <div className='first-session-slot' aria-hidden='true' />
          <div className='first-session-paper' data-printing={printing} onAnimationEnd={event => {
            if (event.animationName === 'first-session-feed') setPrinting(false)
          }}>
            <FirstSessionTicketArt rarity={preview ?? 'regular'} />
          </div>
          <div className='first-session-actions'>
            <button type='button' onClick={() => {
              if (printing) setPrinting(false)
              else setDialog(false)
            }}>{printing ? 'Пропустить' : preview ? 'Готово' : 'В альбом'}</button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  </div>
}

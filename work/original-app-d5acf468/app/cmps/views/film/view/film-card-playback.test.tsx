import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Film } from '@/vf/utils/films'
import { FilmCardPlayback } from './film-card-playback'

// Test the real start/reopen entry point with a stubbed player surface.
// No video, audio, manifest or external service is loaded.
vi.mock('./player-chrome', () => ({
  PlayerChrome: ({ available }: { available: boolean }) => <div data-testid='fixture-player'>{available ? 'ready' : 'empty'}</div>,
}))
afterEach(() => { cleanup(); vi.unstubAllGlobals() })
const mummy = new Film({ id: 1304313, tmdb_id: 1304313, title: 'Мумия', original_title: "Lee Cronin's The Mummy", release_year: 2026, tmdb_type: 'movie' })
const fixture = { sources: [{ label: '720p', url: '/fixture.mp4' }], provider: 'veoveo' }
const mockReply = (data: object) => vi.fn().mockImplementation(async () => new Response(JSON.stringify(data)))

describe('movie playback entry point', () => {
  it('does not render a playable source when the legacy backend has no proof', async () => {
    vi.stubGlobal('fetch', mockReply(fixture))
    render(<FilmCardPlayback film={mummy}/>)
    fireEvent.click(screen.getByRole('button', { name: 'Смотреть' }))
    expect(await screen.findByText(/Источник не подтвердил фильм/)).toBeVisible()
    expect(screen.getByTestId('fixture-player')).toHaveTextContent('empty')
  })
  it('reopens the verified movie without a duplicate lookup or loading a different film', async () => {
    const fetchMock = mockReply({ ...fixture, verifiedMovie: { id: 1304313, year: 2026 } })
    vi.stubGlobal('fetch', fetchMock)
    const first = render(<FilmCardPlayback film={mummy}/>)
    fireEvent.click(screen.getByRole('button', { name: 'Смотреть' }))
    expect(await screen.findByText('ready')).toBeVisible()
    first.unmount()
    render(<FilmCardPlayback film={mummy}/>)
    fireEvent.click(screen.getByRole('button', { name: 'Смотреть' }))
    expect(await screen.findByText('ready')).toBeVisible()
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
})

import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Film } from '@/vf/utils/films'
import { FilmCardPlayback } from './film-card-playback'

// Test the real start/reopen entry point with a stubbed player surface.
// No video, audio, manifest or external service is loaded.
vi.mock('./player-chrome', () => ({
  PlayerChrome: ({ available, loading, onCancel }: { available: boolean;loading?:boolean;onCancel?:()=>void }) => <div data-testid='fixture-player'>{available ? 'ready' : 'empty'}{loading&&onCancel&&<button onClick={onCancel}>Отмена</button>}</div>,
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

it('cancels the lookup and rejects a late response without opening a player',async()=>{
 const film=new Film({id:42,title:'Fixture',tmdb_type:'movie',release_year:2000})
 let resolve:(response:Response)=>void=()=>{}
 const fetchMock=vi.fn().mockImplementation(()=>new Promise<Response>(r=>{resolve=r}))
 vi.stubGlobal('fetch',fetchMock)
 render(<FilmCardPlayback film={film}/>)
 fireEvent.click(screen.getByRole('button',{name:'Смотреть'}))
 expect(await screen.findByRole('button',{name:'Отмена'})).toBeVisible()
 await vi.waitFor(()=>expect(fetchMock).toHaveBeenCalledTimes(1))
 fireEvent.click(screen.getByRole('button',{name:'Отмена'}))
 expect(fetchMock.mock.calls[0][1].signal.aborted).toBe(true)
 resolve(new Response(JSON.stringify(fixture)))
 expect(await screen.findByRole('button',{name:'Смотреть'})).toBeEnabled()
 expect(screen.getByTestId('fixture-player')).toHaveTextContent('empty')
})

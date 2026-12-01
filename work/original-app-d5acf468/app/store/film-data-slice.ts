import type { StateCreator } from 'zustand'
import type { Film, FilmBatch, FilmData } from '../vf'

export interface FilmDataSlice {
  film?: Film
  filmLoadError: boolean
  retryFilm?: () => void
  setFilmLoadState: (failed: boolean, retry?: () => void) => void
  setFilm: (film?: Film) => void
  filmBatches: Map<number, FilmData[]>
}

export const createFilmDataSlice: StateCreator<
  FilmDataSlice,
  [],
  [],
  FilmDataSlice
> = (set) => ({
  setFilm: (film?: Film) => set({ film }),
  filmLoadError: false,
  setFilmLoadState: (filmLoadError, retryFilm) => set({ filmLoadError, retryFilm }),
  filmBatches: new Map<number, FilmBatch>(),
})

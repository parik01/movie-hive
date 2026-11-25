import { About } from './about'
import { Favorites } from './favorites'
import { FilmPreview } from './film'
import { LowFpsAlert } from './low-fps-alert'
import { Settings } from './settings'

const PrimaryViews = () => (
  <>
    <Settings />
    <About />
    <Favorites />
    <FilmPreview />
    <LowFpsAlert />
  </>
)

export default PrimaryViews
